import './src/env.js';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import {
  db,
  initDb,
  logAudit,
  defaultLessonContent,
  computeRetentionDate
} from './src/db.js';
import {
  verifyPassword,
  hashPassword,
  createSessionToken,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  requireRole,
  canAccessLesson,
  canEditLesson,
  resolveGoogleRole,
  isAllowedGoogleEmail,
  serializeUser
} from './src/auth.js';
import { loadRag, saveRag, loadPrompts, savePrompts, getLessonRag } from './src/rag.js';
import { requestAiSuggestion, reviewLesson, serializeSectionDraft } from './src/ai.js';
import { buildLessonDocx, buildAnalyticsCsv, buildLessonSummaryCsv } from './src/export.js';
import { extractTextFromDocxBuffer, parseOldLessonText } from './src/docx-import.js';

initDb();

export const app = express();

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

app.use(express.json({ limit: '6mb' }));
app.use('/assets', express.static(path.resolve(process.cwd(), 'assets')));
app.use(express.static(path.resolve(process.cwd(), 'public')));

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    ai_ready: Boolean((process.env.GEMINI_API_KEY || '').trim()),
    google_ready: Boolean((process.env.GOOGLE_CLIENT_ID || '').trim()),
    retention_months: Number.parseInt(process.env.RETENTION_MONTHS || '12', 10) || 12
  });
});

// --- AUTH ---
app.get('/api/auth/config', (req, res) => {
  const googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  res.json({
    googleClientId,
    googleEnabled: Boolean(googleClientId)
  });
});

app.post('/api/auth/google', async (req, res) => {
  const googleClientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  if (!googleClientId) {
    return res.status(503).json({
      error: 'Đăng nhập Google chưa được cấu hình. Vui lòng thêm GOOGLE_CLIENT_ID vào tệp .env.'
    });
  }
  const credential = typeof req.body?.credential === 'string' ? req.body.credential.trim() : '';
  if (!credential) {
    return res.status(400).json({ error: 'Thiếu mã xác thực Google (ID token).' });
  }

  let payload;
  try {
    const client = new OAuth2Client(googleClientId);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: googleClientId
    });
    payload = ticket.getPayload();
  } catch {
    return res.status(401).json({ error: 'Mã xác thực Google không hợp lệ hoặc đã hết hạn.' });
  }

  if (!payload?.sub || !payload?.email || payload.email_verified !== true) {
    return res.status(401).json({ error: 'Tài khoản Google chưa xác minh email.' });
  }

  const googleId = String(payload.sub);
  const email = String(payload.email).trim().toLowerCase();
  if (!isAllowedGoogleEmail(email)) {
    return res.status(403).json({
      error: 'Email này không thuộc tên miền được phép truy cập hệ thống.'
    });
  }
  const name = String(payload.name || email.split('@')[0]).trim();
  const avatar = payload.picture ? String(payload.picture) : null;
  const mappedRole = resolveGoogleRole(email);
  const defaultClass = (process.env.DEFAULT_CLASS_CODE || 'NV10_K48').trim() || 'NV10_K48';

  let user = db
    .prepare('SELECT * FROM users WHERE google_id = ? OR LOWER(email) = ? LIMIT 1')
    .get(googleId, email);

  if (user) {
    if (!user.is_active) {
      return res.status(403).json({ error: 'Tài khoản đã bị khóa.' });
    }
    const nextRole = mappedRole || user.role;
    const nextClass = nextRole === 'admin' ? null : (user.class_code || defaultClass);
    db.prepare(
      'UPDATE users SET google_id = ?, email = ?, name = ?, avatar = ?, role = ?, class_code = ? WHERE id = ?'
    ).run(googleId, email, name, avatar, nextRole, nextClass, user.id);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  } else {
    const role = mappedRole || 'student';
    const prefix = role === 'admin' ? 'AD_G' : role === 'lecturer' ? 'GV_G' : 'SV_G';
    let anonCode = `${prefix}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    while (db.prepare('SELECT 1 FROM users WHERE anon_code = ?').get(anonCode)) {
      anonCode = `${prefix}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    }
    const classCode = role === 'admin' ? null : defaultClass;
    const now = new Date().toISOString();
    const ins = db
      .prepare(
        `INSERT INTO users (username, password_hash, role, anon_code, class_code, google_id, email, name, avatar, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(`google_${googleId}`, '!google-only!', role, anonCode, classCode, googleId, email, name, avatar, now);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(ins.lastInsertRowid));
  }

  const token = createSessionToken(user);
  setSessionCookie(res, token);
  logAudit({
    actor_anon_code: user.anon_code,
    actor_role: user.role,
    action: 'LOGIN_GOOGLE',
    target_type: 'user',
    target_id: user.id
  });
  res.json({ user: serializeUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username).trim());
  if (!user || !user.is_active || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
  }
  const token = createSessionToken(user);
  setSessionCookie(res, token);
  logAudit({
    actor_anon_code: user.anon_code,
    actor_role: user.role,
    action: 'LOGIN',
    target_type: 'user',
    target_id: user.id
  });
  res.json({ user: serializeUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// --- RAG CATALOG ---
app.get('/api/rag/catalog', requireAuth, (req, res) => {
  res.json(loadRag());
});

// --- LESSONS ---
app.get('/api/lessons', requireAuth, (req, res) => {
  let sql = `
    SELECT l.id, l.student_id, u.anon_code AS student_anon_code, l.class_code, l.rag_lesson_id,
           l.lesson_mode, l.title, l.grade, l.subject, l.periods, l.status, l.total_score,
           l.review_count, l.active_seconds, l.started_at, l.submitted_at, l.updated_at, l.created_at,
           (SELECT COUNT(*) FROM ai_interactions ai WHERE ai.lesson_id = l.id) AS ai_calls
    FROM lessons l
    JOIN users u ON l.student_id = u.id
  `;
  const params = [];
  if (req.user.role === 'student') {
    sql += ' WHERE l.student_id = ?';
    params.push(req.user.id);
  } else if (req.user.role === 'lecturer') {
    sql += ' WHERE l.class_code = ?';
    params.push(req.user.class_code || '__NONE__');
  }
  sql += ' ORDER BY l.updated_at DESC, l.id DESC';
  const rows = db.prepare(sql).all(...params);
  res.json({ lessons: rows });
});

app.post('/api/lessons', requireAuth, requireRole('student', 'admin'), (req, res) => {
  const { rag_lesson_id = 'nv10-than-tru-troi', title, periods, student_profile, lesson_mode = 'new' } = req.body || {};
  const ragLesson = getLessonRag(rag_lesson_id);
  if (!ragLesson) {
    return res.status(400).json({ error: 'Không tìm thấy bài học chuẩn trong kho RAG.' });
  }
  const mode = lesson_mode === 'improve' ? 'improve' : 'new';
  const now = new Date().toISOString();
  const content = defaultLessonContent();
  const classCode = req.user.class_code || 'NV10_K48';
  const result = db
    .prepare(
      `INSERT INTO lessons (student_id, class_code, rag_lesson_id, lesson_mode, title, grade, subject, periods, student_profile, content_json, status, review_count, active_seconds, started_at, retention_until, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, 0, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      classCode,
      ragLesson.id,
      mode,
      String(title || ragLesson.title),
      String(ragLesson.grade),
      String(ragLesson.subject),
      Number(periods) || ragLesson.periods || 2,
      String(student_profile || ''),
      JSON.stringify(content),
      now,
      computeRetentionDate(),
      now,
      now
    );

  const lessonId = Number(result.lastInsertRowid);
  db.prepare(
    `INSERT INTO lesson_versions (lesson_id, version_no, content_json, note, created_by_anon, created_at)
     VALUES (?, 1, ?, ?, ?, ?)`
  ).run(lessonId, JSON.stringify(content), mode === 'improve' ? 'Khởi tạo cải tiến bài dạy cũ' : 'Khởi tạo KHBD mới', req.user.anon_code, now);

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'CREATE_LESSON',
    target_type: 'lesson',
    target_id: lessonId,
    meta: { lesson_mode: mode }
  });

  const created = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lessonId);
  res.status(201).json({
    lesson: { ...created, content: JSON.parse(created.content_json) }
  });
});

app.post('/api/lessons/import', requireAuth, requireRole('student', 'admin'), (req, res) => {
  const { rag_lesson_id = 'nv10-than-tru-troi', title, raw_text, docx_base64, filename } = req.body || {};
  const ragLesson = getLessonRag(rag_lesson_id);
  if (!ragLesson) {
    return res.status(400).json({ error: 'Không tìm thấy bài học chuẩn trong kho RAG.' });
  }

  let extractedText = '';
  if (docx_base64 && typeof docx_base64 === 'string') {
    const cleanB64 = docx_base64.replace(/^data:[^;]+;base64,/, '').trim();
    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.length > 4 * 1024 * 1024) {
      return res.status(400).json({ error: 'Tệp .docx vượt quá giới hạn 4MB.' });
    }
    try {
      extractedText = extractTextFromDocxBuffer(buf);
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Không đọc được tệp .docx.' });
    }
  } else {
    extractedText = String(raw_text || '').trim();
  }

  if (extractedText.replace(/\s+/g, '').length < 20) {
    return res.status(400).json({ error: 'Nội dung bài dạy cũ quá ngắn (cần tối thiểu 20 ký tự).' });
  }

  const parsed = parseOldLessonText(
    extractedText,
    title || (filename ? String(filename).replace(/\.docx$/i, '') : '')
  );
  const now = new Date().toISOString();
  const classCode = req.user.class_code || 'NV10_K48';
  const result = db
    .prepare(
      `INSERT INTO lessons (student_id, class_code, rag_lesson_id, lesson_mode, title, grade, subject, periods, student_profile, content_json, status, review_count, active_seconds, started_at, retention_until, created_at, updated_at)
       VALUES (?, ?, ?, 'improve', ?, ?, ?, ?, '', ?, 'draft', 0, 0, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      classCode,
      ragLesson.id,
      parsed.title,
      String(ragLesson.grade),
      String(ragLesson.subject),
      ragLesson.periods || 2,
      JSON.stringify(parsed.content),
      now,
      computeRetentionDate(),
      now,
      now
    );

  const lessonId = Number(result.lastInsertRowid);
  db.prepare(
    `INSERT INTO lesson_versions (lesson_id, version_no, content_json, note, created_by_anon, created_at)
     VALUES (?, 1, ?, 'Nhập bài dạy cũ để cải tiến', ?, ?)`
  ).run(lessonId, JSON.stringify(parsed.content), req.user.anon_code, now);

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'IMPORT_OLD_LESSON',
    target_type: 'lesson',
    target_id: lessonId,
    meta: { source: docx_base64 ? 'docx' : 'paste', chars: extractedText.length }
  });

  const created = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lessonId);
  res.status(201).json({
    lesson: { ...created, content: JSON.parse(created.content_json) },
    extracted_chars: extractedText.length
  });
});

function loadLessonOr404(id, res) {
  const lesson = db
    .prepare(
      `SELECT l.*, u.anon_code AS student_anon_code
       FROM lessons l JOIN users u ON l.student_id = u.id
       WHERE l.id = ?`
    )
    .get(Number(id));
  if (!lesson) {
    res.status(404).json({ error: 'Không tìm thấy kế hoạch bài dạy.' });
    return null;
  }
  return lesson;
}

app.get('/api/lessons/:id', requireAuth, (req, res) => {
  const lesson = loadLessonOr404(req.params.id, res);
  if (!lesson) return;
  if (!canAccessLesson(req.user, lesson)) {
    return res.status(403).json({ error: 'Bạn không có quyền xem kế hoạch bài dạy này.' });
  }
  res.json({
    lesson: {
      ...lesson,
      content: JSON.parse(lesson.content_json),
      rubric: lesson.rubric_json ? JSON.parse(lesson.rubric_json) : null
    },
    rag: getLessonRag(lesson.rag_lesson_id)
  });
});

app.put('/api/lessons/:id', requireAuth, (req, res) => {
  const lesson = loadLessonOr404(req.params.id, res);
  if (!lesson) return;
  if (!canEditLesson(req.user, lesson)) {
    return res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa kế hoạch bài dạy này.' });
  }
  const { title, periods, student_profile, content, status, version_note, save_version = true, active_seconds_delta = 0 } = req.body || {};
  if (!content || typeof content !== 'object') {
    return res.status(400).json({ error: 'Thiếu nội dung kế hoạch bài dạy hợp lệ.' });
  }
  const now = new Date().toISOString();
  const nextJson = JSON.stringify(content);
  const nextStatus = ['draft', 'submitted', 'graded'].includes(status) ? status : lesson.status;
  const delta = Math.max(0, Math.min(3600, Math.round(Number(active_seconds_delta) || 0)));
  const nextSubmittedAt = nextStatus === 'submitted' && !lesson.submitted_at ? now : lesson.submitted_at;

  db.prepare(
    `UPDATE lessons
     SET title = ?, periods = ?, student_profile = ?, content_json = ?, status = ?,
         active_seconds = active_seconds + ?, submitted_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    String(title ?? lesson.title),
    Number(periods) || lesson.periods,
    String(student_profile ?? lesson.student_profile),
    nextJson,
    nextStatus,
    delta,
    nextSubmittedAt,
    now,
    lesson.id
  );

  let versionNo = null;
  if (save_version) {
    const maxRow = db
      .prepare('SELECT COALESCE(MAX(version_no), 0) AS m FROM lesson_versions WHERE lesson_id = ?')
      .get(lesson.id);
    versionNo = (maxRow?.m || 0) + 1;
    db.prepare(
      `INSERT INTO lesson_versions (lesson_id, version_no, content_json, note, created_by_anon, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(lesson.id, versionNo, nextJson, String(version_note || `Lưu phiên bản v${versionNo}`), req.user.anon_code, now);
  }

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'SAVE_LESSON',
    target_type: 'lesson',
    target_id: lesson.id,
    meta: { versionNo, status: nextStatus }
  });

  const refreshed = db.prepare('SELECT active_seconds, submitted_at FROM lessons WHERE id = ?').get(lesson.id);
  res.json({
    ok: true,
    version_no: versionNo,
    updated_at: now,
    active_seconds: refreshed?.active_seconds || 0,
    submitted_at: refreshed?.submitted_at || null
  });
});

app.post('/api/lessons/:id/heartbeat', requireAuth, (req, res) => {
  const lesson = loadLessonOr404(req.params.id, res);
  if (!lesson) return;
  if (!canEditLesson(req.user, lesson)) {
    return res.status(403).json({ error: 'Không có quyền cập nhật thời gian thực hành.' });
  }
  const delta = Math.max(0, Math.min(300, Math.round(Number(req.body?.seconds) || 0)));
  if (delta > 0) {
    db.prepare('UPDATE lessons SET active_seconds = active_seconds + ? WHERE id = ?').run(delta, lesson.id);
  }
  const row = db.prepare('SELECT active_seconds FROM lessons WHERE id = ?').get(lesson.id);
  res.json({ ok: true, active_seconds: row?.active_seconds || 0 });
});

app.get('/api/lessons/:id/versions', requireAuth, (req, res) => {
  const lesson = loadLessonOr404(req.params.id, res);
  if (!lesson) return;
  if (!canAccessLesson(req.user, lesson)) {
    return res.status(403).json({ error: 'Không có quyền truy cập lịch sử phiên bản.' });
  }
  const versions = db
    .prepare('SELECT * FROM lesson_versions WHERE lesson_id = ? ORDER BY version_no DESC')
    .all(lesson.id);
  res.json({ versions });
});

app.post('/api/lessons/:id/restore/:versionId', requireAuth, (req, res) => {
  const lesson = loadLessonOr404(req.params.id, res);
  if (!lesson) return;
  if (!canEditLesson(req.user, lesson)) {
    return res.status(403).json({ error: 'Bạn không có quyền khôi phục phiên bản này.' });
  }
  const ver = db
    .prepare('SELECT * FROM lesson_versions WHERE id = ? AND lesson_id = ?')
    .get(Number(req.params.versionId), lesson.id);
  if (!ver) {
    return res.status(404).json({ error: 'Không tìm thấy phiên bản cần khôi phục.' });
  }
  const now = new Date().toISOString();
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(version_no), 0) AS m FROM lesson_versions WHERE lesson_id = ?')
    .get(lesson.id);
  const nextVer = (maxRow?.m || 0) + 1;

  db.prepare('UPDATE lessons SET content_json = ?, updated_at = ? WHERE id = ?').run(ver.content_json, now, lesson.id);
  db.prepare(
    `INSERT INTO lesson_versions (lesson_id, version_no, content_json, note, created_by_anon, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(lesson.id, nextVer, ver.content_json, `Khôi phục từ v${ver.version_no}`, req.user.anon_code, now);

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'RESTORE_VERSION',
    target_type: 'lesson',
    target_id: lesson.id,
    meta: { restored_from: ver.version_no, new_version: nextVer }
  });

  res.json({ ok: true, content: JSON.parse(ver.content_json), version_no: nextVer });
});

app.put('/api/lessons/:id/grade', requireAuth, requireRole('lecturer', 'admin'), (req, res) => {
  const lesson = loadLessonOr404(req.params.id, res);
  if (!lesson) return;
  if (!canAccessLesson(req.user, lesson)) {
    return res.status(403).json({ error: 'Giảng viên chỉ được chấm điểm KHBD thuộc lớp học phần phụ trách.' });
  }
  const { rubric, lecturer_feedback = '' } = req.body || {};
  const keys = ['TC1', 'TC2', 'TC3', 'TC4', 'TC5', 'TC6'];
  if (!rubric || typeof rubric !== 'object') {
    return res.status(400).json({ error: 'Thiếu dữ liệu Rubric đánh giá (TC1–TC6).' });
  }
  let rawSum = 0;
  const cleanRubric = {};
  for (const k of keys) {
    const val = Number(rubric[k]);
    if (!Number.isInteger(val) || val < 1 || val > 4) {
      return res.status(400).json({ error: `Tiêu chí ${k} phải là số nguyên từ 1 đến 4.` });
    }
    cleanRubric[k] = val;
    rawSum += val;
  }
  const totalScore = Math.round((rawSum / 24) * 10 * 100) / 100;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE lessons SET rubric_json = ?, lecturer_feedback = ?, total_score = ?, status = 'graded', updated_at = ?
     WHERE id = ?`
  ).run(JSON.stringify(cleanRubric), String(lecturer_feedback), totalScore, now, lesson.id);

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'GRADE_LESSON',
    target_type: 'lesson',
    target_id: lesson.id,
    meta: { totalScore, rubric: cleanRubric }
  });

  res.json({ ok: true, total_score: totalScore, rubric: cleanRubric });
});

// --- AI & REVIEW ---
app.post('/api/ai/suggest', requireAuth, requireRole('student', 'admin'), async (req, res) => {
  try {
    const { lesson_id, section_key, draft } = req.body || {};
    const lesson = loadLessonOr404(lesson_id, res);
    if (!lesson) return;
    if (!canEditLesson(req.user, lesson)) {
      return res.status(403).json({ error: 'Không có quyền gọi AI cho kế hoạch bài dạy này.' });
    }
    const ragLesson = getLessonRag(lesson.rag_lesson_id);
    const suggestion = await requestAiSuggestion({
      sectionKey: section_key,
      lesson,
      draft,
      ragLesson
    });

    const now = new Date().toISOString();
    const insert = db
      .prepare(
        `INSERT INTO ai_interactions (lesson_id, section_key, anonymized_draft, response_json, retention_until, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        lesson.id,
        section_key,
        suggestion.anonymized_draft,
        JSON.stringify(suggestion),
        computeRetentionDate(),
        now
      );

    logAudit({
      actor_anon_code: req.user.anon_code,
      actor_role: req.user.role,
      action: 'AI_SUGGEST',
      target_type: 'ai_interaction',
      target_id: insert.lastInsertRowid,
      meta: { lesson_id: lesson.id, section_key, pii_redacted: suggestion.pii_redacted_count }
    });

    res.json({
      interaction_id: Number(insert.lastInsertRowid),
      ...suggestion
    });
  } catch (err) {
    const status = err.status || 502;
    res.status(status).json({ error: err.message || 'Lỗi khi gọi AI góp ý.' });
  }
});

app.post('/api/ai/interactions/:id/decision', requireAuth, requireRole('student', 'admin'), (req, res) => {
  const inter = db.prepare('SELECT * FROM ai_interactions WHERE id = ?').get(Number(req.params.id));
  if (!inter) {
    return res.status(404).json({ error: 'Không tìm thấy lượt tương tác AI.' });
  }
  const lesson = loadLessonOr404(inter.lesson_id, res);
  if (!lesson) return;
  if (!canEditLesson(req.user, lesson)) {
    return res.status(403).json({ error: 'Không có quyền xác nhận quyết định cho bài dạy này.' });
  }

  const { decision, rationale, selected_option_index, ai_suggested_text, student_revised_text } = req.body || {};
  if (!['keep', 'edit', 'discard'].includes(decision)) {
    return res.status(400).json({ error: 'Quyết định phải là keep (Giữ), edit (Chỉnh sửa) hoặc discard (Loại bỏ).' });
  }
  const cleanRationale = String(rationale || '').trim();
  if (cleanRationale.length < 10) {
    return res.status(400).json({ error: 'Bắt buộc ghi lý do sư phạm tối thiểu 10 ký tự cho quyết định của bạn.' });
  }

  const parsedIdx =
    selected_option_index !== undefined && selected_option_index !== null && selected_option_index !== ''
      ? Number(selected_option_index)
      : null;
  const optIdx = Number.isInteger(parsedIdx) && parsedIdx >= 0 && parsedIdx <= 2 ? parsedIdx : null;

  let resolvedAiText = typeof ai_suggested_text === 'string' ? ai_suggested_text.trim() : '';
  if (!resolvedAiText) {
    try {
      const resp = JSON.parse(inter.response_json);
      const opts = Array.isArray(resp.options) ? resp.options : [];
      if (optIdx !== null && opts[optIdx]) {
        resolvedAiText = String(opts[optIdx].content || '').trim();
      } else {
        resolvedAiText = opts
          .map((o, i) => `Phương án ${i + 1}: ${String(o.content || '').trim()}`)
          .join('\n---\n');
      }
    } catch {}
  }

  let resolvedStudentText = typeof student_revised_text === 'string' ? student_revised_text.trim() : '';
  if (!resolvedStudentText) {
    try {
      const content = JSON.parse(lesson.content_json);
      const secObj =
        inter.section_key === 'objectives'
          ? content.objectives
          : inter.section_key === 'materials'
            ? content.materials
            : content.activities?.[inter.section_key];
      resolvedStudentText = serializeSectionDraft(inter.section_key, secObj);
    } catch {}
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE ai_interactions
     SET decision = ?, rationale = ?, selected_option_index = ?, ai_suggested_text = ?, student_revised_text = ?, decided_at = ?
     WHERE id = ?`
  ).run(decision, cleanRationale, optIdx, resolvedAiText, resolvedStudentText, now, inter.id);

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'AI_DECISION',
    target_type: 'ai_interaction',
    target_id: inter.id,
    meta: { lesson_id: lesson.id, section_key: inter.section_key, decision, option: optIdx }
  });

  res.json({
    ok: true,
    id: inter.id,
    decision,
    rationale: cleanRationale,
    selected_option_index: optIdx,
    ai_suggested_text: resolvedAiText,
    student_revised_text: resolvedStudentText,
    decided_at: now
  });
});

app.post('/api/ai/review', requireAuth, async (req, res) => {
  const { lesson_id } = req.body || {};
  const lesson = loadLessonOr404(lesson_id, res);
  if (!lesson) return;
  if (!canAccessLesson(req.user, lesson)) {
    return res.status(403).json({ error: 'Không có quyền rà soát kế hoạch bài dạy này.' });
  }
  const ragLesson = getLessonRag(lesson.rag_lesson_id);
  const report = await reviewLesson(lesson, ragLesson);

  let nextReviewCount = Number(lesson.review_count) || 0;
  if (req.user.role === 'student') {
    db.prepare('UPDATE lessons SET review_count = review_count + 1 WHERE id = ?').run(lesson.id);
    nextReviewCount += 1;
  }

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'AI_REVIEW',
    target_type: 'lesson',
    target_id: lesson.id,
    meta: { findings_count: report.findings.length, review_count: nextReviewCount }
  });

  res.json({ ...report, review_count: nextReviewCount });
});

app.get('/api/lessons/:id/interactions', requireAuth, (req, res) => {
  const lesson = loadLessonOr404(req.params.id, res);
  if (!lesson) return;
  if (!canAccessLesson(req.user, lesson)) {
    return res.status(403).json({ error: 'Không có quyền xem nhật ký tương tác AI.' });
  }
  const rows = db
    .prepare('SELECT * FROM ai_interactions WHERE lesson_id = ? ORDER BY id DESC')
    .all(lesson.id)
    .map((r) => ({ ...r, response: JSON.parse(r.response_json) }));
  res.json({ interactions: rows });
});

// --- EXPORT DOCX & CSV ---
app.get('/api/lessons/:id/export-docx', requireAuth, async (req, res) => {
  const lesson = loadLessonOr404(req.params.id, res);
  if (!lesson) return;
  if (!canAccessLesson(req.user, lesson)) {
    return res.status(403).json({ error: 'Không có quyền xuất tệp cho kế hoạch bài dạy này.' });
  }
  const interactions = db
    .prepare('SELECT * FROM ai_interactions WHERE lesson_id = ? ORDER BY id ASC')
    .all(lesson.id);
  const ragLesson = getLessonRag(lesson.rag_lesson_id);
  const buffer = await buildLessonDocx(lesson, ragLesson, interactions);

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'EXPORT_DOCX',
    target_type: 'lesson',
    target_id: lesson.id,
    meta: { interactions: interactions.length }
  });

  const fileName = `KHBD-${lesson.student_anon_code}-bai-${lesson.id}.docx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.send(buffer);
});

function computeAnalyticsSummary(user) {
  let lSql = `
    SELECT l.id, l.student_id, u.anon_code AS student_anon_code, l.class_code,
           l.lesson_mode, l.title, l.status, l.review_count, l.active_seconds,
           l.started_at, l.submitted_at, l.created_at, l.updated_at, l.total_score
    FROM lessons l
    JOIN users u ON l.student_id = u.id
  `;
  const params = [];
  if (user.role === 'lecturer') {
    lSql += ' WHERE l.class_code = ?';
    params.push(user.class_code || '__NONE__');
  }
  lSql += ' ORDER BY l.id ASC';
  const lessons = db.prepare(lSql).all(...params);

  let aiSql = `
    SELECT ai.lesson_id, ai.section_key, ai.decision
    FROM ai_interactions ai
    JOIN lessons l ON ai.lesson_id = l.id
  `;
  if (user.role === 'lecturer') {
    aiSql += ' WHERE l.class_code = ?';
  }
  const interactions = db.prepare(aiSql).all(...params);

  const byLesson = new Map();
  const sectionTotals = {
    objectives: 0,
    materials: 0,
    activity_1: 0,
    activity_2: 0,
    activity_3: 0,
    activity_4: 0
  };
  const decisionTotals = { keep: 0, edit: 0, discard: 0, pending: 0 };

  for (const it of interactions) {
    if (!byLesson.has(it.lesson_id)) {
      byLesson.set(it.lesson_id, {
        total: 0,
        sections: { objectives: 0, materials: 0, activity_1: 0, activity_2: 0, activity_3: 0, activity_4: 0 },
        decisions: { keep: 0, edit: 0, discard: 0, pending: 0 }
      });
    }
    const bucket = byLesson.get(it.lesson_id);
    bucket.total += 1;
    if (Object.hasOwn(bucket.sections, it.section_key)) {
      bucket.sections[it.section_key] += 1;
      sectionTotals[it.section_key] += 1;
    }
    const dec = it.decision && Object.hasOwn(bucket.decisions, it.decision) ? it.decision : 'pending';
    bucket.decisions[dec] += 1;
    decisionTotals[dec] += 1;
  }

  const pct = (n, d) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0);
  const students = new Set();
  let newLessons = 0;
  let improveLessons = 0;
  let totalReviews = 0;
  let totalActiveSec = 0;
  let wallSumMin = 0;
  let wallCount = 0;

  const perLesson = lessons.map((l) => {
    students.add(l.student_anon_code);
    const mode = l.lesson_mode === 'improve' ? 'improve' : 'new';
    if (mode === 'improve') improveLessons += 1;
    else newLessons += 1;

    const bucket = byLesson.get(l.id) || {
      total: 0,
      sections: { objectives: 0, materials: 0, activity_1: 0, activity_2: 0, activity_3: 0, activity_4: 0 },
      decisions: { keep: 0, edit: 0, discard: 0, pending: 0 }
    };
    const revCount = Number(l.review_count) || 0;
    const activeSec = Number(l.active_seconds) || 0;
    const activeMin = Math.round((activeSec / 60) * 10) / 10;
    totalReviews += revCount;
    totalActiveSec += activeSec;

    const startIso = l.started_at || l.created_at;
    let wallMin = '';
    if (startIso && l.submitted_at) {
      const diffMin = (Date.parse(l.submitted_at) - Date.parse(startIso)) / 60000;
      if (Number.isFinite(diffMin) && diffMin >= 0) {
        wallMin = Math.round(diffMin * 10) / 10;
        wallSumMin += wallMin;
        wallCount += 1;
      }
    }

    return {
      lesson_id: l.id,
      student_anon_code: l.student_anon_code,
      class_code: l.class_code,
      lesson_mode: mode,
      lesson_title: l.title,
      status: l.status,
      ai_calls_total: bucket.total,
      ai_calls_objectives: bucket.sections.objectives,
      ai_calls_materials: bucket.sections.materials,
      ai_calls_activity_1: bucket.sections.activity_1,
      ai_calls_activity_2: bucket.sections.activity_2,
      ai_calls_activity_3: bucket.sections.activity_3,
      ai_calls_activity_4: bucket.sections.activity_4,
      keep_count: bucket.decisions.keep,
      edit_count: bucket.decisions.edit,
      discard_count: bucket.decisions.discard,
      pending_count: bucket.decisions.pending,
      keep_rate_pct: pct(bucket.decisions.keep, bucket.total),
      edit_rate_pct: pct(bucket.decisions.edit, bucket.total),
      discard_rate_pct: pct(bucket.decisions.discard, bucket.total),
      review_count: revCount,
      active_duration_sec: activeSec,
      active_duration_min: activeMin,
      wall_duration_min: wallMin,
      started_at: startIso || '',
      submitted_at: l.submitted_at || '',
      total_score: l.total_score ?? ''
    };
  });

  const totalAi = interactions.length;
  const lessonCount = lessons.length;
  return {
    overview: {
      total_lessons: lessonCount,
      total_students: students.size,
      new_lessons: newLessons,
      improve_lessons: improveLessons,
      total_ai_calls: totalAi,
      avg_ai_calls_per_lesson: lessonCount > 0 ? Math.round((totalAi / lessonCount) * 100) / 100 : 0,
      by_section: sectionTotals,
      decisions: {
        ...decisionTotals,
        keep_pct: pct(decisionTotals.keep, totalAi),
        edit_pct: pct(decisionTotals.edit, totalAi),
        discard_pct: pct(decisionTotals.discard, totalAi),
        pending_pct: pct(decisionTotals.pending, totalAi)
      },
      total_reviews: totalReviews,
      avg_review_count: lessonCount > 0 ? Math.round((totalReviews / lessonCount) * 100) / 100 : 0,
      avg_active_min: lessonCount > 0 ? Math.round((totalActiveSec / 60 / lessonCount) * 10) / 10 : 0,
      avg_wall_min: wallCount > 0 ? Math.round((wallSumMin / wallCount) * 10) / 10 : null
    },
    per_lesson: perLesson
  };
}

app.get('/api/analytics/summary', requireAuth, requireRole('lecturer', 'admin'), (req, res) => {
  res.json(computeAnalyticsSummary(req.user));
});

app.get('/api/analytics/csv-summary', requireAuth, requireRole('lecturer', 'admin'), (req, res) => {
  const summary = computeAnalyticsSummary(req.user);
  const csv = buildLessonSummaryCsv(summary.per_lesson);

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'EXPORT_CSV_SUMMARY',
    target_type: 'analytics',
    meta: { row_count: summary.per_lesson.length }
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="nckh-spss-summary-by-lesson.csv"');
  res.send(Buffer.from(csv, 'utf8'));
});

app.get('/api/analytics/csv', requireAuth, requireRole('lecturer', 'admin'), (req, res) => {
  let sql = `
    SELECT ai.id, ai.lesson_id, u.anon_code AS student_anon_code, l.class_code, l.lesson_mode,
           l.title AS lesson_title, ai.section_key, ai.selected_option_index, ai.decision,
           ai.ai_suggested_text, ai.student_revised_text, ai.rationale,
           l.review_count, l.active_seconds, ai.created_at, ai.decided_at, l.total_score
    FROM ai_interactions ai
    JOIN lessons l ON ai.lesson_id = l.id
    JOIN users u ON l.student_id = u.id
  `;
  const params = [];
  if (req.user.role === 'lecturer') {
    sql += ' WHERE l.class_code = ?';
    params.push(req.user.class_code || '__NONE__');
  }
  sql += ' ORDER BY ai.id ASC';
  const rows = db.prepare(sql).all(...params);
  const csv = buildAnalyticsCsv(rows);

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'EXPORT_CSV',
    target_type: 'analytics',
    meta: { row_count: rows.length }
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="nckh-ai-interactions-spss.csv"');
  res.send(Buffer.from(csv, 'utf8'));
});

// --- ADMIN ---
app.get('/api/admin/users', requireAuth, requireRole('admin'), (req, res) => {
  const users = db
    .prepare('SELECT id, username, name, email, role, anon_code, class_code, is_active, created_at FROM users ORDER BY id ASC')
    .all();
  res.json({ users });
});

app.post('/api/admin/users', requireAuth, requireRole('admin'), (req, res) => {
  const { username, password, role, anon_code, class_code } = req.body || {};
  if (!username || !password || !['student', 'lecturer', 'admin'].includes(role) || !anon_code) {
    return res.status(400).json({ error: 'Thiếu thông tin bắt buộc (username, password, role, anon_code).' });
  }
  try {
    const now = new Date().toISOString();
    const resIns = db
      .prepare(
        `INSERT INTO users (username, password_hash, role, anon_code, class_code, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      )
      .run(
        String(username).trim(),
        hashPassword(String(password)),
        role,
        String(anon_code).trim(),
        class_code ? String(class_code).trim() : null,
        now
      );

    logAudit({
      actor_anon_code: req.user.anon_code,
      actor_role: req.user.role,
      action: 'ADMIN_USER_CREATE',
      target_type: 'user',
      target_id: resIns.lastInsertRowid,
      meta: { role, anon_code }
    });

    res.status(201).json({ id: Number(resIns.lastInsertRowid), username, role, anon_code, class_code: class_code || null });
  } catch (e) {
    res.status(400).json({ error: `Không thể tạo tài khoản: ${e.message}` });
  }
});

app.get('/api/admin/config', requireAuth, requireRole('admin'), (req, res) => {
  res.json({
    rag: loadRag(),
    prompts: loadPrompts(),
    retention_months: Number.parseInt(process.env.RETENTION_MONTHS || '12', 10) || 12
  });
});

app.put('/api/admin/config', requireAuth, requireRole('admin'), (req, res) => {
  const { rag, prompts } = req.body || {};
  if (rag && typeof rag === 'object') saveRag(rag);
  if (prompts && typeof prompts === 'object') savePrompts(prompts);
  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'ADMIN_CONFIG_UPDATE',
    target_type: 'config',
    meta: { updated_rag: Boolean(rag), updated_prompts: Boolean(prompts) }
  });
  res.json({ ok: true });
});

app.get('/api/admin/logs', requireAuth, requireRole('admin'), (req, res) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200').all();
  res.json({ logs });
});

app.post('/api/admin/retention/purge', requireAuth, requireRole('admin'), (req, res) => {
  const now = new Date().toISOString();
  const rLogs = db.prepare('DELETE FROM audit_logs WHERE retention_until <= ?').run(now);
  const rAi = db.prepare('DELETE FROM ai_interactions WHERE retention_until <= ?').run(now);
  const rLessons = db.prepare('DELETE FROM lessons WHERE retention_until <= ?').run(now);

  logAudit({
    actor_anon_code: req.user.anon_code,
    actor_role: req.user.role,
    action: 'RETENTION_PURGE',
    target_type: 'system',
    meta: {
      deleted_logs: rLogs.changes,
      deleted_ai_interactions: rAi.changes,
      deleted_lessons: rLessons.changes
    }
  });

  res.json({
    ok: true,
    deleted: {
      audit_logs: rLogs.changes,
      ai_interactions: rAi.changes,
      lessons: rLessons.changes
    }
  });
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number.parseInt(process.env.PORT || '3000', 10) || 3000;
  app.listen(port, () => {
    console.log(`SuPham AI server listening on http://localhost:${port}`);
  });
}

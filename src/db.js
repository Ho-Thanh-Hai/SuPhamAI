import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'app.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function computeRetentionDate(from = new Date()) {
  const months = Math.max(1, Number.parseInt(process.env.RETENTION_MONTHS || '12', 10) || 12);
  const d = new Date(from);
  d.setMonth(d.getMonth() + months);
  return d.toISOString();
}

export function defaultLessonContent(overrides = {}) {
  const emptyAct = (name) => ({
    name,
    objective: '',
    content: '',
    product: '',
    steps: {
      step1_transfer: '',
      step2_execute: '',
      step3_report: '',
      step4_conclude: ''
    }
  });
  return {
    objectives: {
      knowledge: '',
      competence: '',
      quality: ''
    },
    materials: {
      teacher: '',
      student: '',
      source_verified: false
    },
    activities: {
      activity_1: emptyAct('Hoạt động 1: Xác định vấn đề / Mở đầu'),
      activity_2: emptyAct('Hoạt động 2: Hình thành kiến thức mới'),
      activity_3: emptyAct('Hoạt động 3: Luyện tập'),
      activity_4: emptyAct('Hoạt động 4: Vận dụng')
    },
    ...overrides
  };
}

export function logAudit({ actor_anon_code, actor_role, action, target_type = null, target_id = null, meta = {} }) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO audit_logs (actor_anon_code, actor_role, action, target_type, target_id, meta_json, retention_until, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    actor_anon_code || 'SYSTEM',
    actor_role || 'system',
    action,
    target_type,
    target_id != null ? String(target_id) : null,
    JSON.stringify(meta),
    computeRetentionDate(),
    now
  );
}

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student', 'lecturer', 'admin')),
      anon_code TEXT UNIQUE NOT NULL,
      class_code TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id),
      class_code TEXT NOT NULL,
      rag_lesson_id TEXT NOT NULL,
      title TEXT NOT NULL,
      grade TEXT NOT NULL,
      subject TEXT NOT NULL,
      periods INTEGER NOT NULL DEFAULT 2,
      student_profile TEXT NOT NULL DEFAULT '',
      content_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      rubric_json TEXT,
      lecturer_feedback TEXT,
      total_score REAL,
      retention_until TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lesson_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      version_no INTEGER NOT NULL,
      content_json TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_by_anon TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_interactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      section_key TEXT NOT NULL,
      anonymized_draft TEXT NOT NULL,
      response_json TEXT NOT NULL,
      decision TEXT CHECK(decision IN ('keep', 'edit', 'discard')),
      rationale TEXT,
      decided_at TEXT,
      retention_until TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_anon_code TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      meta_json TEXT,
      retention_until TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const userCols = new Set(
    db.prepare('PRAGMA table_info(users)').all().map((c) => c.name)
  );
  for (const [col, def] of [
    ['google_id', 'TEXT'],
    ['email', 'TEXT'],
    ['name', 'TEXT'],
    ['avatar', 'TEXT']
  ]) {
    if (!userCols.has(col)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${col} ${def};`);
    }
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id) WHERE google_id IS NOT NULL;');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL;');

  const lessonCols = new Set(
    db.prepare('PRAGMA table_info(lessons)').all().map((c) => c.name)
  );
  for (const [col, def] of [
    ['lesson_mode', "TEXT NOT NULL DEFAULT 'new'"],
    ['review_count', 'INTEGER NOT NULL DEFAULT 0'],
    ['active_seconds', 'INTEGER NOT NULL DEFAULT 0'],
    ['started_at', 'TEXT'],
    ['submitted_at', 'TEXT']
  ]) {
    if (!lessonCols.has(col)) {
      db.exec(`ALTER TABLE lessons ADD COLUMN ${col} ${def};`);
    }
  }
  db.exec('UPDATE lessons SET started_at = created_at WHERE started_at IS NULL;');

  const aiCols = new Set(
    db.prepare('PRAGMA table_info(ai_interactions)').all().map((c) => c.name)
  );
  for (const [col, def] of [
    ['selected_option_index', 'INTEGER'],
    ['ai_suggested_text', 'TEXT'],
    ['student_revised_text', 'TEXT']
  ]) {
    if (!aiCols.has(col)) {
      db.exec(`ALTER TABLE ai_interactions ADD COLUMN ${col} ${def};`);
    }
  }

  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const now = new Date().toISOString();
    const insertUser = db.prepare(
      `INSERT INTO users (username, password_hash, role, anon_code, class_code, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    );
    const seeds = [
      ['sv01', '123456', 'student', 'SV_01', 'NV10_K48'],
      ['sv02', '123456', 'student', 'SV_02', 'NV10_K48'],
      ['gv01', '123456', 'lecturer', 'GV_01', 'NV10_K48'],
      ['gv02', '123456', 'lecturer', 'GV_02', 'NV10_K49'],
      ['admin', 'Admin@123', 'admin', 'AD_01', null]
    ];
    for (const [u, p, r, a, c] of seeds) {
      insertUser.run(u, hashPassword(p), r, a, c, now);
    }

    const sv01 = db.prepare('SELECT id, anon_code, class_code FROM users WHERE username = ?').get('sv01');
    const starterContent = defaultLessonContent({
      objectives: {
        knowledge: 'Học sinh nắm được cốt truyện, nhân vật Thần Trụ Trời và cách người xưa lý giải nguồn gốc trời đất.',
        competence: 'Giúp học sinh hiểu nội dung truyện Thần Trụ Trời, cảm thụ được vẻ đẹp của nhân vật thần thoại và rèn luyện kĩ năng làm việc nhóm.',
        quality: 'Bồi dưỡng lòng trân trọng trí tưởng tượng bay bổng và di sản văn hóa dân gian của cha ông.'
      },
      materials: {
        teacher: 'SGK Ngữ văn 10 (Bộ Kết nối tri thức / Chân trời sáng tạo), phiếu học tập số 1, máy chiếu.',
        student: 'SGK Ngữ văn 10, vở ghi, chuẩn bị trước phần tóm tắt cốt truyện ở nhà.',
        source_verified: false
      }
    });
    const retention = computeRetentionDate();
    const res = db
      .prepare(
        `INSERT INTO lessons (student_id, class_code, rag_lesson_id, title, grade, subject, periods, student_profile, content_json, status, retention_until, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?)`
      )
      .run(
        sv01.id,
        sv01.class_code,
        'nv10-than-tru-troi',
        'Đọc hiểu văn bản truyện thần thoại: Thần Trụ Trời',
        '10',
        'Ngữ văn',
        2,
        'Học sinh lớp 10 THPT ban cơ bản, bước đầu làm quen phương pháp đọc hiểu truyện thần thoại theo đặc trưng thể loại.',
        JSON.stringify(starterContent),
        retention,
        now,
        now
      );
    db.prepare(
      `INSERT INTO lesson_versions (lesson_id, version_no, content_json, note, created_by_anon, created_at)
       VALUES (?, 1, ?, ?, ?, ?)`
    ).run(res.lastInsertRowid, JSON.stringify(starterContent), 'Bản nháp khởi tạo mẫu (Phụ lục IV)', sv01.anon_code, now);

    logAudit({
      actor_anon_code: 'SYSTEM',
      actor_role: 'system',
      action: 'SEED_DATABASE',
      target_type: 'system',
      meta: { users: seeds.length, lessons: 1 }
    });
  }
}

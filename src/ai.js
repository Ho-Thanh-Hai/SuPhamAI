import { loadPrompts, buildRagContextText } from './rag.js';

const DEFAULT_AI_LABEL = 'Nội dung do AI gợi ý – Sinh viên tự kiểm chứng và quyết định';

export function anonymizeText(input) {
  let text = String(input || '');
  let redactedCount = 0;

  const replaceCount = (regex, replacement) => {
    text = text.replace(regex, (...args) => {
      redactedCount += 1;
      return typeof replacement === 'function' ? replacement(...args) : replacement;
    });
  };

  // Email addresses
  replaceCount(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL_ĐÃ_ẨN]');
  // Vietnamese phone numbers (with optional spaces/dots/dashes)
  replaceCount(/(?:\+?84|0)(?:3|5|7|8|9)(?:[\s.\-]?\d){8}\b/g, '[SĐT_ĐÃ_ẨN]');
  // Labeled personal identifiers
  replaceCount(
    /\b(Họ\s*(?:và\s*)?tên|Sinh\s*viên|Giáo\s*sinh|Học\s*sinh|Giảng\s*viên|MSSV|Mã\s*số\s*sinh\s*viên|Mã\s*SV|CCCD)\s*[:：\-]\s*([^\n,;]+)/gi,
    (_, label) => `${label}: [ĐÃ_ẨN_ĐỊNH_DANH]`
  );
  // Standalone 8-12 digit student ID / citizen ID numbers
  replaceCount(/\b\d{8,12}\b/g, '[MÃ_SỐ_ĐÃ_ẨN]');

  return { text, redactedCount };
}

function nonSpaceLen(str) {
  return String(str || '').replace(/\s+/g, '').length;
}

export function serializeSectionDraft(sectionKey, draft) {
  if (!draft || typeof draft !== 'object') return '';
  if (sectionKey === 'objectives') {
    return [
      `1. Về kiến thức: ${draft.knowledge || ''}`,
      `2. Về năng lực: ${draft.competence || ''}`,
      `3. Về phẩm chất: ${draft.quality || ''}`
    ].join('\n');
  }
  if (sectionKey === 'materials') {
    return [
      `1. Thiết bị & học liệu giáo viên: ${draft.teacher || ''}`,
      `2. Chuẩn bị của học sinh: ${draft.student || ''}`
    ].join('\n');
  }
  if (/^activity_[1-4]$/.test(sectionKey)) {
    const s = draft.steps || {};
    return [
      `Tên hoạt động: ${draft.name || sectionKey}`,
      `a) Mục tiêu: ${draft.objective || ''}`,
      `b) Nội dung: ${draft.content || ''}`,
      `c) Sản phẩm: ${draft.product || ''}`,
      `d) Tổ chức thực hiện:`,
      `  - Bước 1 (Chuyển giao nhiệm vụ): ${s.step1_transfer || ''}`,
      `  - Bước 2 (Thực hiện nhiệm vụ): ${s.step2_execute || ''}`,
      `  - Bước 3 (Báo cáo và thảo luận): ${s.step3_report || ''}`,
      `  - Bước 4 (Kết luận và nhận định): ${s.step4_conclude || ''}`
    ].join('\n');
  }
  return '';
}

export function validateSectionDraft(sectionKey, draft) {
  if (!draft || typeof draft !== 'object') {
    return { valid: false, error: 'Vui lòng nhập bản nháp trước khi yêu cầu AI góp ý.' };
  }

  if (sectionKey === 'objectives') {
    const len = nonSpaceLen(draft.knowledge) + nonSpaceLen(draft.competence) + nonSpaceLen(draft.quality);
    if (len < 30) {
      return {
        valid: false,
        error: 'Bản nháp Phần I (Mục tiêu) cần tối thiểu 30 ký tự nội dung tự soạn trước khi gọi AI góp ý.'
      };
    }
    return { valid: true, draftText: serializeSectionDraft(sectionKey, draft) };
  }

  if (sectionKey === 'materials') {
    const len = nonSpaceLen(draft.teacher) + nonSpaceLen(draft.student);
    if (len < 20) {
      return {
        valid: false,
        error: 'Bản nháp Phần II (Thiết bị dạy học và học liệu) cần tối thiểu 20 ký tự trước khi gọi AI.'
      };
    }
    return { valid: true, draftText: serializeSectionDraft(sectionKey, draft) };
  }

  if (/^activity_[1-4]$/.test(sectionKey)) {
    const s = draft.steps || {};
    const hasSteps =
      nonSpaceLen(s.step1_transfer) +
      nonSpaceLen(s.step2_execute) +
      nonSpaceLen(s.step3_report) +
      nonSpaceLen(s.step4_conclude);
    if (!nonSpaceLen(draft.objective) || !nonSpaceLen(draft.content) || !nonSpaceLen(draft.product) || hasSteps < 10) {
      return {
        valid: false,
        error: 'Hoạt động cần điền nháp đủ 4 tiểu mục (a. Mục tiêu, b. Nội dung, c. Sản phẩm, d. Tổ chức thực hiện) theo Phụ lục IV CV 5512.'
      };
    }
    const total = nonSpaceLen(draft.objective) + nonSpaceLen(draft.content) + nonSpaceLen(draft.product) + hasSteps;
    if (total < 40) {
      return {
        valid: false,
        error: 'Bản nháp hoạt động cần tối thiểu 40 ký tự thực chất trước khi gọi AI góp ý.'
      };
    }
    return { valid: true, draftText: serializeSectionDraft(sectionKey, draft) };
  }

  return { valid: false, error: 'Phân hệ không hợp lệ.' };
}

function parseModelJson(rawText) {
  const cleaned = String(rawText || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Phản hồi AI không đúng định dạng JSON.');
  }
}

async function callGeminiJson(promptText, timeoutMs = 30000) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Máy chủ chưa cấu hình GEMINI_API_KEY.');
  }
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let lastError = null;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: promptText }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json'
          }
        })
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const err = new Error(`Gemini API trả về lỗi HTTP ${res.status}: ${errText.slice(0, 200)}`);
        if ((res.status === 429 || res.status >= 500) && attempt < 2) {
          lastError = err;
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        throw err;
      }

      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const rawText = (parts.find((p) => p.text && !p.thought) || parts.find((p) => p.text))?.text || '';
      return parseModelJson(rawText);
    } catch (err) {
      lastError = err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError || new Error('Không thể kết nối Gemini API.');
}

export async function requestAiSuggestion({ sectionKey, lesson, draft, ragLesson }) {
  const check = validateSectionDraft(sectionKey, draft);
  if (!check.valid) {
    const err = new Error(check.error);
    err.status = 400;
    throw err;
  }

  const prompts = loadPrompts();
  const sectionTpl = prompts.sections?.[sectionKey];
  if (!sectionTpl) {
    const err = new Error('Không tìm thấy câu lệnh mẫu cho phân hệ này.');
    err.status = 400;
    throw err;
  }

  const anonDraft = anonymizeText(check.draftText);
  const anonProfile = anonymizeText(lesson.student_profile || 'Học sinh lớp 10 THPT');
  const ragContext = buildRagContextText(ragLesson);

  const assembledPrompt = [
    '1. VAI TRÒ & RÀO CHẮN HỆ THỐNG:',
    prompts.system_guardrails,
    '',
    '2. BỐI CẢNH CHƯƠNG TRÌNH & PHÁP LÝ (TRUY XUẤT TỪ KHO RAG):',
    ragContext,
    `Đặc điểm đối tượng học sinh (đã ẩn danh): ${anonProfile.text}`,
    '',
    `3. NHIỆM VỤ & BẢN NHÁP ĐẦU VÀO (${sectionTpl.label}):`,
    sectionTpl.task_instruction,
    '--- BẢN NHÁP CỦA SINH VIÊN (ĐÃ ẨN DANH) ---',
    anonDraft.text,
    '',
    '4. MẪU ĐẦU RA JSON BẮT BUỘC (KHÔNG THÊM VĂN BẢN NGOÀI JSON):',
    JSON.stringify(prompts.output_schema_example, null, 2),
    '',
    '5. DANH MỤC TỰ KIỂM TRA:',
    sectionTpl.checklist_focus
  ].join('\n');

  const raw = await callGeminiJson(assembledPrompt, 30000);
  const options = Array.isArray(raw.options) ? raw.options.slice(0, 3) : [];
  const checklist = Array.isArray(raw.checklist) ? raw.checklist.slice(0, 4) : [];

  return {
    ai_label: prompts.ai_label || DEFAULT_AI_LABEL,
    section_key: sectionKey,
    prompt_version: prompts.version || '1.0',
    pii_redacted_count: anonDraft.redactedCount + anonProfile.redactedCount,
    anonymized_draft: anonDraft.text,
    critique: String(raw.critique || 'Đã phân tích bản nháp theo chuẩn YCCĐ và Phụ lục IV CV 5512.'),
    options: options.map((opt, idx) => ({
      title: String(opt?.title || `Phương án ${idx + 1}`),
      content: String(opt?.content || ''),
      pedagogy_tag: String(opt?.pedagogy_tag || 'Gợi ý sư phạm')
    })),
    checklist: checklist.map((c) => String(c)),
    warning:
      sectionKey === 'materials'
        ? 'CẢNH BÁO BẮT BUỘC: Sinh viên phải tự kiểm chứng nguồn gốc, tính chính xác ngữ liệu SGK và bản quyền học liệu số trước khi đưa vào bài dạy.'
        : 'Lưu ý: Chỉ là gợi ý phản biện, sinh viên phải đối chiếu SGK và tự quyết định Giữ / Chỉnh sửa / Loại bỏ kèm lý do.'
  };
}

export async function reviewLesson(lesson, ragLesson) {
  const content = typeof lesson.content_json === 'string' ? JSON.parse(lesson.content_json) : lesson.content_json;
  const findings = [];

  // 1. Check Part I Objectives
  const obj = content?.objectives || {};
  const objAll = `${obj.knowledge || ''} ${obj.competence || ''} ${obj.quality || ''}`.trim();
  if (!nonSpaceLen(obj.knowledge) || !nonSpaceLen(obj.competence) || !nonSpaceLen(obj.quality)) {
    findings.push({
      level: 'error',
      section: 'I. Mục tiêu',
      message: 'Thiếu một trong ba thành phần Kiến thức, Năng lực hoặc Phẩm chất theo Phụ lục IV CV 5512.',
      suggestion: 'Bổ sung đầy đủ cả 3 tiểu mục mục tiêu trước khi hoàn thiện.'
    });
  }
  const vagueMatch = objAll.match(/\b(hiểu|nắm được|cảm thụ|cảm nhận|biết)\b/gi);
  if (vagueMatch) {
    findings.push({
      level: 'warning',
      section: 'I. Mục tiêu',
      message: `Phát hiện động từ khó đo lường (${[...new Set(vagueMatch.map((x) => x.toLowerCase()))].join(', ')}).`,
      suggestion: 'Cân nhắc thay bằng động từ hành vi theo Bloom sửa đổi (nhận biết, phân tích, lí giải, trình bày, đánh giá) gắn với sản phẩm.'
    });
  }
  if (!/(không gian|thời gian|cốt truyện|nhân vật)/i.test(objAll)) {
    findings.push({
      level: 'warning',
      section: 'I. Mục tiêu vs YCCĐ TT 32/2018',
      message: 'Mục tiêu chưa nêu tường minh các yếu tố thể loại truyện thần thoại (không gian, thời gian, cốt truyện, nhân vật).',
      suggestion: 'Đối chiếu lại YCCĐ Đọc hiểu Ngữ văn 10 (Thông tư 32/2018, tr. 60).'
    });
  }

  // 2. Check Part II Materials
  const mat = content?.materials || {};
  if (!nonSpaceLen(mat.teacher) || !nonSpaceLen(mat.student)) {
    findings.push({
      level: 'error',
      section: 'II. Thiết bị & học liệu',
      message: 'Chưa liệt kê đầy đủ học liệu của giáo viên hoặc phần chuẩn bị của học sinh.',
      suggestion: 'Bổ sung rõ bộ SGK, phiếu học tập và phương tiện dạy học dự kiến.'
    });
  }
  if (!mat.source_verified) {
    findings.push({
      level: 'warning',
      section: 'II. Thiết bị & học liệu',
      message: 'Sinh viên chưa xác nhận đã kiểm chứng nguồn gốc và bản quyền học liệu.',
      suggestion: 'Kiểm tra lại trích dẫn văn bản SGK và bản quyền hình ảnh/video, sau đó đánh dấu xác nhận.'
    });
  }

  // 3. Check Part III Activities 1-4
  const acts = content?.activities || {};
  const actKeys = ['activity_1', 'activity_2', 'activity_3', 'activity_4'];
  for (const key of actKeys) {
    const a = acts[key] || {};
    const missing = [];
    if (!nonSpaceLen(a.objective)) missing.push('a) Mục tiêu');
    if (!nonSpaceLen(a.content)) missing.push('b) Nội dung');
    if (!nonSpaceLen(a.product)) missing.push('c) Sản phẩm');
    const s = a.steps || {};
    const missingSteps = [];
    if (!nonSpaceLen(s.step1_transfer)) missingSteps.push('Bước 1');
    if (!nonSpaceLen(s.step2_execute)) missingSteps.push('Bước 2');
    if (!nonSpaceLen(s.step3_report)) missingSteps.push('Bước 3');
    if (!nonSpaceLen(s.step4_conclude)) missingSteps.push('Bước 4');
    if (missingSteps.length) missing.push(`d) Tổ chức thực hiện (thiếu ${missingSteps.join(', ')})`);

    if (missing.length) {
      findings.push({
        level: 'error',
        section: a.name || key,
        message: `Chưa đủ cấu trúc Phụ lục IV CV 5512: thiếu ${missing.join('; ')}.`,
        suggestion: 'Hoàn thành đủ 4 tiểu mục a, b, c, d (4 bước) để bảo đảm tổ chức hoạt động học tích cực theo CV 3175.'
      });
    }
  }

  // 4. Optional anonymized LLM pedagogical cross-check (read-only)
  let aiNotes = [];
  if (process.env.GEMINI_API_KEY) {
    try {
      const prompts = loadPrompts();
      const anonContent = anonymizeText(JSON.stringify(content));
      const ragContext = buildRagContextText(ragLesson);
      const reviewPrompt = [
        prompts.system_guardrails,
        '',
        'BỐI CẢNH RAG:',
        ragContext,
        '',
        'NHIỆM VỤ RÀ SOÁT CHÉO (CHỈ CẢNH BÁO, TUYỆT ĐỐI KHÔNG VIẾT LẠI KHBD):',
        prompts.sections?.review?.task_instruction || '',
        'DỮ LIỆU KHBD (ĐÃ ẨN DANH):',
        anonContent.text,
        '',
        'Trả về JSON đúng mẫu: {"summary": "...", "findings": [{"level": "warning|info", "section": "...", "message": "...", "suggestion": "..."}]} (tối đa 4 nhận xét ngắn gọn).'
      ].join('\n');
      const aiRes = await callGeminiJson(reviewPrompt, 20000);
      if (Array.isArray(aiRes.findings)) {
        aiNotes = aiRes.findings.slice(0, 4).map((f) => ({
          level: f.level === 'error' ? 'warning' : f.level || 'info',
          section: String(f.section || 'Đối chiếu AI'),
          message: String(f.message || ''),
          suggestion: String(f.suggestion || '')
        }));
      }
    } catch {
      aiNotes.push({
        level: 'info',
        section: 'Kiểm tra kết nối AI',
        message: 'Đã hoàn thành rà soát cấu trúc chuẩn CV 5512; bỏ qua bước đối chiếu AI bổ sung do gián đoạn tạm thời.',
        suggestion: 'Thử lại sau hoặc tự đối chiếu với bảng YCCĐ.'
      });
    }
  }

  const allFindings = [...findings, ...aiNotes];
  return {
    ai_label: DEFAULT_AI_LABEL,
    auto_overwritten: false,
    summary:
      findings.filter((f) => f.level === 'error').length === 0
        ? 'Cấu trúc cơ bản đạt khung Phụ lục IV; xem các cảnh báo bên dưới để tinh chỉnh trước khi xuất bản.'
        : `Phát hiện ${findings.filter((f) => f.level === 'error').length} điểm thiếu cấu trúc và ${findings.filter((f) => f.level === 'warning').length} cảnh báo sư phạm. Hệ thống KHÔNG tự động sửa bài viết của bạn.`,
    findings: allFindings
  };
}

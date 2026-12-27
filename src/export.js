import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx';

const FONT = 'Times New Roman';
const SIZE_BODY = 26; // 13pt
const SIZE_TITLE = 30; // 15pt
const SIZE_SMALL = 22; // 11pt

function run(text, opts = {}) {
  return new TextRun({
    text: String(text ?? ''),
    font: FONT,
    size: opts.size || SIZE_BODY,
    bold: Boolean(opts.bold),
    italics: Boolean(opts.italics),
    color: opts.color
  });
}

function para(children, opts = {}) {
  return new Paragraph({
    alignment: opts.align || AlignmentType.LEFT,
    spacing: { before: opts.before ?? 60, after: opts.after ?? 80, line: 276 },
    children: Array.isArray(children) ? children : [run(children, opts)]
  });
}

function labelValue(label, value) {
  const lines = String(value || '(Chưa nhập)').split(/\r?\n/);
  const out = [para([run(`${label} `, { bold: true }), run(lines[0] || '')])];
  for (let i = 1; i < lines.length; i += 1) {
    out.push(para([run(lines[i])]));
  }
  return out;
}

const DECISION_LABELS = {
  keep: 'Giữ gợi ý',
  edit: 'Chỉnh sửa',
  discard: 'Loại bỏ'
};

const SECTION_LABELS = {
  objectives: 'I. Mục tiêu',
  materials: 'II. Thiết bị & học liệu',
  activity_1: 'III. HĐ 1 (Mở đầu)',
  activity_2: 'III. HĐ 2 (Hình thành kiến thức)',
  activity_3: 'III. HĐ 3 (Luyện tập)',
  activity_4: 'III. HĐ 4 (Vận dụng)'
};

function cell(text, opts = {}) {
  return new TableCell({
    width: opts.width ? { size: opts.width, type: WidthType.PERCENTAGE } : undefined,
    shading: opts.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    children: [para([run(text, { bold: opts.bold, size: SIZE_SMALL })], { before: 20, after: 20 })]
  });
}

export async function buildLessonDocx(lesson, ragLesson, interactions = []) {
  const content =
    typeof lesson.content_json === 'string' ? JSON.parse(lesson.content_json) : lesson.content_json || {};
  const obj = content.objectives || {};
  const mat = content.materials || {};
  const acts = content.activities || {};

  const children = [
    para('KẾ HOẠCH BÀI DẠY', { align: AlignmentType.CENTER, bold: true, size: SIZE_TITLE, after: 40 }),
    para('(Theo khung Phụ lục IV – Công văn số 5512/BGDĐT-GDTrH)', {
      align: AlignmentType.CENTER,
      italics: true,
      size: SIZE_SMALL,
      after: 160
    }),
    para([
      run('Môn học: ', { bold: true }),
      run(`${lesson.subject}    `),
      run('Khối lớp: ', { bold: true }),
      run(`${lesson.grade}    `),
      run('Thời lượng: ', { bold: true }),
      run(`${lesson.periods} tiết`)
    ]),
    para([run('Tên bài dạy: ', { bold: true }), run(lesson.title)]),
    para([
      run('Mã sinh viên thực hiện (ẩn danh): ', { bold: true }),
      run(`${lesson.student_anon_code || 'SV_01'}    `),
      run('Lớp học phần: ', { bold: true }),
      run(`${lesson.class_code || ''}    `),
      run('Hình thức: ', { bold: true }),
      run(lesson.lesson_mode === 'improve' ? 'Cải tiến bài dạy cũ' : 'Tạo bài dạy mới')
    ]),
    ...labelValue('Đặc điểm đối tượng học sinh:', lesson.student_profile),
    ...labelValue(
      'Căn cứ YCCĐ (CT GDPT 2018):',
      (ragLesson?.sources || ['Thông tư 32/2018/TT-BGDĐT', 'Công văn 3175/BGDĐT-GDTrH']).join('; ')
    ),

    para('I. MỤC TIÊU', { bold: true, before: 180, after: 80 }),
    ...labelValue('1. Về kiến thức:', obj.knowledge),
    ...labelValue('2. Về năng lực:', obj.competence),
    ...labelValue('3. Về phẩm chất:', obj.quality),

    para('II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU', { bold: true, before: 180, after: 80 }),
    ...labelValue('1. Đối với giáo viên:', mat.teacher),
    ...labelValue('2. Đối với học sinh:', mat.student),
    ...labelValue(
      '3. Kiểm chứng nguồn gốc & bản quyền học liệu:',
      mat.source_verified ? 'Sinh viên đã tự đối chiếu nguồn gốc SGK và bản quyền.' : 'Chưa đánh dấu xác nhận kiểm chứng.'
    ),

    para('III. TIẾN TRÌNH DẠY HỌC', { bold: true, before: 180, after: 80 })
  ];

  for (const key of ['activity_1', 'activity_2', 'activity_3', 'activity_4']) {
    const a = acts[key] || {};
    const s = a.steps || {};
    children.push(para(a.name || SECTION_LABELS[key] || key, { bold: true, before: 140, after: 60 }));
    children.push(...labelValue('a) Mục tiêu:', a.objective));
    children.push(...labelValue('b) Nội dung:', a.content));
    children.push(...labelValue('c) Sản phẩm:', a.product));
    children.push(para('d) Tổ chức thực hiện:', { bold: true, before: 40, after: 40 }));
    children.push(...labelValue('  - Bước 1 (Chuyển giao nhiệm vụ):', s.step1_transfer));
    children.push(...labelValue('  - Bước 2 (Thực hiện nhiệm vụ):', s.step2_execute));
    children.push(...labelValue('  - Bước 3 (Báo cáo, thảo luận):', s.step3_report));
    children.push(...labelValue('  - Bước 4 (Kết luận, nhận định):', s.step4_conclude));
  }

  // Page break + AI Disclosure Appendix
  const total = interactions.length;
  const counts = { keep: 0, edit: 0, discard: 0, pending: 0 };
  for (const it of interactions) {
    if (it.decision && counts[it.decision] !== undefined) counts[it.decision] += 1;
    else counts.pending += 1;
  }
  const pct = (n) => (total > 0 ? `${Math.round((n / total) * 100)}%` : '0%');

  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(
    para('PHỤ LỤC: BẢN CÔNG KHAI SỬ DỤNG TRÍ TUỆ NHÂN TẠO (AI DISCLOSURE)', {
      align: AlignmentType.CENTER,
      bold: true,
      size: SIZE_TITLE,
      after: 80
    })
  );
  children.push(
    para(
      'Tài liệu này tổng hợp trung thực toàn bộ lịch sử tham vấn AI phản biện trong quá trình thiết kế Kế hoạch bài dạy, tuân thủ nguyên tắc minh bạch học thuật (Luật Trí tuệ nhân tạo 134/2025/QH15, Thông tư 49/2026/TT-BGDĐT). AI chỉ đóng vai trò gợi ý phản biện trên bản nháp của sinh viên; sinh viên tự kiểm chứng và chịu trách nhiệm về nội dung cuối cùng.',
      { italics: true, size: SIZE_SMALL, after: 120 }
    )
  );
  const activeMin = Math.round(((Number(lesson.active_seconds) || 0) / 60) * 10) / 10;
  children.push(
    para([
      run('Tổng số lượt gọi AI gợi ý: ', { bold: true }),
      run(`${total}    `),
      run('Giữ gợi ý: ', { bold: true }),
      run(`${counts.keep} (${pct(counts.keep)})    `),
      run('Chỉnh sửa: ', { bold: true }),
      run(`${counts.edit} (${pct(counts.edit)})    `),
      run('Loại bỏ: ', { bold: true }),
      run(`${counts.discard} (${pct(counts.discard)})`)
    ])
  );
  children.push(
    para([
      run('Số lần tự kiểm tra (Rà soát): ', { bold: true }),
      run(`${Number(lesson.review_count) || 0}    `),
      run('Thời gian thao tác thực tế: ', { bold: true }),
      run(`${activeMin} phút`)
    ])
  );

  const clip = (s, max = 280) => {
    const clean = String(s || '').trim();
    if (!clean) return '—';
    return clean.length > max ? `${clean.slice(0, max)}…` : clean;
  };

  const borderSpec = { style: BorderStyle.SINGLE, size: 4, color: '64748B' };
  const tableRows = [
    new TableRow({
      tableHeader: true,
      children: [
        cell('STT', { bold: true, fill: 'E2E8F0', width: 5 }),
        cell('Mục KHBD', { bold: true, fill: 'E2E8F0', width: 14 }),
        cell('Quyết định', { bold: true, fill: 'E2E8F0', width: 12 }),
        cell('Nội dung AI gợi ý', { bold: true, fill: 'E2E8F0', width: 25 }),
        cell('Nội dung SV chỉnh sửa', { bold: true, fill: 'E2E8F0', width: 24 }),
        cell('Lý do sư phạm', { bold: true, fill: 'E2E8F0', width: 20 })
      ]
    })
  ];

  if (interactions.length === 0) {
    tableRows.push(
      new TableRow({
        children: [
          cell('1', { width: 5 }),
          cell('Toàn bài', { width: 14 }),
          cell('Không gọi AI', { width: 12 }),
          cell('—', { width: 25 }),
          cell('—', { width: 24 }),
          cell('Sinh viên tự soạn thảo toàn bộ không sử dụng gợi ý AI.', { width: 20 })
        ]
      })
    );
  } else {
    interactions.forEach((it, idx) => {
      let aiText = it.ai_suggested_text || '';
      if (!aiText && it.response_json) {
        try {
          const parsed = JSON.parse(it.response_json);
          aiText = (parsed.options || []).map((o, i) => `PA${i + 1}: ${o.content || ''}`).join('\n');
        } catch {}
      }
      tableRows.push(
        new TableRow({
          children: [
            cell(String(idx + 1), { width: 5 }),
            cell(SECTION_LABELS[it.section_key] || it.section_key, { width: 14 }),
            cell(DECISION_LABELS[it.decision] || 'Chưa xác nhận', { width: 12 }),
            cell(clip(aiText), { width: 25 }),
            cell(clip(it.student_revised_text || ''), { width: 24 }),
            cell(it.rationale || '(Chưa ghi lý do)', { width: 20 })
          ]
        })
      );
    });
  }

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: borderSpec,
        bottom: borderSpec,
        left: borderSpec,
        right: borderSpec,
        insideHorizontal: borderSpec,
        insideVertical: borderSpec
      },
      rows: tableRows
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1134, bottom: 1134, left: 1417, right: 1134 } // 2cm top/bottom/right, 2.5cm left
          }
        },
        children
      }
    ]
  });

  return Packer.toBuffer(doc);
}

function csvEscape(val) {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildAnalyticsCsv(rows) {
  const headers = [
    'interaction_id',
    'lesson_id',
    'student_anon_code',
    'class_code',
    'lesson_mode',
    'lesson_title',
    'section_key',
    'selected_option_index',
    'decision',
    'ai_suggested_text',
    'student_revised_text',
    'rationale',
    'review_count',
    'active_duration_sec',
    'ai_created_at',
    'decided_at',
    'decision_latency_sec',
    'total_score'
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    let latency = '';
    if (r.created_at && r.decided_at) {
      const diff = (Date.parse(r.decided_at) - Date.parse(r.created_at)) / 1000;
      if (Number.isFinite(diff) && diff >= 0) latency = diff.toFixed(1);
    }
    lines.push(
      [
        r.id,
        r.lesson_id,
        r.student_anon_code,
        r.class_code,
        r.lesson_mode || 'new',
        r.lesson_title,
        r.section_key,
        r.selected_option_index ?? '',
        r.decision || 'pending',
        r.ai_suggested_text || '',
        r.student_revised_text || '',
        r.rationale || '',
        Number(r.review_count) || 0,
        Number(r.active_seconds) || 0,
        r.created_at || '',
        r.decided_at || '',
        latency,
        r.total_score ?? ''
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildLessonSummaryCsv(rows) {
  const headers = [
    'lesson_id',
    'student_anon_code',
    'class_code',
    'lesson_mode',
    'lesson_title',
    'status',
    'ai_calls_total',
    'ai_calls_objectives',
    'ai_calls_materials',
    'ai_calls_activity_1',
    'ai_calls_activity_2',
    'ai_calls_activity_3',
    'ai_calls_activity_4',
    'keep_count',
    'edit_count',
    'discard_count',
    'pending_count',
    'keep_rate_pct',
    'edit_rate_pct',
    'discard_rate_pct',
    'review_count',
    'active_duration_sec',
    'active_duration_min',
    'wall_duration_min',
    'started_at',
    'submitted_at',
    'total_score'
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => csvEscape(r[h] ?? '')).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

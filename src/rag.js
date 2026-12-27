import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const RAG_PATH = path.join(DATA_DIR, 'rag-index.json');
const PROMPTS_PATH = path.join(DATA_DIR, 'prompt-templates.json');

export function loadRag() {
  return JSON.parse(fs.readFileSync(RAG_PATH, 'utf8'));
}

export function saveRag(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(RAG_PATH, JSON.stringify(data, null, 2), 'utf8');
}

export function loadPrompts() {
  return JSON.parse(fs.readFileSync(PROMPTS_PATH, 'utf8'));
}

export function savePrompts(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PROMPTS_PATH, JSON.stringify(data, null, 2), 'utf8');
}

export function getLessonRag(ragId) {
  const rag = loadRag();
  return (rag.lessons || []).find((l) => l.id === ragId) || rag.lessons?.[0] || null;
}

export function buildRagContextText(ragLesson) {
  if (!ragLesson) return '';
  const rag = loadRag();
  const yccd = ragLesson.yccd || {};
  const lines = [
    `Môn học: ${ragLesson.subject} | Khối lớp: ${ragLesson.grade} | Bài dạy: ${ragLesson.title} | Thời lượng: ${ragLesson.periods} tiết`,
    `Nguồn pháp lý: ${(ragLesson.sources || []).join('; ')}`,
    '--- YÊU CẦU CẦN ĐẠT (Thông tư 32/2018/TT-BGDĐT) ---',
    ...(yccd.noi_dung || []).map((x) => `- [Nội dung] ${x}`),
    ...(yccd.hinh_thuc || []).map((x) => `- [Hình thức] ${x}`),
    ...(yccd.lien_he || []).map((x) => `- [Liên hệ - Kết nối] ${x}`),
    '--- ĐỊNH HƯỚNG PHƯƠNG PHÁP & ĐÁNH GIÁ (Công văn 3175/BGDĐT-GDTrH) ---',
    ...(ragLesson.cv3175_guidelines || []).map((x) => `- ${x}`),
    '--- KHUNG PHỤ LỤC IV (Công văn 5512/BGDĐT-GDTrH) ---',
    ...(rag.legal_references?.cv_5512?.key_requirements || []).map((x) => `- ${x}`),
    '--- THANG BLOOM SỬA ĐỔI (Anderson & Krathwohl, 2001) ---',
    ...(rag.bloom_taxonomy || []).map((b) => `- ${b.level}: ${b.verbs.join(', ')}`)
  ];
  return lines.join('\n');
}

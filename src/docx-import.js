import zlib from 'node:zlib';
import { defaultLessonContent } from './db.js';

const MAX_XML_BYTES = 4 * 1024 * 1024;

function decodeXmlEntities(text) {
  return String(text || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

export function extractTextFromDocxBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22 || buf.subarray(0, 2).toString('ascii') !== 'PK') {
    throw new Error('Tệp không phải định dạng .docx hợp lệ.');
  }

  let eocd = -1;
  const minOffset = Math.max(0, buf.length - 65558);
  for (let i = buf.length - 22; i >= minOffset; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) {
    throw new Error('Không đọc được cấu trúc tệp .docx.');
  }

  const cdOffset = buf.readUInt32LE(eocd + 16);
  let pos = cdOffset;
  let xml = null;

  while (pos + 46 <= eocd && buf.readUInt32LE(pos) === 0x02014b50) {
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOff = buf.readUInt32LE(pos + 42);
    const entryName = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    if (entryName === 'word/document.xml') {
      if (localOff + 30 > buf.length || buf.readUInt32LE(localOff) !== 0x04034b50) {
        throw new Error('Cấu trúc nội dung word/document.xml bị lỗi.');
      }
      const lNameLen = buf.readUInt16LE(localOff + 26);
      const lExtraLen = buf.readUInt16LE(localOff + 28);
      const start = localOff + 30 + lNameLen + lExtraLen;
      const slice = buf.subarray(start, start + compSize);
      if (method === 8) {
        xml = zlib.inflateRawSync(slice, { maxOutputLength: MAX_XML_BYTES }).toString('utf8');
      } else if (method === 0) {
        if (slice.length > MAX_XML_BYTES) {
          throw new Error('Nội dung tài liệu vượt quá giới hạn cho phép.');
        }
        xml = slice.toString('utf8');
      } else {
        throw new Error('Phương thức nén trong tệp .docx chưa được hỗ trợ.');
      }
      break;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }

  if (!xml) {
    throw new Error('Không tìm thấy nội dung văn bản (word/document.xml) trong tệp .docx.');
  }

  const withBreaks = xml
    .replace(/<w:br[^>]*\/>/gi, '\n')
    .replace(/<w:tab[^>]*\/>/gi, '\t')
    .replace(/<\/w:tc>/gi, ' | ')
    .replace(/<\/w:tr>/gi, '\n')
    .replace(/<\/w:p>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  return decodeXmlEntities(withBreaks)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function appendField(existing, line) {
  return existing ? `${existing}\n${line}` : line;
}

export function parseOldLessonText(rawText, fallbackTitle = '') {
  const cleanText = String(rawText || '').replace(/\r\n?/g, '\n').trim();
  const lines = cleanText.split('\n').map((l) => l.trim()).filter(Boolean);
  const content = defaultLessonContent();

  let title = String(fallbackTitle || '').trim();
  let part = null; // 'objectives' | 'materials' | 'activities'
  let sub = null;
  let actKey = null;
  let actSub = null;
  let matchedAnySection = false;

  for (const line of lines) {
    if (!title) {
      const tm = line.match(/^(?:Tên\s*bài(?:\s*dạy|\s*học)?|Bài\s*\d*)\s*[:：\-]\s*(.+)$/i);
      if (tm && tm[1].trim().length >= 3) {
        title = tm[1].trim().slice(0, 180);
        continue;
      }
    }

    if (/^(?:I|1)\s*[\.\)]\s*MỤC\s*TIÊU/i.test(line)) {
      part = 'objectives';
      sub = 'knowledge';
      actKey = null;
      actSub = null;
      matchedAnySection = true;
      continue;
    }
    if (/^(?:II|2)\s*[\.\)]\s*(?:THIẾT\s*BỊ|HỌC\s*LIỆU)/i.test(line)) {
      part = 'materials';
      sub = 'teacher';
      actKey = null;
      actSub = null;
      matchedAnySection = true;
      continue;
    }
    if (/^(?:III|3)\s*[\.\)]\s*TIẾN\s*TRÌNH/i.test(line)) {
      part = 'activities';
      sub = null;
      actKey = 'activity_1';
      actSub = 'content';
      matchedAnySection = true;
      continue;
    }

    if (part === 'objectives') {
      if (/kiến\s*thức/i.test(line) && /^(?:\d+[\.\)]|\-|\*|[a-c]\)|Về\s*kiến)/i.test(line)) {
        sub = 'knowledge';
        const rest = line.replace(/^.*?kiến\s*thức\s*[:：\-]?\s*/i, '').trim();
        if (rest) content.objectives.knowledge = appendField(content.objectives.knowledge, rest);
        continue;
      }
      if (/năng\s*lực/i.test(line) && /^(?:\d+[\.\)]|\-|\*|[a-c]\)|Về\s*năng)/i.test(line)) {
        sub = 'competence';
        const rest = line.replace(/^.*?năng\s*lực\s*[:：\-]?\s*/i, '').trim();
        if (rest) content.objectives.competence = appendField(content.objectives.competence, rest);
        continue;
      }
      if (/phẩm\s*chất/i.test(line) && /^(?:\d+[\.\)]|\-|\*|[a-c]\)|Về\s*phẩm)/i.test(line)) {
        sub = 'quality';
        const rest = line.replace(/^.*?phẩm\s*chất\s*[:：\-]?\s*/i, '').trim();
        if (rest) content.objectives.quality = appendField(content.objectives.quality, rest);
        continue;
      }
      const key = sub || 'knowledge';
      content.objectives[key] = appendField(content.objectives[key], line);
      continue;
    }

    if (part === 'materials') {
      if (/giáo\s*viên/i.test(line) && /^(?:\d+[\.\)]|\-|\*|Đối\s*với)/i.test(line)) {
        sub = 'teacher';
        const rest = line.replace(/^.*?giáo\s*viên\s*[:：\-]?\s*/i, '').trim();
        if (rest) content.materials.teacher = appendField(content.materials.teacher, rest);
        continue;
      }
      if (/học\s*sinh/i.test(line) && /^(?:\d+[\.\)]|\-|\*|Đối\s*với)/i.test(line)) {
        sub = 'student';
        const rest = line.replace(/^.*?học\s*sinh\s*[:：\-]?\s*/i, '').trim();
        if (rest) content.materials.student = appendField(content.materials.student, rest);
        continue;
      }
      const key = sub || 'teacher';
      content.materials[key] = appendField(content.materials[key], line);
      continue;
    }

    if (part === 'activities') {
      const actMatch = line.match(/^(?:Hoạt\s*động|HĐ)\s*([1-4])\b/i);
      if (actMatch) {
        actKey = `activity_${actMatch[1]}`;
        actSub = 'content';
        content.activities[actKey].name = line.slice(0, 140);
        continue;
      }
      const target = content.activities[actKey || 'activity_1'];
      if (/^a\s*[\.\)]\s*mục\s*tiêu/i.test(line)) {
        actSub = 'objective';
        const rest = line.replace(/^a\s*[\.\)]\s*mục\s*tiêu\s*[:：\-]?\s*/i, '').trim();
        if (rest) target.objective = appendField(target.objective, rest);
        continue;
      }
      if (/^b\s*[\.\)]\s*nội\s*dung/i.test(line)) {
        actSub = 'content';
        const rest = line.replace(/^b\s*[\.\)]\s*nội\s*dung\s*[:：\-]?\s*/i, '').trim();
        if (rest) target.content = appendField(target.content, rest);
        continue;
      }
      if (/^c\s*[\.\)]\s*sản\s*phẩm/i.test(line)) {
        actSub = 'product';
        const rest = line.replace(/^c\s*[\.\)]\s*sản\s*phẩm\s*[:：\-]?\s*/i, '').trim();
        if (rest) target.product = appendField(target.product, rest);
        continue;
      }
      if (/^d\s*[\.\)]\s*tổ\s*chức/i.test(line)) {
        actSub = 'step1_transfer';
        continue;
      }
      const stepMatch = line.match(/^(?:[\-\*\u2022]\s*)?Bước\s*([1-4])\b[^\:：]*[:：\-]?\s*(.*)$/i);
      if (stepMatch) {
        const map = {
          1: 'step1_transfer',
          2: 'step2_execute',
          3: 'step3_report',
          4: 'step4_conclude'
        };
        actSub = map[stepMatch[1]];
        if (stepMatch[2]?.trim()) {
          target.steps[actSub] = appendField(target.steps[actSub], stepMatch[2].trim());
        }
        continue;
      }

      if (actSub && actSub.startsWith('step')) {
        target.steps[actSub] = appendField(target.steps[actSub], line);
      } else {
        const k = actSub || 'content';
        target[k] = appendField(target[k], line);
      }
    }
  }

  // Guarantee zero text loss if old lesson didn't follow exact Phụ lục IV headings
  if (!matchedAnySection && cleanText) {
    content.activities.activity_2.content = cleanText;
    content.objectives.knowledge = cleanText.slice(0, 260);
  }

  if (!title) {
    title = 'Kế hoạch bài dạy (Cải tiến)';
  }

  return { title, content };
}

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';

const TEST_DB = path.resolve(process.cwd(), 'data', 'test-app.db');
for (const suffix of ['', '-wal', '-shm']) {
  fs.rmSync(TEST_DB + suffix, { force: true });
}
process.env.DB_PATH = TEST_DB;

await import('../src/env.js');
const { app } = await import('../server.js');
const { anonymizeText } = await import('../src/ai.js');

const server = await new Promise((resolve) => {
  const s = app.listen(0, () => resolve(s));
});
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

async function req(method, urlPath, { body, cookie } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const setCookie = res.headers.get('set-cookie');
  const nextCookie = setCookie ? setCookie.split(';')[0] : cookie;
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, cookie: nextCookie, headers: res.headers };
}

function extractDocxXml(buf) {
  // Parse ZIP central directory / local headers cleanly using node:zlib
  let offset = 0;
  while (offset + 30 < buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) break;
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    const dataStart = offset + 30 + nameLen + extraLen;
    if (name === 'word/document.xml') {
      const slice = buf.subarray(dataStart, dataStart + compSize);
      return (method === 8 ? zlib.inflateRawSync(slice) : slice).toString('utf8');
    }
    if (compSize === 0 && (buf.readUInt16LE(offset + 6) & 0x08)) {
      // Fallback scan for next PK header when data descriptor is used
      const nextPk = buf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), dataStart);
      if (nextPk === -1) break;
      if (name === 'word/document.xml') {
        const slice = buf.subarray(dataStart, nextPk - 16);
        return zlib.inflateRawSync(slice).toString('utf8');
      }
      offset = nextPk;
      continue;
    }
    offset = dataStart + compSize;
  }
  // Fallback via Central Directory if local headers used data descriptors (flag bit 3)
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd !== -1) {
    const cdOffset = buf.readUInt32LE(eocd + 16);
    let pos = cdOffset;
    while (pos < eocd && buf.readUInt32LE(pos) === 0x02014b50) {
      const method = buf.readUInt16LE(pos + 10);
      const compSize = buf.readUInt32LE(pos + 20);
      const nameLen = buf.readUInt16LE(pos + 28);
      const extraLen = buf.readUInt16LE(pos + 30);
      const commentLen = buf.readUInt16LE(pos + 32);
      const localOff = buf.readUInt32LE(pos + 42);
      const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
      if (name === 'word/document.xml') {
        const lNameLen = buf.readUInt16LE(localOff + 26);
        const lExtraLen = buf.readUInt16LE(localOff + 28);
        const start = localOff + 30 + lNameLen + lExtraLen;
        const slice = buf.subarray(start, start + compSize);
        return (method === 8 ? zlib.inflateRawSync(slice) : slice).toString('utf8');
      }
      pos += 46 + nameLen + extraLen + commentLen;
    }
  }
  throw new Error('word/document.xml not found in docx');
}

async function login(username, password) {
  const r = await req('POST', '/api/auth/login', { body: { username, password } });
  assert.equal(r.status, 200, `Login failed for ${username}`);
  return r.cookie;
}

try {
  // 1. Health & unauth protection
  const health = await req('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  const unauth = await req('GET', '/api/lessons');
  assert.equal(unauth.status, 401);
  console.log('1. Health & Auth gate OK');

  // 2. Login all 4 roles/accounts
  const sv01 = await login('sv01', '123456');
  const gv01 = await login('gv01', '123456');
  const gv02 = await login('gv02', '123456');
  const admin = await login('admin', 'Admin@123');
  console.log('2. Demo logins OK');

  // 3. RBAC isolation
  assert.equal((await req('GET', '/api/admin/logs', { cookie: sv01 })).status, 403);
  assert.equal((await req('GET', '/api/analytics/csv', { cookie: sv01 })).status, 403);
  assert.equal((await req('GET', '/api/lessons/1', { cookie: gv02 })).status, 403);
  assert.equal(
    (await req('PUT', '/api/lessons/1/grade', { cookie: gv02, body: { rubric: { TC1: 3, TC2: 3, TC3: 3, TC4: 3, TC5: 3, TC6: 3 } } })).status,
    403
  );
  assert.equal((await req('GET', '/api/lessons/1', { cookie: gv01 })).status, 200);
  const gradeRes = await req('PUT', '/api/lessons/1/grade', {
    cookie: gv01,
    body: {
      rubric: { TC1: 3, TC2: 3, TC3: 3, TC4: 4, TC5: 3, TC6: 4 },
      lecturer_feedback: 'Cần thay động từ đo lường được ở Phần I.'
    }
  });
  assert.equal(gradeRes.status, 200);
  assert.ok(gradeRes.data.total_score > 0);
  console.log('3. RBAC & class-scoped grading OK');

  // 4. Draft-first guardrail (empty/short draft blocked)
  const emptyAi = await req('POST', '/api/ai/suggest', {
    cookie: sv01,
    body: { lesson_id: 1, section_key: 'objectives', draft: { knowledge: 'ngắn', competence: '', quality: '' } }
  });
  assert.equal(emptyAi.status, 400);
  console.log('4. Draft-first empty block OK');

  // 5. PII anonymization unit check
  const piiRes = anonymizeText(
    'Họ và tên: Nguyễn Văn An\nMSSV: 4801101234\nEmail: nguyenan@hcmue.edu.vn\nSĐT: 0912345678\nNội dung bản nháp mục tiêu bài Thần Trụ Trời.'
  );
  assert.ok(piiRes.redactedCount >= 4);
  assert.ok(!piiRes.text.includes('Nguyễn Văn An'));
  assert.ok(!piiRes.text.includes('4801101234'));
  assert.ok(!piiRes.text.includes('nguyenan@hcmue.edu.vn'));
  assert.ok(!piiRes.text.includes('0912345678'));
  assert.ok(piiRes.text.includes('Thần Trụ Trời'));
  console.log('5. PII anonymization OK');

  // 6. Real Gemini API suggestion
  const aiSuggest = await req('POST', '/api/ai/suggest', {
    cookie: sv01,
    body: {
      lesson_id: 1,
      section_key: 'objectives',
      draft: {
        knowledge: 'Học sinh nắm được cốt truyện và nhân vật Thần Trụ Trời trong thần thoại Việt Nam.',
        competence: 'Giúp học sinh hiểu nội dung truyện Thần Trụ Trời, cảm thụ được vẻ đẹp nhân vật và rèn kĩ năng làm việc nhóm.',
        quality: 'Trân trọng giá trị văn hóa dân gian.'
      }
    }
  });
  assert.equal(aiSuggest.status, 200, `AI suggest error: ${JSON.stringify(aiSuggest.data)}`);
  assert.ok(aiSuggest.data.ai_label.includes('Nội dung do AI gợi ý'));
  assert.ok(aiSuggest.data.critique.length > 10);
  assert.ok(aiSuggest.data.options.length >= 2 && aiSuggest.data.options.length <= 3);
  assert.ok(aiSuggest.data.checklist.length >= 2);
  console.log('6. Real Gemini AI suggestion OK (options:', aiSuggest.data.options.length, ')');

  // 7. Decision + mandatory rationale enforcement
  const interId = aiSuggest.data.interaction_id;
  const badDec = await req('POST', `/api/ai/interactions/${interId}/decision`, {
    cookie: sv01,
    body: { decision: 'edit', rationale: 'ngắn' }
  });
  assert.equal(badDec.status, 400);
  const goodDec = await req('POST', `/api/ai/interactions/${interId}/decision`, {
    cookie: sv01,
    body: {
      decision: 'edit',
      rationale: 'Điều chỉnh động từ hiểu thành nhận biết và phân tích theo YCCĐ Thông tư 32/2018.'
    }
  });
  assert.equal(goodDec.status, 200);
  console.log('7. Decision & rationale validation OK');

  // 8. Non-overwriting Review check
  const beforeLesson = await req('GET', '/api/lessons/1', { cookie: sv01 });
  const rev = await req('POST', '/api/ai/review', { cookie: sv01, body: { lesson_id: 1 } });
  assert.equal(rev.status, 200);
  assert.equal(rev.data.auto_overwritten, false);
  assert.ok(rev.data.findings.length > 0);
  const afterLesson = await req('GET', '/api/lessons/1', { cookie: sv01 });
  assert.equal(beforeLesson.data.lesson.content_json, afterLesson.data.lesson.content_json);
  console.log('8. Non-overwriting Review check OK (findings:', rev.data.findings.length, ')');

  // 9. Real DOCX export + AI Disclosure verification
  const docxRes = await req('GET', '/api/lessons/1/export-docx', { cookie: sv01 });
  assert.equal(docxRes.status, 200);
  assert.equal(docxRes.data.subarray(0, 2).toString('ascii'), 'PK');
  const docXml = extractDocxXml(docxRes.data);
  assert.ok(docXml.includes('Thần Trụ Trời'), 'Missing lesson title in DOCX XML');
  assert.ok(docXml.includes('BẢN CÔNG KHAI SỬ DỤNG TRÍ TUỆ NHÂN TẠO'), 'Missing AI Disclosure in DOCX XML');
  console.log('9. Valid .docx export with AI Disclosure OK (bytes:', docxRes.data.length, ')');

  // 10. UTF-8 BOM CSV export + Admin logs & retention check
  const csvRes = await req('GET', '/api/analytics/csv', { cookie: gv01 });
  assert.equal(csvRes.status, 200);
  const csvStr = csvRes.data.toString('utf8');
  assert.ok(csvStr.startsWith('\uFEFF'), 'CSV missing UTF-8 BOM');
  assert.ok(csvStr.includes('SV_01') && csvStr.includes('edit'));
  assert.ok(csvStr.includes('ai_suggested_text') && csvStr.includes('student_revised_text'));

  // 11. Active time heartbeat + review_count + summary analytics + SPSS summary CSV
  const hb = await req('POST', '/api/lessons/1/heartbeat', { cookie: sv01, body: { seconds: 90 } });
  assert.equal(hb.status, 200);
  assert.ok(hb.data.active_seconds >= 90);

  const sumRes = await req('GET', '/api/analytics/summary', { cookie: gv01 });
  assert.equal(sumRes.status, 200);
  assert.ok(sumRes.data.overview.total_lessons >= 1);
  assert.ok(sumRes.data.overview.total_reviews >= 1);
  assert.ok(sumRes.data.overview.by_section.objectives >= 1);

  const sumCsvRes = await req('GET', '/api/analytics/csv-summary', { cookie: gv01 });
  assert.equal(sumCsvRes.status, 200);
  const sumCsv = sumCsvRes.data.toString('utf8');
  assert.ok(sumCsv.startsWith('\uFEFF'));
  assert.ok(sumCsv.includes('review_count') && sumCsv.includes('active_duration_sec') && sumCsv.includes('ai_calls_objectives'));

  // 12. Old .docx import -> lesson_mode='improve'
  const impDocx = await req('POST', '/api/lessons/import', {
    cookie: sv01,
    body: {
      filename: 'bai-cu-than-tru-troi.docx',
      docx_base64: docxRes.data.toString('base64')
    }
  });
  assert.equal(impDocx.status, 201, `DOCX import failed: ${JSON.stringify(impDocx.data)}`);
  assert.equal(impDocx.data.lesson.lesson_mode, 'improve');
  assert.ok(impDocx.data.extracted_chars > 100);

  const adminLogs = await req('GET', '/api/admin/logs', { cookie: admin });
  assert.equal(adminLogs.status, 200);
  assert.ok(adminLogs.data.logs.length > 0);
  console.log('10-12. SPSS CSV (detail + summary), heartbeat, review_count, DOCX import & Admin logs OK');

  console.log('\nALL BACKEND VERIFICATION CHECKS PASSED!');
} finally {
  server.close();
  // Keep import clean then remove temporary test DB files
  const { db } = await import('../src/db.js');
  try { db.close(); } catch {}
  for (const suffix of ['', '-wal', '-shm']) {
    fs.rmSync(TEST_DB + suffix, { force: true });
  }
}

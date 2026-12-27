import crypto from 'node:crypto';
import { db } from './db.js';

const COOKIE_NAME = 'spai_session';
const TTL_MS = 12 * 60 * 60 * 1000;

function getSecret() {
  return process.env.SESSION_SECRET || 'dev-fallback-secret-change-in-env';
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hashHex] = stored.split(':');
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function sign(payloadB64) {
  return crypto.createHmac('sha256', getSecret()).update(payloadB64).digest('base64url');
}

export function createSessionToken(user) {
  const payload = {
    id: user.id,
    role: user.role,
    exp: Date.now() + TTL_MS
  };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${b64}.${sign(b64)}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [b64, sig] = token.split('.');
  const expectedSig = sign(b64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (!data?.id || !data?.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function parseEmailList(envVal) {
  return new Set(
    String(envVal || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function resolveGoogleRole(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return null;
  if (parseEmailList(process.env.ADMIN_EMAILS).has(clean)) return 'admin';
  if (parseEmailList(process.env.LECTURER_EMAILS).has(clean)) return 'lecturer';
  return null;
}

export function isAllowedGoogleEmail(email) {
  const allowed = parseEmailList(process.env.ALLOWED_EMAIL_DOMAINS);
  if (allowed.size === 0) return true;
  const domain = String(email || '').trim().toLowerCase().split('@')[1] || '';
  return allowed.has(domain);
}

export function serializeUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    anon_code: user.anon_code,
    class_code: user.class_code,
    name: user.name || null,
    email: user.email || null,
    avatar: user.avatar || null
  };
}

export function setSessionCookie(res, token) {
  const secure = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(TTL_MS / 1000)}${secure}`
  );
}

export function clearSessionCookie(res) {
  const secure = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}

export function requireAuth(req, res, next) {
  const cookies = parseCookies(req);
  const parsed = verifySessionToken(cookies[COOKIE_NAME]);
  if (!parsed) {
    return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' });
  }
  const user = db
    .prepare('SELECT id, username, role, anon_code, class_code, name, email, avatar, is_active FROM users WHERE id = ?')
    .get(parsed.id);
  if (!user || !user.is_active) {
    return res.status(401).json({ error: 'Tài khoản không hợp lệ hoặc đã bị khóa.' });
  }
  req.user = serializeUser(user);
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Bạn không có quyền truy cập chức năng này.' });
    }
    next();
  };
}

export function canAccessLesson(user, lesson) {
  if (!user || !lesson) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'student') return lesson.student_id === user.id;
  if (user.role === 'lecturer') return Boolean(user.class_code && lesson.class_code === user.class_code);
  return false;
}

export function canEditLesson(user, lesson) {
  if (!user || !lesson) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'student') return lesson.student_id === user.id;
  return false;
}

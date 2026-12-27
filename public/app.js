const $app = document.getElementById('app');
const $toasts = document.getElementById('toast-region');
const mobileMq = window.matchMedia('(max-width: 768px)');
const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
const sliderMemory = new Map();

const ROLE_LABELS = {
  student: 'Sinh viên',
  lecturer: 'Giảng viên',
  admin: 'Quản trị viên'
};

const STATUS_LABELS = {
  draft: { text: 'Bản nháp', cls: 'badge-warn' },
  submitted: { text: 'Đã nộp', cls: 'badge-info' },
  graded: { text: 'Đã chấm', cls: 'badge-ok' }
};

const MODE_LABELS = {
  new: { text: 'Bài mới', cls: 'badge-primary' },
  improve: { text: 'Cải tiến', cls: 'badge-crimson' }
};

const DECISION_LABELS = {
  keep: { text: 'Giữ', doneText: 'Đã giữ', cls: 'badge-ok' },
  edit: { text: 'Sửa', doneText: 'Đã sửa', cls: 'badge-primary' },
  discard: { text: 'Bỏ', doneText: 'Đã bỏ', cls: 'badge-crimson' }
};

const SECTION_LABELS = {
  objectives: 'I. Mục tiêu',
  materials: 'II. Học liệu',
  activity_1: 'HĐ 1: Mở đầu',
  activity_2: 'HĐ 2: Kiến thức mới',
  activity_3: 'HĐ 3: Luyện tập',
  activity_4: 'HĐ 4: Vận dụng'
};

const LEVEL_LABELS = {
  error: 'Cần sửa',
  warning: 'Lưu ý',
  info: 'Gợi ý'
};

const STAGES = [
  { id: 'info', label: 'Thông tin' },
  { id: 'objectives', label: 'Mục tiêu' },
  { id: 'materials', label: 'Học liệu' },
  { id: 'activities', label: 'Tiến trình' },
  { id: 'publish', label: 'Hoàn tất' }
];

const ACTIVITY_TABS = [
  { id: 'activity_1', short: 'Mở đầu' },
  { id: 'activity_2', short: 'Kiến thức mới' },
  { id: 'activity_3', short: 'Luyện tập' },
  { id: 'activity_4', short: 'Vận dụng' }
];

const ICONS = {
  menu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>`,
  improve: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  list: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="9" x2="17" y2="9"/><line x1="7" y1="13" x2="17" y2="13"/><line x1="7" y1="17" x2="13" y2="17"/></svg>`,
  guide: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  chart: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  users: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  logout: `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  chevron: `<svg class="chevron-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`,
  disclosure: `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V10"/><path d="M18 20V4"/><path d="M6 20v-4"/></svg>`,
  history: `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
  google: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.5v2.9h3.9c2.2-2.1 3.5-5.1 3.5-8.6z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-2.9c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3C3.2 21.3 7.3 24 12 24z"/><path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.2-1.7.4-2.4v-3H1.2C.4 8.2 0 10.1 0 12s.4 3.8 1.2 5.4l4-3z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.6l4 3c1-2.9 3.6-4.8 6.8-4.8z"/></svg>`,
  close: `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>`
};

const state = {
  user: null,
  authConfig: { googleClientId: '', googleEnabled: false },
  catalog: null,
  lessons: [],
  currentLesson: null,
  currentRag: null,
  interactions: [],
  versions: [],
  selectedInteractionId: null,
  reviewReport: null,
  dirty: false,
  studentNav: 'editor',
  activeStage: 'info',
  activeActivity: 'activity_1',
  rightTab: 'ai',
  ragOpen: false,
  sidebarOpen: false,
  searchQuery: '',
  showInternalLogin: false,
  showGuideModal: false,
  improveTab: 'saved',
  importBusy: false,
  analyticsSummary: null,
  animScope: 'none',
  aiBusy: false,
  reviewBusy: false,
  saving: false,
  isMobileReadOnly: mobileMq.matches,
  checklistChecked: {},
  draftDecision: {},
  lecturerNav: 'grade',
  lecturerRightTab: 'grade',
  lecturerVersionId: 'current',
  adminTab: 'users',
  adminUsers: [],
  adminConfig: null,
  adminLogs: []
};

let googleInitClientId = null;
let pendingActiveSeconds = 0;

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function nonSpaceLen(str) {
  return String(str || '').replace(/\s+/g, '').length;
}

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? esc(iso) : d.toLocaleString('vi-VN');
}

function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem} giây`;
  return rem === 0 ? `${m} phút` : `${m}p ${rem}g`;
}

function sectionName(key) {
  return SECTION_LABELS[key] || key;
}

function getDisplayName(user) {
  if (!user) return '';
  return user.name || ROLE_LABELS[user.role] || 'Người dùng';
}

function getInitials(name) {
  const parts = String(name || 'SP').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (parts[0] || 'SP').slice(0, 2).toUpperCase();
}

function renderAvatar(user) {
  const name = getDisplayName(user);
  if (user?.avatar) {
    return `<img class="avatar-img" src="${esc(user.avatar)}" alt="${esc(name)}" referrerpolicy="no-referrer" />`;
  }
  return `<span class="avatar-fallback" aria-hidden="true">${esc(getInitials(name))}</span>`;
}

function serializeSectionLocal(sectionKey, content) {
  if (!content) return '';
  if (sectionKey === 'objectives') {
    const o = content.objectives || {};
    return [
      `1. Về kiến thức: ${o.knowledge || ''}`,
      `2. Về năng lực: ${o.competence || ''}`,
      `3. Về phẩm chất: ${o.quality || ''}`
    ].join('\n');
  }
  if (sectionKey === 'materials') {
    const m = content.materials || {};
    return [
      `1. Học liệu giáo viên: ${m.teacher || ''}`,
      `2. Chuẩn bị học sinh: ${m.student || ''}`
    ].join('\n');
  }
  const a = content.activities?.[sectionKey] || {};
  const s = a.steps || {};
  return [
    `a) Mục tiêu: ${a.objective || ''}`,
    `b) Nội dung: ${a.content || ''}`,
    `c) Sản phẩm: ${a.product || ''}`,
    `d) Tổ chức thực hiện:`,
    `- Bước 1: ${s.step1_transfer || ''}`,
    `- Bước 2: ${s.step2_execute || ''}`,
    `- Bước 3: ${s.step3_report || ''}`,
    `- Bước 4: ${s.step4_conclude || ''}`
  ].join('\n');
}

function showToast(message, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  $toasts.appendChild(el);
  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 200);
  }, 3600);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json() : null;
  if (!res.ok) throw new Error(data?.error || `Lỗi máy chủ (HTTP ${res.status})`);
  return data;
}

function checkSectionDraft(sectionKey, content) {
  if (!content) return { ok: false, count: 0, min: 30, hint: 'Chưa có dữ liệu nháp.' };
  if (sectionKey === 'objectives') {
    const o = content.objectives || {};
    const count = nonSpaceLen(o.knowledge) + nonSpaceLen(o.competence) + nonSpaceLen(o.quality);
    return { ok: count >= 30, count, min: 30, hint: `Đã viết ${count}/30 ký tự.` };
  }
  if (sectionKey === 'materials') {
    const m = content.materials || {};
    const count = nonSpaceLen(m.teacher) + nonSpaceLen(m.student);
    return { ok: count >= 20, count, min: 20, hint: `Đã viết ${count}/20 ký tự.` };
  }
  const a = content.activities?.[sectionKey] || {};
  const s = a.steps || {};
  const stepsLen =
    nonSpaceLen(s.step1_transfer) +
    nonSpaceLen(s.step2_execute) +
    nonSpaceLen(s.step3_report) +
    nonSpaceLen(s.step4_conclude);
  const total = nonSpaceLen(a.objective) + nonSpaceLen(a.content) + nonSpaceLen(a.product) + stepsLen;
  const has4Parts =
    nonSpaceLen(a.objective) > 0 &&
    nonSpaceLen(a.content) > 0 &&
    nonSpaceLen(a.product) > 0 &&
    stepsLen >= 10;
  return {
    ok: has4Parts && total >= 40,
    count: total,
    min: 40,
    hint: has4Parts ? `Đã viết ${total}/40 ký tự.` : `Điền đủ 4 mục a, b, c, d (${total}/40 ký tự).`
  };
}

function computeAutonomyStats(interactions) {
  const total = interactions.length;
  const counts = { keep: 0, edit: 0, discard: 0, pending: 0 };
  for (const item of interactions) {
    if (item.decision && Object.hasOwn(counts, item.decision)) counts[item.decision] += 1;
    else counts.pending += 1;
  }
  const pct = (n) => (total > 0 ? Math.round((n / total) * 100) : 0);
  return { total, counts, pct };
}

function roAttr() {
  return state.isMobileReadOnly ? 'disabled' : '';
}

function enterCls(scope) {
  return state.animScope === scope ? 'anim-enter' : '';
}

function getFilteredLessons() {
  const q = state.searchQuery.trim().toLowerCase();
  if (!q) return state.lessons;
  return state.lessons.filter((l) => {
    const title = String(l.title || '').toLowerCase();
    const subj = String(l.subject || '').toLowerCase();
    const code = String(l.student_anon_code || '').toLowerCase();
    return title.includes(q) || subj.includes(q) || (state.user?.role === 'lecturer' && code.includes(q));
  });
}

function renderPillGroup(groupId, items, activeId, dataAttr, extraClass = '') {
  return `
    <div class="pill-group ${extraClass}" data-slider-group="${groupId}" role="tablist">
      <div class="pill-slider" aria-hidden="true"></div>
      ${items.map((item) => `
        <button type="button" class="pill-btn ${activeId === item.id ? 'active' : ''}" ${dataAttr}="${esc(item.id)}" role="tab" aria-selected="${activeId === item.id}">${esc(item.label)}</button>
      `).join('')}
    </div>
  `;
}

function animatePillSliders({ instant = false } = {}) {
  const reduced = reducedMotionMq.matches;
  document.querySelectorAll('.pill-group[data-slider-group]').forEach((group) => {
    const id = group.dataset.sliderGroup;
    const slider = group.querySelector('.pill-slider');
    const active = group.querySelector('.pill-btn.active');
    if (!slider) return;
    if (!active) {
      slider.classList.remove('is-ready');
      slider.style.opacity = '0';
      sliderMemory.delete(id);
      return;
    }
    const toLeft = active.offsetLeft;
    const toWidth = Math.max(active.offsetWidth, 1);
    const prev = sliderMemory.get(id);
    slider.style.width = `${toWidth}px`;
    if (instant || reduced || !prev || (prev.left === toLeft && prev.width === toWidth)) {
      slider.classList.remove('is-ready');
      slider.style.transition = 'none';
      slider.style.transform = `translate3d(${toLeft}px, 0, 0) scaleX(1)`;
      slider.style.opacity = '1';
      sliderMemory.set(id, { left: toLeft, width: toWidth });
      return;
    }
    const scaleX = prev.width / toWidth;
    slider.classList.remove('is-ready');
    slider.style.transition = 'none';
    slider.style.transform = `translate3d(${prev.left}px, 0, 0) scaleX(${scaleX})`;
    slider.style.opacity = '1';
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!slider.isConnected) return;
        slider.style.transition = '';
        slider.classList.add('is-ready');
        slider.style.transform = `translate3d(${toLeft}px, 0, 0) scaleX(1)`;
      });
    });
    sliderMemory.set(id, { left: toLeft, width: toWidth });
  });
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    showToast('Đã chép nội dung.', 'ok');
  } catch {
    showToast('Không thể sao chép tự động.', 'error');
  }
}

// --- ACTIVE DRAFTING TIMER (Research metric) ---
async function flushActiveTime() {
  if (pendingActiveSeconds <= 0 || !state.currentLesson || state.user?.role !== 'student' || state.isMobileReadOnly) {
    return;
  }
  const delta = pendingActiveSeconds;
  pendingActiveSeconds = 0;
  try {
    const res = await api(`/api/lessons/${state.currentLesson.id}/heartbeat`, {
      method: 'POST',
      body: JSON.stringify({ seconds: delta })
    });
    if (state.currentLesson && Number.isFinite(res.active_seconds)) {
      state.currentLesson.active_seconds = res.active_seconds;
      updateActiveTimeBadge();
    }
  } catch {
    pendingActiveSeconds += delta;
  }
}

function updateActiveTimeBadge() {
  const el = document.getElementById('active-time-display');
  if (el && state.currentLesson) {
    const total = (Number(state.currentLesson.active_seconds) || 0) + pendingActiveSeconds;
    el.textContent = formatDuration(total);
  }
}

setInterval(() => {
  const shouldTick =
    state.user?.role === 'student' &&
    state.studentNav === 'editor' &&
    state.currentLesson &&
    !state.isMobileReadOnly &&
    !state.showGuideModal &&
    document.visibilityState === 'visible';
  if (!shouldTick) return;
  pendingActiveSeconds += 1;
  if (pendingActiveSeconds % 5 === 0) updateActiveTimeBadge();
  if (pendingActiveSeconds >= 30) flushActiveTime();
}, 1000);

// --- SIDEBAR (Mobile Drawer) ---
function setSidebarOpen(open) {
  state.sidebarOpen = open;
  document.getElementById('portal-sidebar')?.classList.toggle('is-open', open);
  document.getElementById('sidebar-backdrop')?.classList.toggle('is-open', open);
}

// --- DATA LOADERS ---
async function bootstrap() {
  const [cfgResult, meResult] = await Promise.allSettled([
    api('/api/auth/config'),
    api('/api/auth/me')
  ]);
  if (cfgResult.status === 'fulfilled' && cfgResult.value) state.authConfig = cfgResult.value;
  if (!state.authConfig.googleEnabled) state.showInternalLogin = false;
  if (meResult.status === 'fulfilled' && meResult.value?.user) {
    state.user = meResult.value.user;
    await loadPostLoginData();
  } else {
    state.user = null;
  }
  state.animScope = 'page';
  render();
}

async function loadPostLoginData() {
  state.catalog = await api('/api/rag/catalog');
  if (state.user.role === 'admin') {
    await loadAdminData();
    await loadAnalyticsSummary();
    return;
  }
  const list = await api('/api/lessons');
  state.lessons = list.lessons || [];
  if (state.user.role === 'lecturer') {
    state.lecturerNav = state.lessons.length > 0 ? 'grade' : 'list';
    await loadAnalyticsSummary();
  }
  if (state.lessons.length > 0) {
    const keepId = state.lessons.some((l) => l.id === state.currentLesson?.id)
      ? state.currentLesson.id
      : state.lessons[0].id;
    await selectLesson(keepId, { skipRender: true });
  } else {
    state.currentLesson = null;
    state.currentRag = null;
    state.interactions = [];
    state.versions = [];
  }
}

async function loadAnalyticsSummary() {
  if (!state.user || state.user.role === 'student') return;
  try {
    state.analyticsSummary = await api('/api/analytics/summary');
  } catch {
    state.analyticsSummary = null;
  }
}

async function selectLesson(lessonId, { skipRender = false } = {}) {
  await flushActiveTime();
  const [detail, interRes, verRes] = await Promise.all([
    api(`/api/lessons/${lessonId}`),
    api(`/api/lessons/${lessonId}/interactions`),
    api(`/api/lessons/${lessonId}/versions`)
  ]);
  state.currentLesson = detail.lesson;
  state.currentRag = detail.rag;
  state.interactions = interRes.interactions || [];
  state.versions = verRes.versions || [];
  state.selectedInteractionId = state.interactions[0]?.id || null;
  state.reviewReport = null;
  state.dirty = false;
  state.lecturerVersionId = 'current';
  pendingActiveSeconds = 0;
  if (!skipRender) {
    state.animScope = 'page';
    render();
  }
}

async function loadAdminData() {
  const [uRes, cRes, lRes] = await Promise.all([
    api('/api/admin/users'),
    api('/api/admin/config'),
    api('/api/admin/logs')
  ]);
  state.adminUsers = uRes.users || [];
  state.adminConfig = cRes;
  state.adminLogs = lRes.logs || [];
}

// --- AUTH ACTIONS ---
async function completeLogin(user) {
  state.user = user;
  state.studentNav = 'editor';
  state.activeStage = 'info';
  state.rightTab = 'ai';
  state.ragOpen = false;
  state.sidebarOpen = false;
  state.searchQuery = '';
  state.showGuideModal = true; // Show guide modal on every login
  sliderMemory.clear();
  pendingActiveSeconds = 0;
  await loadPostLoginData();
  state.animScope = 'page';
  render();
  showToast('Đăng nhập thành công.', 'ok');
}

async function performLogin(username, password) {
  const res = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  });
  await completeLogin(res.user);
}

async function handleGoogleCredential(response) {
  if (!response?.credential) {
    showToast('Không nhận được thông tin xác thực từ Google.', 'error');
    return;
  }
  try {
    const res = await api('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: response.credential })
    });
    await completeLogin(res.user);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function mountGoogleSignIn(attempt = 0) {
  if (!state.authConfig.googleEnabled || state.user) return;
  const slot = document.getElementById('google-signin-slot');
  if (!slot) return;
  const g = window.google?.accounts?.id;
  if (!g) {
    if (attempt < 25) setTimeout(() => mountGoogleSignIn(attempt + 1), 150);
    return;
  }
  if (googleInitClientId !== state.authConfig.googleClientId) {
    g.initialize({
      client_id: state.authConfig.googleClientId,
      callback: handleGoogleCredential,
      auto_select: false
    });
    googleInitClientId = state.authConfig.googleClientId;
  }
  slot.innerHTML = '';
  g.renderButton(slot, {
    theme: 'outline',
    size: 'large',
    text: 'continue_with',
    shape: 'rectangular',
    width: Math.min(340, Math.max(240, slot.clientWidth || 320)),
    locale: 'vi'
  });
}

async function performLogout() {
  await flushActiveTime();
  await api('/api/auth/logout', { method: 'POST' });
  state.user = null;
  state.lessons = [];
  state.currentLesson = null;
  state.interactions = [];
  state.versions = [];
  state.reviewReport = null;
  state.analyticsSummary = null;
  state.dirty = false;
  state.sidebarOpen = false;
  state.showGuideModal = false;
  state.searchQuery = '';
  pendingActiveSeconds = 0;
  sliderMemory.clear();
  state.animScope = 'page';
  render();
}

// --- LESSON ACTIONS ---
async function saveLesson({ saveVersion = true, statusOverride = null, silent = false } = {}) {
  if (!state.currentLesson || state.isMobileReadOnly) return;
  state.saving = true;
  const delta = pendingActiveSeconds;
  pendingActiveSeconds = 0;
  try {
    const l = state.currentLesson;
    const nextStatus = statusOverride || l.status;
    const res = await api(`/api/lessons/${l.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        title: l.title,
        periods: Number(l.periods) || 2,
        student_profile: l.student_profile,
        content: l.content,
        status: nextStatus,
        save_version: saveVersion,
        active_seconds_delta: delta
      })
    });
    l.status = nextStatus;
    if (Number.isFinite(res.active_seconds)) l.active_seconds = res.active_seconds;
    if (res.submitted_at) l.submitted_at = res.submitted_at;
    state.dirty = false;
    if (saveVersion) {
      const [list, verRes] = await Promise.all([
        api('/api/lessons'),
        api(`/api/lessons/${l.id}/versions`)
      ]);
      state.lessons = list.lessons || [];
      state.versions = verRes.versions || [];
    }
    if (!silent) {
      updateStatusBadge();
      updateActiveTimeBadge();
      if (state.activeStage === 'publish' || state.rightTab === 'versions' || statusOverride) {
        state.animScope = 'none';
        render();
      }
      showToast(statusOverride === 'submitted' ? 'Đã nộp bài cho giảng viên.' : 'Đã lưu.', 'ok');
    }
  } catch (err) {
    pendingActiveSeconds += delta;
    throw err;
  } finally {
    state.saving = false;
  }
}

async function createNewLesson(mode = 'new', { title = '', periods = 2 } = {}) {
  if (state.isMobileReadOnly) {
    return showToast('Chế độ chỉ đọc trên điện thoại không tạo được bài mới.', 'error');
  }
  await flushActiveTime();
  const payload = { rag_lesson_id: 'nv10-than-tru-troi', lesson_mode: mode };
  if (title) payload.title = title;
  if (periods) payload.periods = Number(periods) || 2;
  const res = await api('/api/lessons', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  const list = await api('/api/lessons');
  state.lessons = list.lessons || [];
  state.studentNav = 'editor';
  state.activeStage = 'info';
  await selectLesson(res.lesson.id);
  showToast(mode === 'improve' ? 'Đã tạo bản cải tiến.' : 'Đã tạo bài dạy mới.', 'ok');
}

async function importOldLesson(payload) {
  if (state.isMobileReadOnly || state.importBusy) return;
  state.importBusy = true;
  state.animScope = 'none';
  render();
  try {
    const res = await api('/api/lessons/import', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const list = await api('/api/lessons');
    state.lessons = list.lessons || [];
    state.studentNav = 'editor';
    state.activeStage = 'objectives';
    await selectLesson(res.lesson.id);
    showToast(`Đã nhập bài cũ (${res.extracted_chars} ký tự) để cải tiến.`, 'ok');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    state.importBusy = false;
    render();
  }
}

async function requestAiForSection(sectionKey) {
  if (!state.currentLesson || state.isMobileReadOnly || state.aiBusy) return;
  const check = checkSectionDraft(sectionKey, state.currentLesson.content);
  if (!check.ok) return showToast(check.hint, 'error');
  if (state.dirty) await saveLesson({ saveVersion: false, silent: true });

  const c = state.currentLesson.content;
  const draft =
    sectionKey === 'objectives'
      ? c.objectives
      : sectionKey === 'materials'
        ? c.materials
        : c.activities[sectionKey];

  state.aiBusy = true;
  state.animScope = 'none';
  render();
  try {
    const res = await api('/api/ai/suggest', {
      method: 'POST',
      body: JSON.stringify({
        lesson_id: state.currentLesson.id,
        section_key: sectionKey,
        draft
      })
    });
    const interRes = await api(`/api/lessons/${state.currentLesson.id}/interactions`);
    state.interactions = interRes.interactions || [];
    state.selectedInteractionId = res.interaction_id;
    state.rightTab = 'ai';
    state.animScope = 'right';
    showToast('Đã nhận gợi ý từ AI (đã gắn nhãn).', 'ok');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    state.aiBusy = false;
    render();
  }
}

async function submitDecision(interactionId) {
  if (state.isMobileReadOnly) return;
  const draft = state.draftDecision[interactionId] || {};
  const inter = state.interactions.find((x) => x.id === interactionId);
  if (!inter) return;
  const decision = draft.decision || inter.decision;
  const rationale = (document.getElementById(`rat-${interactionId}`)?.value ?? draft.rationale ?? inter.rationale ?? '').trim();
  const selectedOptIdx = draft.optionIndex !== undefined ? draft.optionIndex : (inter.selected_option_index ?? 0);
  const studentRevised = (document.getElementById(`rev-${interactionId}`)?.value ?? draft.revised ?? inter.student_revised_text ?? serializeSectionLocal(inter.section_key, state.currentLesson?.content)).trim();
  const opts = inter.response?.options || [];
  const aiSuggested = opts[selectedOptIdx]?.content || inter.ai_suggested_text || opts.map((o, i) => `PA${i + 1}: ${o.content || ''}`).join('\n');

  if (!decision) return showToast('Vui lòng chọn Giữ, Sửa hoặc Bỏ.', 'error');
  if (rationale.length < 10) return showToast('Vui lòng ghi lý do (tối thiểu 10 ký tự).', 'error');

  if (state.dirty) await saveLesson({ saveVersion: false, silent: true });

  await api(`/api/ai/interactions/${interactionId}/decision`, {
    method: 'POST',
    body: JSON.stringify({
      decision,
      rationale,
      selected_option_index: selectedOptIdx,
      ai_suggested_text: aiSuggested,
      student_revised_text: studentRevised
    })
  });
  const interRes = await api(`/api/lessons/${state.currentLesson.id}/interactions`);
  state.interactions = interRes.interactions || [];
  state.selectedInteractionId = interactionId;
  state.animScope = 'right';
  render();
  showToast('Đã lưu quyết định & đối chiếu AI/SV.', 'ok');
}

async function runReview() {
  if (!state.currentLesson || state.reviewBusy) return;
  if (state.user.role === 'student' && state.dirty && !state.isMobileReadOnly) {
    await saveLesson({ saveVersion: false, silent: true });
  }
  state.reviewBusy = true;
  state.animScope = 'none';
  render();
  try {
    const report = await api('/api/ai/review', {
      method: 'POST',
      body: JSON.stringify({ lesson_id: state.currentLesson.id })
    });
    state.reviewReport = report;
    if (Number.isFinite(report.review_count)) {
      state.currentLesson.review_count = report.review_count;
    }
    if (state.user.role === 'lecturer') {
      state.lecturerNav = 'grade';
      state.lecturerRightTab = 'review';
    } else {
      state.studentNav = 'editor';
      state.rightTab = 'review';
    }
    state.animScope = 'right';
    showToast('Đã hoàn tất rà soát tự kiểm tra.', 'ok');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    state.reviewBusy = false;
    render();
  }
}

async function exportDocx(lessonId) {
  if (state.user.role === 'student' && state.dirty && !state.isMobileReadOnly) {
    await saveLesson({ saveVersion: false, silent: true });
  }
  window.location.href = `/api/lessons/${lessonId}/export-docx`;
}

async function restoreVersion(versionId) {
  if (!state.currentLesson || state.isMobileReadOnly) return;
  const res = await api(`/api/lessons/${state.currentLesson.id}/restore/${versionId}`, {
    method: 'POST'
  });
  state.currentLesson.content = res.content;
  state.dirty = false;
  const verRes = await api(`/api/lessons/${state.currentLesson.id}/versions`);
  state.versions = verRes.versions || [];
  state.animScope = 'stage';
  render();
  showToast(`Đã khôi phục bản v${res.version_no}.`, 'ok');
}

// --- SPLIT LOGIN PAGE (HCMUE Style — Clean & Minimal) ---
function renderLogin() {
  const { googleEnabled } = state.authConfig;
  $app.innerHTML = `
    <main id="main-content" class="login-split ${enterCls('page')}">
      <section class="login-hero" aria-label="Giới thiệu">
        <div></div>
        <div class="login-hero-body">
          <p class="login-hero-kicker">Trường Đại học Sư phạm TP. Hồ Chí Minh</p>
          <h1 class="login-hero-title">Sư Phạm AI</h1>
          <p class="login-hero-desc">Hỗ trợ sinh viên sư phạm xây dựng và cải tiến kế hoạch bài dạy.</p>
        </div>
        <div></div>
      </section>

      <section class="login-pane">
        <div class="login-brand-head">
          <img class="login-logo" src="/assets/logo-hcmue.webp" alt="Logo HCMUE" />
          <h2 class="login-univ-name">Trường Đại học Sư phạm<br />Thành phố Hồ Chí Minh</h2>
        </div>

        <div class="login-card" aria-labelledby="login-heading">
          <h2 id="login-heading" class="login-card-title" style="margin-bottom:18px">Đăng nhập</h2>

          <div class="google-auth-wrap" style="margin-bottom:12px">
            ${googleEnabled
              ? `<div id="google-signin-slot" class="google-signin-slot" aria-label="Tiếp tục với Google"></div>`
              : `<button id="btn-google-placeholder" type="button" class="btn-google">${ICONS.google}<span>Tiếp tục với Google</span></button>`}
          </div>

          <div class="login-divider">hoặc</div>

          <button id="btn-student-quick" type="button" class="btn btn-primary" style="width:100%;margin-bottom:10px">Vào ngay (Sinh viên)</button>

          <div class="internal-toggle-wrap" style="border-top:none;padding-top:4px">
            <button id="btn-toggle-internal" type="button" class="internal-link" aria-expanded="${state.showInternalLogin ? 'true' : 'false'}" aria-controls="internal-login-panel">
              Nhập tài khoản khác
            </button>
          </div>

          <div id="internal-login-panel" class="internal-panel" ${state.showInternalLogin ? '' : 'hidden'}>
            <form id="login-form">
              <div class="field">
                <label for="login-username">Tài khoản</label>
                <input id="login-username" name="username" type="text" autocomplete="username" required placeholder="Tên đăng nhập" />
              </div>
              <div class="field">
                <label for="login-password">Mật khẩu</label>
                <input id="login-password" name="password" type="password" autocomplete="current-password" required placeholder="Mật khẩu" />
              </div>
              <button id="login-submit" class="btn btn-primary" type="submit" style="width:100%">Đăng nhập</button>
            </form>
          </div>
        </div>
      </section>
    </main>
  `;

  if (googleEnabled) mountGoogleSignIn();

  document.getElementById('btn-google-placeholder')?.addEventListener('click', () => {
    showToast('Đăng nhập Google chưa bật trên máy chủ. Hãy bấm "Vào ngay (Sinh viên)".', 'error');
  });

  document.getElementById('btn-student-quick')?.addEventListener('click', async () => {
    try {
      await performLogin('sv01', '123456');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-toggle-internal')?.addEventListener('click', (e) => {
    state.showInternalLogin = !state.showInternalLogin;
    e.currentTarget.setAttribute('aria-expanded', state.showInternalLogin ? 'true' : 'false');
    const panel = document.getElementById('internal-login-panel');
    if (panel) panel.hidden = !state.showInternalLogin;
  });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await performLogin(
        document.getElementById('login-username').value.trim(),
        document.getElementById('login-password').value
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// --- PORTAL SHELL (Logo flush top-left inside sidebar) ---
function renderGuideModal() {
  if (!state.showGuideModal) return '';
  return `
    <div id="guide-modal-backdrop" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="guide-modal-title">
      <div class="guide-modal" style="max-width:520px">
        <div class="modal-head">
          <h2 id="guide-modal-title">Hướng dẫn nhanh</h2>
          <button id="btn-close-guide-x" type="button" class="icon-btn" style="color:#fff" aria-label="Đóng">${ICONS.close}</button>
        </div>
        <div class="modal-body">
          <div class="guide-grid" style="grid-template-columns:1fr;gap:10px">
            <div class="guide-card" style="padding:12px 14px"><strong>1.</strong> Chọn <strong>Tạo bài dạy mới</strong> hoặc <strong>Cải tiến bài dạy cũ</strong>.</div>
            <div class="guide-card" style="padding:12px 14px"><strong>2.</strong> Viết bản nháp trước, sau đó bấm <strong>Nhờ AI gợi ý</strong>.</div>
            <div class="guide-card" style="padding:12px 14px"><strong>3.</strong> Chọn <strong>Giữ / Sửa / Bỏ</strong> và ghi ngắn lý do.</div>
            <div class="guide-card" style="padding:12px 14px"><strong>4.</strong> Bấm <strong>Rà soát</strong> để kiểm tra rồi <strong>Xuất Word</strong>.</div>
          </div>
        </div>
        <div class="modal-foot">
          <button id="btn-accept-guide" type="button" class="btn btn-primary">Bắt đầu</button>
        </div>
      </div>
    </div>
  `;
}

function getSidebarGroups() {
  if (state.user.role === 'admin') {
    return [
      {
        title: 'Quản trị',
        items: [
          { id: 'users', label: 'Tài khoản', icon: ICONS.users },
          { id: 'config', label: 'Cấu hình', icon: ICONS.settings },
          { id: 'logs', label: 'Nhật ký', icon: ICONS.list },
          { id: 'analytics', label: 'Thống kê SPSS', icon: ICONS.chart }
        ]
      },
      {
        title: 'Hỗ trợ',
        items: [
          { id: 'guide', label: 'Hướng dẫn', icon: ICONS.guide },
          { id: 'notice', label: 'Lưu ý', icon: ICONS.shield }
        ]
      }
    ];
  }
  if (state.user.role === 'lecturer') {
    return [
      {
        title: 'Đánh giá',
        items: [
          { id: 'grade', label: 'Chấm bài', icon: ICONS.edit },
          { id: 'list', label: 'Danh sách lớp', icon: ICONS.list },
          { id: 'analytics', label: 'Thống kê SPSS', icon: ICONS.chart }
        ]
      },
      {
        title: 'Hỗ trợ',
        items: [
          { id: 'guide', label: 'Hướng dẫn', icon: ICONS.guide },
          { id: 'notice', label: 'Lưu ý', icon: ICONS.shield }
        ]
      }
    ];
  }
  return [
    {
      title: 'Kế hoạch bài dạy',
      items: [
        { id: 'editor', label: 'Soạn bài', icon: ICONS.edit },
        { id: 'new_lesson', label: 'Tạo bài dạy mới', icon: ICONS.plus },
        { id: 'improve', label: 'Cải tiến bài dạy cũ', icon: ICONS.improve },
        { id: 'lessons', label: 'Bài của tôi', icon: ICONS.list }
      ]
    },
    {
      title: 'Hỗ trợ',
      items: [
        { id: 'guide', label: 'Hướng dẫn', icon: ICONS.guide },
        { id: 'notice', label: 'Lưu ý', icon: ICONS.shield }
      ]
    }
  ];
}

function renderShell(activeNav, bodyHtml, extraTopbarHtml = '') {
  const u = state.user;
  const displayName = getDisplayName(u);
  const roleLabel = ROLE_LABELS[u.role] || '';
  const groups = getSidebarGroups();
  const openCls = state.sidebarOpen ? 'is-open' : '';

  return `
    <div class="portal-shell">
      <div id="sidebar-backdrop" class="sidebar-backdrop ${openCls}" aria-hidden="true"></div>
      <aside id="portal-sidebar" class="portal-sidebar ${openCls}" aria-label="Menu chức năng">
        <div id="sidebar-logo-home" class="sidebar-logo-box" role="button" tabindex="0" aria-label="Về trang chính">
          <img class="sidebar-logo-img" src="/assets/logo-hcmue.webp" alt="Logo HCMUE" />
          <div class="sidebar-logo-text">
            <span class="sidebar-logo-brand">Sư Phạm AI</span>
          </div>
        </div>

        <div class="sidebar-profile">
          ${renderAvatar(u)}
          <div class="sidebar-profile-meta">
            <div class="sidebar-profile-name">${esc(displayName)}</div>
            <div class="sidebar-profile-role">${esc(roleLabel)}</div>
          </div>
        </div>

        <nav class="sidebar-nav">
          ${groups.map((g) => `
            <div>
              <div class="sidebar-group-title">${esc(g.title)}</div>
              ${g.items.map((it) => `
                <button type="button" class="sidebar-item ${activeNav === it.id ? 'active' : ''}" data-sidebar-nav="${esc(it.id)}">
                  ${it.icon}
                  <span>${esc(it.label)}</span>
                </button>
              `).join('')}
            </div>
          `).join('')}
        </nav>

        <div class="sidebar-footer">
          <button id="btn-logout" type="button" class="btn btn-sm" style="width:100%">
            ${ICONS.logout}
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      <div class="portal-main">
        <header class="portal-topbar">
          <div class="topbar-left">
            <button id="btn-mobile-menu" type="button" class="mobile-menu-btn" aria-label="Mở menu">${ICONS.menu}</button>
            <div class="topbar-univ">Trường Đại học Sư phạm TP. Hồ Chí Minh</div>
          </div>
          <div class="topbar-right">
            ${extraTopbarHtml}
            <button id="btn-open-guide-modal" type="button" class="topbar-btn">Hướng dẫn</button>
          </div>
        </header>

        <div id="mobile-ro-banner" class="mobile-ro-strip" role="status">
          Chế độ chỉ đọc trên điện thoại. Dùng máy tính để chỉnh sửa.
        </div>

        <main id="main-content" class="page-wrap">
          ${bodyHtml}
        </main>
      </div>
    </div>
    ${renderGuideModal()}
  `;
}

// --- SHARED GUIDE & NOTICE PAGES ---
function renderGuidePage() {
  return `
    <div class="page-heading"><span class="heading-icon">?</span><span>Hướng dẫn</span></div>
    <section class="section-card ${enterCls('page')}">
      <div class="section-banner">4 bước soạn bài</div>
      <div class="section-card-body">
        <div class="guide-grid">
          <article class="guide-card">
            <div class="guide-step-num">1</div>
            <h3>Tạo mới hoặc Cải tiến</h3>
            <p>Mở <strong>Tạo bài dạy mới</strong> hoặc đưa bài cũ vào bằng cách dán chữ / tải file <code>.docx</code>.</p>
          </article>
          <article class="guide-card">
            <div class="guide-step-num">2</div>
            <h3>Viết nháp trước</h3>
            <p>Điền ý tưởng ban đầu cho từng mục để mở nút <strong>Nhờ AI gợi ý</strong>.</p>
          </article>
          <article class="guide-card">
            <div class="guide-step-num">3</div>
            <h3>Giữ / Sửa / Bỏ</h3>
            <p>Chọn phương án phù hợp, sửa lại theo ý bạn và ghi ngắn lý do.</p>
          </article>
          <article class="guide-card">
            <div class="guide-step-num">4</div>
            <h3>Rà soát &amp; Xuất Word</h3>
            <p>Kiểm tra điểm thiếu trước khi tải file <code>.docx</code> về máy.</p>
          </article>
        </div>
      </div>
    </section>
  `;
}

function renderNoticePage() {
  return `
    <div class="page-heading"><span class="heading-icon">!</span><span>Lưu ý</span></div>
    <section class="section-card ${enterCls('page')}">
      <div class="section-banner">Lưu ý khi sử dụng</div>
      <div class="section-card-body">
        <div class="guide-grid">
          <div class="guide-card">
            <h3>1. Gợi ý AI chỉ để tham khảo</h3>
            <p>Luôn tự kiểm tra lại với SGK trước khi đưa vào bài dạy.</p>
          </div>
          <div class="guide-card">
            <h3>2. Không nhập thông tin cá nhân</h3>
            <p>Tránh ghi họ tên thật, MSSV hoặc số điện thoại trong bài soạn.</p>
          </div>
          <div class="guide-card">
            <h3>3. Kiểm tra nguồn học liệu</h3>
            <p>Xác nhận nguồn ảnh, video và trích dẫn trước khi hoàn tất.</p>
          </div>
          <div class="guide-card">
            <h3>4. Lưu nhật ký ẩn danh</h3>
            <p>Hệ thống tự lưu thao tác và thời gian soạn theo mã ẩn danh.</p>
          </div>
        </div>
      </div>
    </section>
  `;
}

// --- CREATE NEW LESSON VIEW ---
function renderNewLessonView() {
  const ro = roAttr();
  return `
    <div class="page-heading"><span class="heading-icon">+</span><span>Tạo bài dạy mới</span></div>
    <section class="section-card ${enterCls('page')}" style="max-width:680px">
      <div class="section-banner">Thông tin bài dạy</div>
      <div class="section-card-body">
        <form id="create-new-form">
          <div class="field">
            <label for="new-title">Tên bài dạy</label>
            <input id="new-title" type="text" value="Đọc hiểu văn bản truyện thần thoại: Thần Trụ Trời" required ${ro} />
          </div>
          <div class="field" style="max-width:180px">
            <label for="new-periods">Số tiết</label>
            <input id="new-periods" type="number" min="1" max="10" value="2" required ${ro} />
          </div>
          <button type="submit" class="btn btn-primary" ${ro}>Tạo &amp; bắt đầu soạn</button>
        </form>
      </div>
    </section>
  `;
}

// --- IMPROVE OLD LESSON VIEW (3 modes: saved, paste, docx upload) ---
function renderImproveView() {
  const ro = roAttr();
  const saved = state.lessons || [];
  let tabBody = '';

  if (state.improveTab === 'saved') {
    tabBody = !saved.length
      ? '<p class="field-hint">Chưa có bài đã lưu. Chuyển sang <strong>Dán nội dung</strong> hoặc <strong>Tải file .docx</strong>.</p>'
      : `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tên bài dạy</th><th>Loại</th><th>Cập nhật</th><th></th></tr></thead>
            <tbody>
              ${saved.map((item) => {
                const m = MODE_LABELS[item.lesson_mode] || MODE_LABELS.new;
                return `
                  <tr>
                    <td><strong>${esc(item.title)}</strong></td>
                    <td><span class="badge ${m.cls}">${esc(m.text)}</span></td>
                    <td>${formatTime(item.updated_at)}</td>
                    <td style="text-align:right">
                      <button type="button" class="btn btn-sm btn-primary" data-open-lesson="${item.id}">Mở sửa</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
  } else if (state.improveTab === 'paste') {
    tabBody = `
      <form id="import-paste-form">
        <div class="field">
          <label for="imp-title">Tên bài dạy</label>
          <input id="imp-title" type="text" placeholder="Ví dụ: Thần Trụ Trời" ${ro} />
        </div>
        <div class="field">
          <label for="imp-text">Dán nội dung bài dạy cũ</label>
          <textarea id="imp-text" style="min-height:220px" placeholder="I. MỤC TIÊU&#10;1. Kiến thức: ...&#10;II. HỌC LIỆU&#10;III. TIẾN TRÌNH..." required ${ro}></textarea>
        </div>
        <button type="submit" class="btn btn-primary" ${state.importBusy || state.isMobileReadOnly ? 'disabled' : ''}>
          ${state.importBusy ? 'Đang nhập...' : 'Nhập & cải tiến'}
        </button>
      </form>
    `;
  } else {
    tabBody = `
      <form id="import-docx-form">
        <div class="field">
          <label for="imp-docx-title">Tên bài dạy (tùy chọn)</label>
          <input id="imp-docx-title" type="text" placeholder="Bỏ trống để lấy theo tên file" ${ro} />
        </div>
        <div class="dropzone">
          <strong>Chọn file Word (<code>.docx</code>, tối đa 4MB)</strong>
          <input id="imp-docx-file" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required ${ro} />
          <p id="imp-docx-name" class="field-hint"></p>
        </div>
        <button type="submit" class="btn btn-primary" style="margin-top:14px" ${state.importBusy || state.isMobileReadOnly ? 'disabled' : ''}>
          ${state.importBusy ? 'Đang đọc file...' : 'Tải lên & cải tiến'}
        </button>
      </form>
    `;
  }

  return `
    <div class="page-heading"><span class="heading-icon">↑</span><span>Cải tiến bài dạy cũ</span></div>
    <section class="section-card ${enterCls('page')}">
      <div class="section-banner">Chọn bài cần cải tiến</div>
      <div class="section-card-body">
        ${renderPillGroup('improveTabs', [
          { id: 'saved', label: 'Bài đã lưu' },
          { id: 'paste', label: 'Dán nội dung' },
          { id: 'docx', label: 'Tải file .docx' }
        ], state.improveTab, 'data-improve-tab', 'pill-group--steps')}
        ${tabBody}
      </div>
    </section>
  `;
}

// --- STUDENT EDITOR ---
function renderRagReferenceBox() {
  const rag = state.currentRag || state.catalog?.lessons?.[0];
  if (!rag) return '';
  const yccd = rag.yccd || {};
  const bloom = state.catalog?.bloom_taxonomy || [];
  return `
    <div class="rag-toggle-wrap">
      <button id="btn-toggle-rag" type="button" class="rag-toggle-btn" aria-expanded="${state.ragOpen ? 'true' : 'false'}" aria-controls="rag-drawer">
        <span>Chuẩn chương trình</span>
        ${ICONS.chevron}
      </button>
      <div id="rag-drawer" class="rag-drawer" ${state.ragOpen ? '' : 'hidden'}>
        <strong>Yêu cầu cần đạt (${esc(rag.title)}):</strong>
        <ul>
          ${(yccd.noi_dung || []).map((x) => `<li><em>Nội dung:</em> ${esc(x)}</li>`).join('')}
          ${(yccd.hinh_thuc || []).map((x) => `<li><em>Hình thức:</em> ${esc(x)}</li>`).join('')}
          ${(yccd.lien_he || []).map((x) => `<li><em>Liên hệ:</em> ${esc(x)}</li>`).join('')}
        </ul>
        <strong>Gợi ý dạy đọc hiểu (CV 3175):</strong>
        <ul>
          ${(rag.cv3175_guidelines || []).map((x) => `<li>${esc(x)}</li>`).join('')}
        </ul>
        <strong>Động từ hành vi (Bloom sửa đổi):</strong>
        <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px">
          ${bloom.map((b) => `<span class="badge"><strong>${esc(b.level)}:</strong>&nbsp;${esc((b.verbs || []).join(', '))}</span>`).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderStudentLeftPane() {
  const l = state.currentLesson;
  const c = l.content;
  const ro = roAttr();

  let stageHtml = '';
  if (state.activeStage === 'info') {
    stageHtml = `
      <div class="sub-grid-2">
        <div class="field">
          <label for="f-subject">Môn học</label>
          <input id="f-subject" type="text" value="${esc(l.subject)}" disabled />
        </div>
        <div class="field">
          <label for="f-grade">Lớp</label>
          <input id="f-grade" type="text" value="Lớp ${esc(l.grade)}" disabled />
        </div>
      </div>
      <div class="sub-grid-2">
        <div class="field">
          <label for="f-title">Tên bài học</label>
          <input id="f-title" type="text" data-meta="title" value="${esc(l.title)}" ${ro} />
        </div>
        <div class="field">
          <label for="f-periods">Số tiết</label>
          <input id="f-periods" type="number" min="1" max="10" data-meta="periods" value="${esc(l.periods)}" ${ro} />
        </div>
      </div>
      <div class="field">
        <label for="f-profile">Đặc điểm đối tượng học sinh</label>
        <textarea id="f-profile" data-meta="student_profile" ${ro}>${esc(l.student_profile)}</textarea>
        <p class="field-hint">Không nhập họ tên thật, MSSV hoặc số điện thoại cá nhân.</p>
      </div>
    `;
  } else if (state.activeStage === 'objectives') {
    const check = checkSectionDraft('objectives', c);
    const btnDisabled = state.isMobileReadOnly || state.aiBusy || !check.ok ? 'disabled' : '';
    stageHtml = `
      <div class="field">
        <label for="obj-knowledge">1. Kiến thức</label>
        <textarea id="obj-knowledge" data-path="objectives.knowledge" ${ro}>${esc(c.objectives.knowledge)}</textarea>
      </div>
      <div class="field">
        <label for="obj-competence">2. Năng lực</label>
        <textarea id="obj-competence" data-path="objectives.competence" ${ro}>${esc(c.objectives.competence)}</textarea>
      </div>
      <div class="field">
        <label for="obj-quality">3. Phẩm chất</label>
        <textarea id="obj-quality" data-path="objectives.quality" ${ro}>${esc(c.objectives.quality)}</textarea>
      </div>
      <div class="ai-bar">
        <span id="draft-hint-objectives" class="field-hint" style="margin:0">${esc(check.hint)}</span>
        <button id="btn-ai-objectives" type="button" class="btn btn-primary" data-ai-section="objectives" ${btnDisabled}>
          ${state.aiBusy ? 'Đang gợi ý...' : 'Nhờ AI gợi ý'}
        </button>
      </div>
    `;
  } else if (state.activeStage === 'materials') {
    const check = checkSectionDraft('materials', c);
    const btnDisabled = state.isMobileReadOnly || state.aiBusy || !check.ok ? 'disabled' : '';
    const sampleMats = state.currentRag?.sample_materials || [];
    stageHtml = `
      <div class="banner banner-warn">
        <strong>Lưu ý bản quyền:</strong> ${esc(state.currentRag?.copyright_notice || 'Kiểm tra đúng nguồn ngữ liệu SGK và bản quyền hình ảnh.')}
      </div>
      <div class="field">
        <label for="mat-teacher">1. Học liệu của giáo viên</label>
        <textarea id="mat-teacher" data-path="materials.teacher" ${ro}>${esc(c.materials.teacher)}</textarea>
      </div>
      <div class="field">
        <label for="mat-student">2. Chuẩn bị của học sinh</label>
        <textarea id="mat-student" data-path="materials.student" ${ro}>${esc(c.materials.student)}</textarea>
      </div>
      <div class="checklist-item">
        <input id="mat-verified" type="checkbox" data-path-bool="materials.source_verified" ${c.materials.source_verified ? 'checked' : ''} ${ro} />
        <label for="mat-verified">Tôi đã kiểm tra nguồn ngữ liệu và bản quyền học liệu.</label>
      </div>
      ${sampleMats.length ? `<div class="soft-box" style="margin-top:10px"><strong>Gợi ý học liệu:</strong><ul style="margin:6px 0 0 18px">${sampleMats.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
      <div class="ai-bar">
        <span id="draft-hint-materials" class="field-hint" style="margin:0">${esc(check.hint)}</span>
        <button id="btn-ai-materials" type="button" class="btn btn-primary" data-ai-section="materials" ${btnDisabled}>
          ${state.aiBusy ? 'Đang gợi ý...' : 'Nhờ AI gợi ý'}
        </button>
      </div>
    `;
  } else if (state.activeStage === 'activities') {
    const ak = state.activeActivity;
    const act = c.activities[ak];
    const check = checkSectionDraft(ak, c);
    const btnDisabled = state.isMobileReadOnly || state.aiBusy || !check.ok ? 'disabled' : '';
    stageHtml = `
      ${renderPillGroup('activities', ACTIVITY_TABS.map((t) => ({ id: t.id, label: t.short })), ak, 'data-act-tab', 'pill-group--compact')}
      <div class="${enterCls('activity')}" style="margin-top:14px">
        <div class="field">
          <label for="act-obj">a) Mục tiêu</label>
          <textarea id="act-obj" data-path="activities.${ak}.objective" ${ro}>${esc(act.objective)}</textarea>
        </div>
        <div class="field">
          <label for="act-content">b) Nội dung nhiệm vụ</label>
          <textarea id="act-content" data-path="activities.${ak}.content" ${ro}>${esc(act.content)}</textarea>
        </div>
        <div class="field">
          <label for="act-product">c) Sản phẩm học tập</label>
          <textarea id="act-product" data-path="activities.${ak}.product" ${ro}>${esc(act.product)}</textarea>
        </div>
        <div class="step-box">
          <h3>d) Tổ chức thực hiện</h3>
          <div class="field">
            <label for="act-s1">Bước 1: Chuyển giao nhiệm vụ</label>
            <textarea id="act-s1" data-path="activities.${ak}.steps.step1_transfer" ${ro}>${esc(act.steps.step1_transfer)}</textarea>
          </div>
          <div class="field">
            <label for="act-s2">Bước 2: Thực hiện nhiệm vụ</label>
            <textarea id="act-s2" data-path="activities.${ak}.steps.step2_execute" ${ro}>${esc(act.steps.step2_execute)}</textarea>
          </div>
          <div class="field">
            <label for="act-s3">Bước 3: Báo cáo, thảo luận</label>
            <textarea id="act-s3" data-path="activities.${ak}.steps.step3_report" ${ro}>${esc(act.steps.step3_report)}</textarea>
          </div>
          <div class="field">
            <label for="act-s4">Bước 4: Kết luận, nhận định</label>
            <textarea id="act-s4" data-path="activities.${ak}.steps.step4_conclude" ${ro}>${esc(act.steps.step4_conclude)}</textarea>
          </div>
        </div>
        <div class="ai-bar">
          <span id="draft-hint-${ak}" class="field-hint" style="margin:0">${esc(check.hint)}</span>
          <button id="btn-ai-${ak}" type="button" class="btn btn-primary" data-ai-section="${ak}" ${btnDisabled}>
            ${state.aiBusy ? 'Đang gợi ý...' : 'Nhờ AI gợi ý'}
          </button>
        </div>
      </div>
    `;
  } else if (state.activeStage === 'publish') {
    const rubricMeta = state.catalog?.rubric || [];
    const st = STATUS_LABELS[l.status] || { text: l.status, cls: '' };
    stageHtml = `
      <div class="banner banner-info" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
        <span>Trạng thái: <span class="badge ${st.cls}">${esc(st.text)}</span></span>
        <span>Rà soát: <strong>${Number(l.review_count) || 0} lần</strong> · Thời gian soạn: <strong>${formatDuration((Number(l.active_seconds) || 0) + pendingActiveSeconds)}</strong></span>
      </div>
      <div class="publish-actions">
        <button id="btn-pub-review" type="button" class="btn" ${state.reviewBusy ? 'disabled' : ''}>${state.reviewBusy ? 'Đang rà soát...' : 'Rà soát tự kiểm tra'}</button>
        <button id="btn-pub-submit" type="button" class="btn btn-primary" ${ro}>Nộp giảng viên</button>
        <button id="btn-pub-export" type="button" class="btn">Xuất Word (.docx)</button>
      </div>
      ${l.total_score != null ? `
        <div class="banner banner-ok">
          <strong>Điểm đánh giá:</strong> <span style="font-size:17px">${esc(l.total_score)} / 10</span>
          <p style="margin:6px 0 0"><strong>Nhận xét:</strong> ${esc(l.lecturer_feedback || 'Không có nhận xét thêm.')}</p>
          ${l.rubric ? `
            <ul style="margin:8px 0 0 18px;font-size:13px">
              ${rubricMeta.map((r) => `<li><strong>${esc(r.code)} (${esc(r.name)}):</strong> ${esc(l.rubric[r.code] || '—')}/4</li>`).join('')}
            </ul>
          ` : ''}
        </div>
      ` : '<div class="soft-box">Giảng viên chưa chấm điểm bài này.</div>'}

      <div class="sub-section">
        <h3>Công khai sử dụng AI &amp; Đối chiếu chỉnh sửa</h3>
        ${renderDisclosureView(state.interactions)}
      </div>

      <div class="sub-section">
        <h3>Lịch sử phiên bản</h3>
        ${renderVersionsView()}
      </div>
    `;
  }

  return `
    <section class="card" aria-label="Khung soạn thảo kế hoạch bài dạy">
      ${renderRagReferenceBox()}
      <div class="${enterCls('stage')}">
        ${stageHtml}
      </div>
    </section>
  `;
}

function renderAiSuggestionView() {
  if (!state.interactions.length) {
    return `
      <div class="ai-badge" role="note">Gợi ý AI · Tự kiểm tra</div>
      <div class="soft-box">
        Viết bản nháp bên trái rồi bấm <strong>Nhờ AI gợi ý</strong>.
      </div>
    `;
  }

  const inter = state.interactions.find((x) => x.id === state.selectedInteractionId) || state.interactions[0];
  const resp = inter.response || {};
  const opts = resp.options || [];
  const checklist = resp.checklist || [];
  const ro = roAttr();
  const savedDec = inter.decision;
  const draftState = state.draftDecision[inter.id] || {};
  const activeDec = draftState.decision ?? savedDec ?? '';
  const draftRat = draftState.rationale ?? inter.rationale ?? '';
  const selectedOptIdx = draftState.optionIndex !== undefined ? draftState.optionIndex : (inter.selected_option_index ?? 0);
  const currentSecText = serializeSectionLocal(inter.section_key, state.currentLesson?.content);
  const draftRevised = draftState.revised ?? inter.student_revised_text ?? currentSecText;

  return `
    ${state.interactions.length > 1 ? `
      <div class="field">
        <select id="ai-history-select" aria-label="Chọn lượt gợi ý">
          ${state.interactions.map((x) => {
            const decTxt = x.decision ? DECISION_LABELS[x.decision]?.doneText : 'Chưa quyết định';
            return `<option value="${x.id}" ${x.id === inter.id ? 'selected' : ''}>${esc(sectionName(x.section_key))} — ${esc(decTxt)}</option>`;
          }).join('')}
        </select>
      </div>
    ` : ''}

    <div class="ai-badge" role="note">Gợi ý AI · Tự kiểm tra</div>

    <div class="banner banner-info">
      <strong>Góp ý cho ${esc(sectionName(inter.section_key))}:</strong>
      <div style="margin-top:4px">${esc(resp.critique || '')}</div>
      ${resp.warning ? `<div style="margin-top:6px;color:var(--warn)"><em>${esc(resp.warning)}</em></div>` : ''}
    </div>

    ${opts.map((opt, idx) => `
      <article class="option-card ${selectedOptIdx === idx ? 'is-selected' : ''}">
        <div class="option-head">
          <strong>${esc(opt.title || `Phương án ${idx + 1}`)}</strong>
          <span class="badge badge-primary">${esc(opt.pedagogy_tag || 'Gợi ý')}</span>
        </div>
        <div class="option-content">${esc(opt.content || '')}</div>
        <div class="option-actions">
          <button type="button" class="btn btn-sm ${selectedOptIdx === idx ? 'btn-primary' : ''}" data-pick-opt="${idx}" data-inter-id="${inter.id}">
            ${selectedOptIdx === idx ? 'Đang chọn' : 'Chọn'}
          </button>
          <button type="button" class="btn btn-sm" data-copy-opt="${idx}">Chép</button>
        </div>
      </article>
    `).join('')}

    ${checklist.length ? `
      <div style="margin-top:12px">
        <strong style="display:block;font-size:13px;margin-bottom:6px;color:var(--navy)">Kiểm tra nhanh</strong>
        ${checklist.map((item, idx) => {
          const key = `${inter.id}_${idx}`;
          const checked = state.checklistChecked[key] ? 'checked' : '';
          return `
            <div class="checklist-item">
              <input id="chk-${key}" type="checkbox" data-chk-key="${key}" ${checked} />
              <label for="chk-${key}">${esc(item)}</label>
            </div>
          `;
        }).join('')}
      </div>
    ` : ''}

    <div class="decision-box">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px">
        <strong style="font-size:13.5px;color:var(--navy)">Quyết định của bạn</strong>
        ${savedDec ? `<span class="badge ${DECISION_LABELS[savedDec]?.cls || ''}">${esc(DECISION_LABELS[savedDec]?.doneText)}</span>` : ''}
      </div>
      <div class="decision-group" role="group" aria-label="Chọn quyết định">
        <button type="button" class="decision-btn ${activeDec === 'keep' ? 'active' : ''}" data-dec-pick="${inter.id}" data-dec-val="keep" ${ro}>Giữ</button>
        <button type="button" class="decision-btn ${activeDec === 'edit' ? 'active' : ''}" data-dec-pick="${inter.id}" data-dec-val="edit" ${ro}>Sửa</button>
        <button type="button" class="decision-btn ${activeDec === 'discard' ? 'active' : ''}" data-dec-pick="${inter.id}" data-dec-val="discard" ${ro}>Bỏ</button>
      </div>
      <div class="field">
        <label for="rat-${inter.id}">Lý do (tối thiểu 10 ký tự)</label>
        <textarea id="rat-${inter.id}" data-rat-id="${inter.id}" placeholder="Ví dụ: Sửa lại động từ cho rõ hơn..." ${ro}>${esc(draftRat)}</textarea>
      </div>
      <details class="rev-details">
        <summary>Xem nội dung lưu đối chiếu</summary>
        <textarea id="rev-${inter.id}" data-rev-id="${inter.id}" placeholder="Tự lấy từ bản nháp hiện tại của bạn..." ${ro}>${esc(draftRevised)}</textarea>
      </details>
      <button id="btn-confirm-decision" type="button" class="btn btn-primary" data-decide-id="${inter.id}" style="width:100%" ${ro}>Lưu quyết định</button>
    </div>
  `;
}

function renderReviewView() {
  if (!state.reviewReport) {
    return `
      <div class="soft-box">
        Chưa có kết quả rà soát. Bấm <strong>Rà soát</strong> trên thanh công cụ để tự kiểm tra cấu trúc (mỗi lần bấm sẽ được ghi nhận vào nhật ký tự kiểm tra).
      </div>
    `;
  }
  const rep = state.reviewReport;
  return `
    <div class="ai-badge">Nội dung do AI gợi ý – Chỉ cảnh báo, không tự sửa bài</div>
    <p style="font-size:13.5px;font-weight:600;margin-bottom:10px">${esc(rep.summary)}</p>
    ${(rep.findings || []).map((f) => `
      <div class="finding-card finding-${esc(f.level === 'error' ? 'error' : f.level === 'warning' ? 'warning' : 'info')}">
        <div><strong>[${esc(LEVEL_LABELS[f.level] || f.level)}] ${esc(f.section)}</strong></div>
        <div style="margin:4px 0">${esc(f.message)}</div>
        ${f.suggestion ? `<div style="color:var(--text-muted);font-size:12.5px">Gợi ý: ${esc(f.suggestion)}</div>` : ''}
      </div>
    `).join('')}
  `;
}

function renderDisclosureView(interactions) {
  const { total, counts, pct } = computeAutonomyStats(interactions);
  return `
    <div class="stats-row">
      <div class="stat-box"><div class="stat-num">${total}</div><div class="stat-lbl">Lượt AI</div></div>
      <div class="stat-box"><div class="stat-num">${pct(counts.keep)}%</div><div class="stat-lbl">Giữ nguyên</div></div>
      <div class="stat-box"><div class="stat-num">${pct(counts.edit)}%</div><div class="stat-lbl">Chỉnh sửa</div></div>
      <div class="stat-box"><div class="stat-num">${pct(counts.discard)}%</div><div class="stat-lbl">Xóa bỏ</div></div>
    </div>
    ${total === 0 ? '<p class="field-hint">Chưa có lượt gọi AI nào.</p>' : interactions.map((x) => {
      const d = x.decision ? DECISION_LABELS[x.decision] : { text: 'Chưa chọn', cls: 'badge-warn' };
      const aiTxt = x.ai_suggested_text || (x.response?.options || []).map((o, i) => `PA${i + 1}: ${o.content || ''}`).join('\n');
      return `
        <div class="option-card" style="background:#fff">
          <div class="option-head">
            <strong>${esc(sectionName(x.section_key))}</strong>
            <span class="badge ${d.cls}">${esc(d.text)}</span>
          </div>
          <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:6px"><strong>Lý do:</strong> ${esc(x.rationale || 'Chưa ghi lý do')}</div>
          <div class="diff-grid">
            <div class="diff-box diff-ai">
              <span class="diff-label" style="color:var(--crimson)">AI gợi ý</span>
              ${esc(aiTxt || '—')}
            </div>
            <div class="diff-box diff-sv">
              <span class="diff-label" style="color:var(--ok)">Sinh viên chỉnh sửa</span>
              ${esc(x.student_revised_text || '—')}
            </div>
          </div>
        </div>
      `;
    }).join('')}
  `;
}

function renderVersionsView() {
  const ro = roAttr();
  if (!state.versions.length) return '<p class="field-hint">Chưa có bản lưu nào.</p>';
  return `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Phiên bản</th><th>Ghi chú</th><th>Thời gian</th><th></th></tr></thead>
        <tbody>
          ${state.versions.map((v) => `
            <tr>
              <td><strong>v${v.version_no}</strong></td>
              <td>${esc(v.note || '—')}</td>
              <td>${formatTime(v.created_at)}</td>
              <td style="text-align:right"><button type="button" class="btn btn-sm" data-restore-id="${v.id}" ${ro}>Khôi phục</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderStudentRightPane() {
  const rt = state.rightTab;
  let body = '';
  if (rt === 'ai') body = renderAiSuggestionView();
  else if (rt === 'review') body = renderReviewView();
  else if (rt === 'disclosure') body = `
    <h3 class="card-title" style="margin-bottom:12px">Công khai sử dụng AI</h3>
    ${renderDisclosureView(state.interactions)}
  `;
  else body = `
    <h3 class="card-title" style="margin-bottom:12px">Lịch sử phiên bản</h3>
    ${renderVersionsView()}
  `;

  return `
    <aside class="card card-sticky" aria-label="Trợ lý AI và minh bạch">
      <div class="right-pane-top">
        ${renderPillGroup('rightTabs', [
          { id: 'ai', label: 'Gợi ý AI' },
          { id: 'review', label: 'Rà soát' }
        ], rt === 'ai' || rt === 'review' ? rt : '', 'data-right-tab', 'pill-group--compact')}
        <div class="right-pane-icons">
          <button type="button" class="icon-btn ${rt === 'disclosure' ? 'active' : ''}" data-right-tab="disclosure" title="Công khai AI & đối chiếu" aria-label="Công khai AI">${ICONS.disclosure}</button>
          <button type="button" class="icon-btn ${rt === 'versions' ? 'active' : ''}" data-right-tab="versions" title="Lịch sử phiên bản" aria-label="Lịch sử phiên bản">${ICONS.history}</button>
        </div>
      </div>
      <div class="${enterCls('right')}">
        ${body}
      </div>
    </aside>
  `;
}

function renderStudentLessonList() {
  const ro = roAttr();
  const list = getFilteredLessons();
  return `
    <div class="page-heading"><span class="heading-icon">≡</span><span>Giáo án của tôi</span></div>
    <section class="section-card ${enterCls('page')}">
      <div class="section-banner">
        <span>Danh sách kế hoạch bài dạy</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button id="btn-list-improve" type="button" class="topbar-btn">Cải tiến bài cũ</button>
          <button id="btn-new-lesson" type="button" class="topbar-btn">+ Tạo bài dạy mới</button>
        </div>
      </div>
      <div class="section-card-body">
        <div class="search-bar-inline">
          <input id="lesson-search-input" type="text" placeholder="Tìm theo tên bài học..." value="${esc(state.searchQuery)}" />
          ${state.searchQuery.trim() ? '<button id="btn-clear-search" type="button" class="btn btn-sm">Xóa lọc</button>' : ''}
        </div>
        ${!list.length ? `<p class="field-hint">${state.searchQuery.trim() ? 'Không tìm thấy giáo án phù hợp.' : 'Chưa có bài dạy nào.'}</p>` : `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Tên bài học</th><th>Hình thức</th><th>Lượt AI</th><th>Rà soát</th><th>Thời gian</th><th>Trạng thái</th><th></th></tr></thead>
              <tbody>
                ${list.map((item) => {
                  const st = STATUS_LABELS[item.status] || { text: item.status, cls: '' };
                  const md = MODE_LABELS[item.lesson_mode] || MODE_LABELS.new;
                  return `
                    <tr class="${item.id === state.currentLesson?.id ? 'row-active' : ''}">
                      <td><strong>${esc(item.title)}</strong></td>
                      <td><span class="badge ${md.cls}">${esc(md.text)}</span></td>
                      <td>${Number(item.ai_calls) || 0}</td>
                      <td>${Number(item.review_count) || 0}</td>
                      <td>${formatDuration(item.active_seconds)}</td>
                      <td><span class="badge ${st.cls}">${esc(st.text)}</span></td>
                      <td style="white-space:nowrap;text-align:right">
                        <button type="button" class="btn btn-sm btn-primary" data-open-lesson="${item.id}">Mở soạn</button>
                        <button type="button" class="btn btn-sm" data-export-lesson="${item.id}">Xuất Word</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </section>
  `;
}

function renderStudentWorkspace() {
  const ro = roAttr();
  const l = state.currentLesson;
  let mainBody = '';

  if (state.studentNav === 'guide') mainBody = renderGuidePage();
  else if (state.studentNav === 'notice') mainBody = renderNoticePage();
  else if (state.studentNav === 'new_lesson') mainBody = renderNewLessonView();
  else if (state.studentNav === 'improve') mainBody = renderImproveView();
  else if (state.studentNav === 'lessons') mainBody = renderStudentLessonList();
  else if (!l) {
    mainBody = `
      <div class="section-card ${enterCls('page')}">
        <div class="section-banner">Bắt đầu</div>
        <div class="section-card-body">
          <p>Chưa có bài dạy nào.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button id="btn-new-lesson" type="button" class="btn btn-primary" ${ro}>Tạo bài dạy mới</button>
            <button id="btn-go-improve" type="button" class="btn" ${ro}>Cải tiến bài dạy cũ</button>
          </div>
        </div>
      </div>
    `;
  } else {
    const md = MODE_LABELS[l.lesson_mode] || MODE_LABELS.new;
    mainBody = `
      <div class="${enterCls('page')}">
        <div class="lesson-bar">
          <div class="lesson-title-wrap">
            <span class="badge ${md.cls}">${esc(md.text)}</span>
            <input id="toolbar-title-input" class="title-inline-input" type="text" data-meta="title" value="${esc(l.title)}" aria-label="Tên bài học" ${ro} />
            <span id="dirty-indicator" class="save-status ${state.dirty ? 'is-dirty' : ''}">
              <span class="save-dot" aria-hidden="true"></span>
              <span class="save-text">${state.dirty ? 'Chưa lưu' : 'Đã lưu'}</span>
            </span>
          </div>
          <div class="lesson-actions">
            <button id="btn-toolbar-review" type="button" class="btn btn-sm" ${state.reviewBusy ? 'disabled' : ''}>${state.reviewBusy ? 'Đang rà soát...' : 'Rà soát'}</button>
            <button id="btn-save-version" type="button" class="btn btn-primary btn-sm" ${ro}>Lưu</button>
            <button id="btn-toolbar-export" type="button" class="btn btn-sm">Xuất Word</button>
          </div>
        </div>

        ${renderPillGroup('stages', STAGES, state.activeStage, 'data-stage', 'pill-group--steps')}

        <div class="workspace-split">
          ${renderStudentLeftPane()}
          ${renderStudentRightPane()}
        </div>
      </div>
    `;
  }

  $app.innerHTML = renderShell(state.studentNav, mainBody);
  bindCommonEvents();
  bindStudentEvents();
  animatePillSliders();
  state.animScope = 'none';
}

// --- ANALYTICS / SPSS DESCRIPTIVE DASHBOARD (Lecturer & Admin) ---
function renderAnalyticsView() {
  const sum = state.analyticsSummary;
  if (!sum) {
    return `
      <div class="page-heading"><span class="heading-icon">∑</span><span>Thống kê mô tả &amp; Xuất dữ liệu SPSS</span></div>
      <section class="section-card">
        <div class="section-banner">Dữ liệu nghiên cứu</div>
        <div class="section-card-body"><p class="field-hint">Chưa tải được dữ liệu thống kê. Thử tải lại trang.</p></div>
      </section>
    `;
  }
  const o = sum.overview;
  const d = o.decisions;
  const s = o.by_section;
  const totalDec = Math.max(1, d.keep + d.edit + d.discard + d.pending);

  return `
    <div class="page-heading"><span class="heading-icon">∑</span><span>Thống kê mô tả &amp; Xuất dữ liệu SPSS</span></div>
    <div class="kpi-grid ${enterCls('page')}">
      <div class="kpi-card">
        <div class="kpi-num">${o.total_lessons}</div>
        <div class="kpi-label">Tổng KHBD (${o.new_lessons} mới · ${o.improve_lessons} cải tiến)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-num">${o.total_ai_calls}</div>
        <div class="kpi-label">Tổng lượt gợi ý AI (TB ${o.avg_ai_calls_per_lesson}/bài)</div>
      </div>
      <div class="kpi-card is-crimson">
        <div class="kpi-num">${o.total_reviews}</div>
        <div class="kpi-label">Tổng lượt Tự kiểm tra (TB ${o.avg_review_count}/bài)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-num">${o.avg_active_min}p</div>
        <div class="kpi-label">TB thao tác thực tế ${o.avg_wall_min != null ? `· Tổng ${o.avg_wall_min}p` : ''}</div>
      </div>
    </div>

    <section class="section-card">
      <div class="section-banner">
        <span>Phân bố quyết định &amp; Xuất CSV SPSS</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button id="btn-export-csv-summary" type="button" class="topbar-btn">Xuất CSV Tổng hợp (SPSS)</button>
          <button id="btn-export-csv" type="button" class="topbar-btn">Xuất CSV Chi tiết tương tác AI</button>
        </div>
      </div>
      <div class="section-card-body">
        <strong style="font-size:13.5px;color:var(--navy)">Mức độ xử lý gợi ý AI (trên ${o.total_ai_calls} lượt)</strong>
        <div class="dist-bar" role="img" aria-label="Phân bố Giữ nguyên, Chỉnh sửa, Xóa bỏ">
          <div class="dist-seg-keep" style="width:${(d.keep / totalDec) * 100}%"></div>
          <div class="dist-seg-edit" style="width:${(d.edit / totalDec) * 100}%"></div>
          <div class="dist-seg-discard" style="width:${(d.discard / totalDec) * 100}%"></div>
          <div class="dist-seg-pending" style="width:${(d.pending / totalDec) * 100}%"></div>
        </div>
        <div class="dist-legend">
          <span><strong>Giữ nguyên:</strong> ${d.keep} (${d.keep_pct}%)</span>
          <span><strong>Chỉnh sửa:</strong> ${d.edit} (${d.edit_pct}%)</span>
          <span><strong>Xóa bỏ:</strong> ${d.discard} (${d.discard_pct}%)</span>
          <span><strong>Chưa quyết định:</strong> ${d.pending} (${d.pending_pct}%)</span>
        </div>

        <div class="sub-section">
          <h3>Số lần gọi AI theo từng phần trong KHBD</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>I. Mục tiêu</th><th>II. Học liệu</th><th>HĐ 1</th><th>HĐ 2</th><th>HĐ 3</th><th>HĐ 4</th></tr></thead>
              <tbody>
                <tr>
                  <td><strong>${s.objectives}</strong></td>
                  <td><strong>${s.materials}</strong></td>
                  <td><strong>${s.activity_1}</strong></td>
                  <td><strong>${s.activity_2}</strong></td>
                  <td><strong>${s.activity_3}</strong></td>
                  <td><strong>${s.activity_4}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="sub-section">
          <h3>Bảng chỉ số tổng hợp theo sinh viên ẩn danh &amp; bài dạy</h3>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Mã SV</th><th>Loại</th><th>Lượt AI</th><th>Giữ / Sửa / Bỏ</th><th>Tự KT</th><th>Thao tác</th><th>Tổng nộp</th><th>Điểm</th></tr>
              </thead>
              <tbody>
                ${!sum.per_lesson.length ? '<tr><td colspan="8" class="field-hint">Chưa có dữ liệu.</td></tr>' : sum.per_lesson.map((r) => `
                  <tr>
                    <td class="mono">${esc(r.student_anon_code)}</td>
                    <td><span class="badge ${r.lesson_mode === 'improve' ? 'badge-crimson' : 'badge-primary'}">${r.lesson_mode === 'improve' ? 'Cải tiến' : 'Tạo mới'}</span></td>
                    <td>${r.ai_calls_total}</td>
                    <td>${r.keep_count} / ${r.edit_count} / ${r.discard_count}</td>
                    <td>${r.review_count}</td>
                    <td>${r.active_duration_min}p</td>
                    <td>${r.wall_duration_min !== '' ? `${r.wall_duration_min}p` : '—'}</td>
                    <td>${r.total_score !== '' ? esc(r.total_score) : '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  `;
}

// --- LECTURER VIEW ---
function renderReadOnlyLessonContent(lesson, content) {
  const o = content?.objectives || {};
  const m = content?.materials || {};
  const acts = content?.activities || {};
  return `
    <div class="soft-box" style="margin-bottom:14px">
      <strong>${esc(lesson.subject)} Lớp ${esc(lesson.grade)}</strong> · ${esc(lesson.periods)} tiết · <span class="mono">${esc(lesson.student_anon_code)}</span> · Rà soát: ${Number(lesson.review_count) || 0} · Thao tác: ${formatDuration(lesson.active_seconds)}<br />
      <strong>Đặc điểm HS:</strong> ${esc(lesson.student_profile || '—')}
    </div>
    <div class="step-box" style="margin-top:0">
      <h3>I. Mục tiêu</h3>
      <p><strong>1. Kiến thức:</strong> ${esc(o.knowledge || '—')}</p>
      <p><strong>2. Năng lực:</strong> ${esc(o.competence || '—')}</p>
      <p style="margin:0"><strong>3. Phẩm chất:</strong> ${esc(o.quality || '—')}</p>
    </div>
    <div class="step-box">
      <h3>II. Học liệu</h3>
      <p><strong>1. Giáo viên:</strong> ${esc(m.teacher || '—')}</p>
      <p><strong>2. Học sinh:</strong> ${esc(m.student || '—')}</p>
      <p style="margin:0"><strong>Bản quyền:</strong> ${m.source_verified ? 'Đã xác nhận' : 'Chưa xác nhận'}</p>
    </div>
    <div class="step-box">
      <h3>III. Tiến trình dạy học</h3>
      ${['activity_1', 'activity_2', 'activity_3', 'activity_4'].map((k) => {
        const a = acts[k] || {};
        const s = a.steps || {};
        return `
          <div style="border-top:1px solid var(--border);padding-top:10px;margin-top:10px">
            <strong>${esc(a.name || sectionName(k))}</strong>
            <p style="margin:5px 0"><em>a) Mục tiêu:</em> ${esc(a.objective || '—')}</p>
            <p style="margin:4px 0"><em>b) Nội dung:</em> ${esc(a.content || '—')}</p>
            <p style="margin:4px 0"><em>c) Sản phẩm:</em> ${esc(a.product || '—')}</p>
            <ul style="margin:5px 0 0 18px;font-size:13px">
              <li><strong>Bước 1:</strong> ${esc(s.step1_transfer || '—')}</li>
              <li><strong>Bước 2:</strong> ${esc(s.step2_execute || '—')}</li>
              <li><strong>Bước 3:</strong> ${esc(s.step3_report || '—')}</li>
              <li><strong>Bước 4:</strong> ${esc(s.step4_conclude || '—')}</li>
            </ul>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderLecturerWorkspace() {
  const ro = roAttr();
  const l = state.currentLesson;
  const rubricMeta = state.catalog?.rubric || [];
  let displayContent = l?.content;
  if (l && state.lecturerVersionId !== 'current') {
    const v = state.versions.find((x) => String(x.id) === String(state.lecturerVersionId));
    if (v) displayContent = JSON.parse(v.content_json);
  }

  const rightBody = () => {
    if (!l) return '';
    if (state.lecturerRightTab === 'review') return renderReviewView();
    const rValues = {};
    let sum = 0;
    for (const r of rubricMeta) {
      const v = Number(l.rubric?.[r.code] || 3);
      rValues[r.code] = v;
      sum += v;
    }
    return `
      ${renderDisclosureView(state.interactions)}
      <form id="grade-form" class="sub-section">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
          <h3 style="margin:0">Chấm điểm Rubric</h3>
          <span id="rubric-preview-score" class="badge badge-primary">${((sum / 24) * 10).toFixed(2)} / 10</span>
        </div>
        ${rubricMeta.map((tc) => `
          <div class="field" style="margin-bottom:10px">
            <label for="tc-${tc.code}">${esc(tc.code)}: ${esc(tc.name)}</label>
            <div style="font-size:12px;color:var(--text-subtle);margin-bottom:4px">${esc(tc.desc)}</div>
            <select id="tc-${tc.code}" name="${tc.code}" class="rubric-select" ${ro}>
              ${[1, 2, 3, 4].map((n) => `<option value="${n}" ${rValues[tc.code] === n ? 'selected' : ''}>Mức ${n}/4</option>`).join('')}
            </select>
          </div>
        `).join('')}
        <div class="field">
          <label for="lec-feedback">Nhận xét giảng viên</label>
          <textarea id="lec-feedback" ${ro}>${esc(l.lecturer_feedback || '')}</textarea>
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%" ${ro}>Lưu điểm</button>
      </form>
    `;
  };

  let bodyHtml = '';
  if (state.lecturerNav === 'guide') bodyHtml = renderGuidePage();
  else if (state.lecturerNav === 'notice') bodyHtml = renderNoticePage();
  else if (state.lecturerNav === 'analytics') bodyHtml = renderAnalyticsView();
  else if (state.lecturerNav === 'list' || !l) {
    const list = getFilteredLessons();
    bodyHtml = `
      <div class="page-heading"><span class="heading-icon">≡</span><span>Danh sách lớp phụ trách</span></div>
      <section class="section-card ${enterCls('page')}">
        <div class="section-banner">Kế hoạch bài dạy sinh viên</div>
        <div class="section-card-body">
          <div class="search-bar-inline">
            <input id="lesson-search-input" type="text" placeholder="Tìm theo tên bài hoặc mã ẩn danh..." value="${esc(state.searchQuery)}" />
            ${state.searchQuery.trim() ? '<button id="btn-clear-search" type="button" class="btn btn-sm">Xóa lọc</button>' : ''}
          </div>
          ${!list.length ? '<p class="field-hint">Chưa có bài dạy nào trong lớp.</p>' : `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Mã SV</th><th>Tên bài học</th><th>Hình thức</th><th>Lượt AI</th><th>Tự KT</th><th>Trạng thái</th><th>Điểm</th><th></th></tr></thead>
                <tbody>
                  ${list.map((item) => {
                    const st = STATUS_LABELS[item.status] || { text: item.status, cls: '' };
                    const md = MODE_LABELS[item.lesson_mode] || MODE_LABELS.new;
                    return `
                      <tr class="${item.id === l?.id ? 'row-active' : ''}">
                        <td class="mono">${esc(item.student_anon_code)}</td>
                        <td><strong>${esc(item.title)}</strong></td>
                        <td><span class="badge ${md.cls}">${esc(md.text)}</span></td>
                        <td>${Number(item.ai_calls) || 0}</td>
                        <td>${Number(item.review_count) || 0}</td>
                        <td><span class="badge ${st.cls}">${esc(st.text)}</span></td>
                        <td>${item.total_score != null ? esc(item.total_score) : '—'}</td>
                        <td style="text-align:right"><button type="button" class="btn btn-sm btn-primary" data-pick-lesson="${item.id}">Chấm bài</button></td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </section>
    `;
  } else {
    bodyHtml = `
      <div class="${enterCls('page')}">
        <div class="lesson-bar">
          <div class="lesson-title-wrap">
            <span class="badge badge-primary mono">${esc(l.student_anon_code)}</span>
            <h2 class="card-title" style="font-size:17px">${esc(l.title)}</h2>
          </div>
          <div class="lesson-actions">
            <select id="lec-version-pick" aria-label="Chọn phiên bản" style="width:auto">
              <option value="current" ${state.lecturerVersionId === 'current' ? 'selected' : ''}>Bản hiện tại</option>
              ${state.versions.map((v) => `<option value="${v.id}" ${String(state.lecturerVersionId) === String(v.id) ? 'selected' : ''}>v${v.version_no}</option>`).join('')}
            </select>
            <button id="btn-lec-review" type="button" class="btn btn-sm" ${state.reviewBusy ? 'disabled' : ''}>Rà soát</button>
            <button id="btn-lec-export" type="button" class="btn btn-sm">Xuất Word</button>
          </div>
        </div>
        <div class="workspace-split">
          <section class="card">
            <div class="card-header"><h3 class="card-title">Nội dung bài dạy</h3></div>
            ${renderReadOnlyLessonContent(l, displayContent)}
          </section>
          <aside class="card card-sticky">
            <div class="right-pane-top">
              ${renderPillGroup('lecTabs', [
                { id: 'grade', label: 'Chấm điểm & AI' },
                { id: 'review', label: 'Rà soát' }
              ], state.lecturerRightTab, 'data-lec-tab', 'pill-group--compact')}
            </div>
            <div class="${enterCls('right')}">${rightBody()}</div>
          </aside>
        </div>
      </div>
    `;
  }

  $app.innerHTML = renderShell(
    state.lecturerNav,
    bodyHtml,
    '<button id="btn-export-csv-summary-top" type="button" class="topbar-btn">Xuất CSV SPSS</button>'
  );
  bindCommonEvents();
  bindLecturerEvents();
  animatePillSliders();
  state.animScope = 'none';
}

// --- ADMIN VIEW ---
function renderAdminWorkspace() {
  const ro = roAttr();
  const t = state.adminTab;
  let body = '';

  if (t === 'guide') body = renderGuidePage();
  else if (t === 'notice') body = renderNoticePage();
  else if (t === 'analytics') body = renderAnalyticsView();
  else if (t === 'users') {
    body = `
      <div class="page-heading"><span class="heading-icon">☺</span><span>Quản lý tài khoản</span></div>
      <div class="workspace-split ${enterCls('page')}">
        <section class="section-card">
          <div class="section-banner">Danh sách tài khoản</div>
          <div class="section-card-body">
            <div class="table-wrap">
              <table>
                <thead><tr><th>Tài khoản</th><th>Họ tên / Email</th><th>Vai trò</th><th>Mã ẩn danh</th><th>Lớp</th></tr></thead>
                <tbody>
                  ${state.adminUsers.map((u) => `
                    <tr>
                      <td class="mono">${esc(u.username)}</td>
                      <td>${esc(u.name || '—')}${u.email ? `<div class="field-hint" style="margin:2px 0 0">${esc(u.email)}</div>` : ''}</td>
                      <td><span class="badge badge-primary">${esc(ROLE_LABELS[u.role] || u.role)}</span></td>
                      <td class="mono">${esc(u.anon_code)}</td>
                      <td class="mono">${esc(u.class_code || '—')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </section>
        <section class="section-card">
          <div class="section-banner">Thêm tài khoản nội bộ</div>
          <div class="section-card-body">
            <form id="admin-user-form">
              <div class="field"><label for="au-user">Tên đăng nhập</label><input id="au-user" type="text" required ${ro} /></div>
              <div class="field"><label for="au-pass">Mật khẩu</label><input id="au-pass" type="password" required ${ro} /></div>
              <div class="field">
                <label for="au-role">Vai trò</label>
                <select id="au-role" ${ro}>
                  <option value="student">Sinh viên</option>
                  <option value="lecturer">Giảng viên</option>
                  <option value="admin">Quản trị viên</option>
                </select>
              </div>
              <div class="field"><label for="au-anon">Mã ẩn danh</label><input id="au-anon" type="text" placeholder="Ví dụ: SV_03" required ${ro} /></div>
              <div class="field"><label for="au-class">Mã lớp</label><input id="au-class" type="text" placeholder="Ví dụ: NV10_K48" ${ro} /></div>
              <button type="submit" class="btn btn-primary" style="width:100%" ${ro}>Tạo tài khoản</button>
            </form>
          </div>
        </section>
      </div>
    `;
  } else if (t === 'config') {
    body = `
      <div class="page-heading"><span class="heading-icon">⚙</span><span>Cấu hình RAG &amp; Prompt</span></div>
      <section class="section-card ${enterCls('page')}">
        <div class="section-banner">Dữ liệu chuẩn &amp; Mẫu câu lệnh AI</div>
        <div class="section-card-body">
          <div class="sub-grid-2">
            <div class="field"><label for="cfg-rag">rag-index.json</label><textarea id="cfg-rag" class="mono" style="min-height:340px" ${ro}>${esc(JSON.stringify(state.adminConfig?.rag || {}, null, 2))}</textarea></div>
            <div class="field"><label for="cfg-prompts">prompt-templates.json</label><textarea id="cfg-prompts" class="mono" style="min-height:340px" ${ro}>${esc(JSON.stringify(state.adminConfig?.prompts || {}, null, 2))}</textarea></div>
          </div>
          <button id="btn-save-config" type="button" class="btn btn-primary" style="margin-top:12px" ${ro}>Lưu cấu hình</button>
        </div>
      </section>
    `;
  } else {
    body = `
      <div class="page-heading"><span class="heading-icon">≡</span><span>Nhật ký hệ thống</span></div>
      <section class="section-card ${enterCls('page')}">
        <div class="section-banner">
          <span>200 thao tác gần nhất</span>
          <button id="btn-purge-retention" type="button" class="btn btn-danger btn-sm" ${ro}>Dọn dữ liệu quá hạn</button>
        </div>
        <div class="section-card-body">
          <div class="table-wrap">
            <table>
              <thead><tr><th>Mã</th><th>Vai trò</th><th>Thao tác</th><th>Mục</th><th>Chi tiết</th><th>Thời gian</th></tr></thead>
              <tbody>
                ${state.adminLogs.map((log) => `
                  <tr>
                    <td class="mono">${esc(log.actor_anon_code)}</td>
                    <td>${esc(ROLE_LABELS[log.actor_role] || log.actor_role)}</td>
                    <td class="mono">${esc(log.action)}</td>
                    <td class="mono">${esc(log.target_type || '')} ${esc(log.target_id || '')}</td>
                    <td class="mono" style="max-width:260px;word-break:break-word">${esc(log.meta_json || '')}</td>
                    <td>${formatTime(log.created_at)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    `;
  }

  $app.innerHTML = renderShell(
    t,
    body,
    '<button id="btn-export-csv-summary-top" type="button" class="topbar-btn">Xuất CSV SPSS</button>'
  );
  bindCommonEvents();
  bindAdminEvents();
  animatePillSliders();
  state.animScope = 'none';
}

function updateStatusBadge() {
  const el = document.getElementById('dirty-indicator');
  if (!el) return;
  el.className = `save-status ${state.dirty ? 'is-dirty' : ''}`;
  const txt = el.querySelector('.save-text');
  if (txt) txt.textContent = state.dirty ? 'Chưa lưu' : 'Đã lưu';
}

function updateSectionDraftControls(sectionKey) {
  const check = checkSectionDraft(sectionKey, state.currentLesson?.content);
  const hintEl = document.getElementById(`draft-hint-${sectionKey}`);
  const btnEl = document.getElementById(`btn-ai-${sectionKey}`);
  if (hintEl) hintEl.textContent = check.hint;
  if (btnEl) btnEl.disabled = state.isMobileReadOnly || state.aiBusy || !check.ok;
}

// --- EVENT BINDINGS ---
function bindCommonEvents() {
  document.getElementById('btn-mobile-menu')?.addEventListener('click', () => setSidebarOpen(!state.sidebarOpen));
  document.getElementById('sidebar-backdrop')?.addEventListener('click', () => setSidebarOpen(false));
  document.getElementById('sidebar-logo-home')?.addEventListener('click', () => {
    setSidebarOpen(false);
    if (state.user.role === 'admin') state.adminTab = 'users';
    else if (state.user.role === 'lecturer') state.lecturerNav = 'grade';
    else state.studentNav = 'editor';
    state.animScope = 'page';
    render();
  });

  document.querySelectorAll('[data-sidebar-nav]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = btn.dataset.sidebarNav;
      setSidebarOpen(false);
      if (state.user.role === 'student' && target === 'new_lesson') {
        state.studentNav = 'new_lesson';
        state.animScope = 'page';
        render();
        return;
      }
      if (state.user.role === 'admin') {
        state.adminTab = target;
        if (target === 'analytics') await loadAnalyticsSummary();
      } else if (state.user.role === 'lecturer') {
        state.lecturerNav = target;
        if (target === 'analytics') await loadAnalyticsSummary();
      } else {
        state.studentNav = target;
      }
      state.animScope = 'page';
      render();
    });
  });

  document.getElementById('btn-open-guide-modal')?.addEventListener('click', () => {
    state.showGuideModal = true;
    state.animScope = 'none';
    render();
  });
  document.getElementById('btn-accept-guide')?.addEventListener('click', () => {
    state.showGuideModal = false;
    state.animScope = 'none';
    render();
  });
  document.getElementById('btn-close-guide-x')?.addEventListener('click', () => {
    state.showGuideModal = false;
    state.animScope = 'none';
    render();
  });

  document.getElementById('lesson-search-input')?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    const pos = e.target.selectionStart;
    state.animScope = 'none';
    render();
    const inp = document.getElementById('lesson-search-input');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(pos, pos);
    }
  });
  document.getElementById('btn-clear-search')?.addEventListener('click', () => {
    state.searchQuery = '';
    state.animScope = 'none';
    render();
  });

  document.getElementById('btn-logout')?.addEventListener('click', performLogout);
  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    window.location.href = '/api/analytics/csv';
  });
  document.getElementById('btn-export-csv-summary')?.addEventListener('click', () => {
    window.location.href = '/api/analytics/csv-summary';
  });
  document.getElementById('btn-export-csv-summary-top')?.addEventListener('click', () => {
    window.location.href = '/api/analytics/csv-summary';
  });
}

function bindStudentEvents() {
  document.getElementById('btn-new-lesson')?.addEventListener('click', () => {
    state.studentNav = 'new_lesson';
    state.animScope = 'page';
    render();
  });
  document.getElementById('create-new-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('new-title').value.trim();
    const periods = Number(document.getElementById('new-periods').value) || 2;
    createNewLesson('new', { title, periods });
  });
  document.getElementById('imp-docx-file')?.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    const lbl = document.getElementById('imp-docx-name');
    if (lbl) lbl.textContent = f ? `Đã chọn: ${f.name}` : '';
  });
  document.getElementById('btn-list-improve')?.addEventListener('click', () => {
    state.studentNav = 'improve';
    state.animScope = 'page';
    render();
  });
  document.getElementById('btn-go-improve')?.addEventListener('click', () => {
    state.studentNav = 'improve';
    state.animScope = 'page';
    render();
  });

  document.querySelectorAll('[data-improve-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.improveTab = btn.dataset.improveTab;
      state.animScope = 'stage';
      render();
    });
  });

  document.getElementById('import-paste-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    importOldLesson({
      title: document.getElementById('imp-title').value.trim(),
      raw_text: document.getElementById('imp-text').value
    });
  });

  document.getElementById('import-docx-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const file = document.getElementById('imp-docx-file')?.files?.[0];
    if (!file) return showToast('Vui lòng chọn tệp .docx.', 'error');
    if (file.size > 4 * 1024 * 1024) return showToast('Tệp vượt quá giới hạn 4MB.', 'error');
    const reader = new FileReader();
    reader.onload = () => {
      importOldLesson({
        title: document.getElementById('imp-docx-title').value.trim(),
        filename: file.name,
        docx_base64: String(reader.result || '')
      });
    };
    reader.onerror = () => showToast('Không đọc được tệp trên máy.', 'error');
    reader.readAsDataURL(file);
  });

  document.querySelectorAll('[data-open-lesson]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await selectLesson(Number(btn.dataset.openLesson), { skipRender: true });
      state.studentNav = 'editor';
      state.animScope = 'page';
      render();
    });
  });
  document.querySelectorAll('[data-export-lesson]').forEach((btn) => {
    btn.addEventListener('click', () => exportDocx(Number(btn.dataset.exportLesson)));
  });

  if (!state.currentLesson) return;

  document.getElementById('btn-toggle-rag')?.addEventListener('click', (e) => {
    state.ragOpen = !state.ragOpen;
    e.currentTarget.setAttribute('aria-expanded', state.ragOpen ? 'true' : 'false');
    const drawer = document.getElementById('rag-drawer');
    if (drawer) drawer.hidden = !state.ragOpen;
  });

  document.getElementById('btn-save-version')?.addEventListener('click', () => {
    saveLesson({ saveVersion: true }).catch((err) => showToast(err.message, 'error'));
  });
  document.getElementById('btn-toolbar-review')?.addEventListener('click', runReview);
  document.getElementById('btn-pub-review')?.addEventListener('click', runReview);
  document.getElementById('btn-toolbar-export')?.addEventListener('click', () => exportDocx(state.currentLesson.id));
  document.getElementById('btn-pub-export')?.addEventListener('click', () => exportDocx(state.currentLesson.id));
  document.getElementById('btn-pub-submit')?.addEventListener('click', () => {
    saveLesson({ saveVersion: true, statusOverride: 'submitted' }).catch((err) => showToast(err.message, 'error'));
  });

  document.querySelectorAll('[data-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeStage = btn.dataset.stage;
      state.animScope = 'stage';
      render();
    });
  });
  document.querySelectorAll('[data-act-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeActivity = btn.dataset.actTab;
      state.animScope = 'activity';
      render();
    });
  });
  document.querySelectorAll('[data-right-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.rightTab = btn.dataset.rightTab;
      state.animScope = 'right';
      render();
    });
  });

  document.querySelectorAll('[data-meta]').forEach((el) => {
    el.addEventListener('input', () => {
      const key = el.dataset.meta;
      state.currentLesson[key] = el.value;
      if (key === 'title') {
        document.querySelectorAll('[data-meta="title"]').forEach((other) => {
          if (other !== el) other.value = el.value;
        });
      }
      state.dirty = true;
      updateStatusBadge();
    });
  });

  document.querySelectorAll('[data-path]').forEach((el) => {
    el.addEventListener('input', () => {
      const parts = el.dataset.path.split('.');
      let obj = state.currentLesson.content;
      for (let i = 0; i < parts.length - 1; i += 1) obj = obj[parts[i]];
      obj[parts[parts.length - 1]] = el.value;
      state.dirty = true;
      updateStatusBadge();
      const sec = parts[0] === 'activities' ? parts[1] : parts[0];
      updateSectionDraftControls(sec);
    });
  });

  document.querySelectorAll('[data-path-bool]').forEach((el) => {
    el.addEventListener('change', () => {
      const parts = el.dataset.pathBool.split('.');
      let obj = state.currentLesson.content;
      for (let i = 0; i < parts.length - 1; i += 1) obj = obj[parts[i]];
      obj[parts[parts.length - 1]] = el.checked;
      state.dirty = true;
      updateStatusBadge();
    });
  });

  document.querySelectorAll('[data-ai-section]').forEach((btn) => {
    btn.addEventListener('click', () => requestAiForSection(btn.dataset.aiSection));
  });

  document.getElementById('ai-history-select')?.addEventListener('change', (e) => {
    state.selectedInteractionId = Number(e.target.value);
    state.animScope = 'right';
    render();
  });

  document.querySelectorAll('[data-pick-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.interId);
      const idx = Number(btn.dataset.pickOpt);
      state.draftDecision[id] = { ...(state.draftDecision[id] || {}), optionIndex: idx };
      state.animScope = 'none';
      render();
    });
  });

  document.querySelectorAll('[data-copy-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inter = state.interactions.find((x) => x.id === state.selectedInteractionId) || state.interactions[0];
      const opt = inter?.response?.options?.[Number(btn.dataset.copyOpt)];
      if (opt) copyText(opt.content || '');
    });
  });

  document.querySelectorAll('[data-chk-key]').forEach((el) => {
    el.addEventListener('change', () => {
      state.checklistChecked[el.dataset.chkKey] = el.checked;
    });
  });

  document.querySelectorAll('[data-rev-id]').forEach((el) => {
    el.addEventListener('input', () => {
      const id = Number(el.dataset.revId);
      state.draftDecision[id] = { ...(state.draftDecision[id] || {}), revised: el.value };
    });
  });

  document.querySelectorAll('[data-rat-id]').forEach((el) => {
    el.addEventListener('input', () => {
      const id = Number(el.dataset.ratId);
      state.draftDecision[id] = { ...(state.draftDecision[id] || {}), rationale: el.value };
    });
  });

  document.querySelectorAll('[data-dec-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.decPick);
      const val = btn.dataset.decVal;
      state.draftDecision[id] = { ...(state.draftDecision[id] || {}), decision: val };
      document.querySelectorAll(`[data-dec-pick="${id}"]`).forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  document.getElementById('btn-confirm-decision')?.addEventListener('click', (e) => {
    submitDecision(Number(e.currentTarget.dataset.decideId)).catch((err) => showToast(err.message, 'error'));
  });

  document.querySelectorAll('[data-restore-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      restoreVersion(Number(btn.dataset.restoreId)).catch((err) => showToast(err.message, 'error'));
    });
  });
}

function bindLecturerEvents() {
  document.querySelectorAll('[data-pick-lesson]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await selectLesson(Number(btn.dataset.pickLesson), { skipRender: true });
      state.lecturerNav = 'grade';
      state.animScope = 'page';
      render();
    });
  });
  document.getElementById('lec-version-pick')?.addEventListener('change', (e) => {
    state.lecturerVersionId = e.target.value;
    state.animScope = 'stage';
    render();
  });
  document.querySelectorAll('[data-lec-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lecturerRightTab = btn.dataset.lecTab;
      state.animScope = 'right';
      render();
    });
  });
  document.getElementById('btn-lec-review')?.addEventListener('click', runReview);
  document.getElementById('btn-lec-export')?.addEventListener('click', () => exportDocx(state.currentLesson.id));

  document.querySelectorAll('.rubric-select').forEach((sel) => {
    sel.addEventListener('change', () => {
      let sum = 0;
      document.querySelectorAll('.rubric-select').forEach((x) => { sum += Number(x.value); });
      const preview = document.getElementById('rubric-preview-score');
      if (preview) preview.textContent = `${((sum / 24) * 10).toFixed(2)} / 10`;
    });
  });

  document.getElementById('grade-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.isMobileReadOnly) return;
    const rubric = {};
    document.querySelectorAll('.rubric-select').forEach((x) => { rubric[x.name] = Number(x.value); });
    const feedback = document.getElementById('lec-feedback').value;
    try {
      const res = await api(`/api/lessons/${state.currentLesson.id}/grade`, {
        method: 'PUT',
        body: JSON.stringify({ rubric, lecturer_feedback: feedback })
      });
      state.currentLesson.rubric = res.rubric;
      state.currentLesson.total_score = res.total_score;
      state.currentLesson.lecturer_feedback = feedback;
      state.currentLesson.status = 'graded';
      const list = await api('/api/lessons');
      state.lessons = list.lessons || [];
      await loadAnalyticsSummary();
      state.animScope = 'none';
      render();
      showToast(`Đã lưu điểm (${res.total_score}/10).`, 'ok');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function bindAdminEvents() {
  document.getElementById('admin-user-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.isMobileReadOnly) return;
    try {
      await api('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username: document.getElementById('au-user').value.trim(),
          password: document.getElementById('au-pass').value,
          role: document.getElementById('au-role').value,
          anon_code: document.getElementById('au-anon').value.trim(),
          class_code: document.getElementById('au-class').value.trim() || null
        })
      });
      await loadAdminData();
      state.animScope = 'none';
      render();
      showToast('Đã tạo tài khoản mới.', 'ok');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btn-save-config')?.addEventListener('click', async () => {
    if (state.isMobileReadOnly) return;
    try {
      const rag = JSON.parse(document.getElementById('cfg-rag').value);
      const prompts = JSON.parse(document.getElementById('cfg-prompts').value);
      await api('/api/admin/config', { method: 'PUT', body: JSON.stringify({ rag, prompts }) });
      await loadAdminData();
      state.animScope = 'none';
      render();
      showToast('Đã lưu cấu hình.', 'ok');
    } catch (err) {
      showToast(`JSON không hợp lệ hoặc lỗi lưu: ${err.message}`, 'error');
    }
  });

  document.getElementById('btn-purge-retention')?.addEventListener('click', async () => {
    if (state.isMobileReadOnly) return;
    try {
      const res = await api('/api/admin/retention/purge', { method: 'POST' });
      await loadAdminData();
      await loadAnalyticsSummary();
      state.animScope = 'none';
      render();
      const d = res.deleted || {};
      showToast(`Đã xóa dữ liệu quá hạn (${d.lessons || 0} bài, ${d.ai_interactions || 0} AI).`, 'ok');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function render() {
  if (!state.user) return renderLogin();
  if (state.user.role === 'admin') return renderAdminWorkspace();
  if (state.user.role === 'lecturer') return renderLecturerWorkspace();
  return renderStudentWorkspace();
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.showGuideModal) {
      state.showGuideModal = false;
      state.animScope = 'none';
      render();
    } else if (state.sidebarOpen) {
      setSidebarOpen(false);
    }
  }
});

window.addEventListener('resize', () => animatePillSliders({ instant: true }));

mobileMq.addEventListener('change', (e) => {
  state.isMobileReadOnly = e.matches;
  if (state.user) {
    state.animScope = 'none';
    render();
  }
});

bootstrap();

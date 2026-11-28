import { createSeedData } from './seed.js';
import { generateId } from './utils.js';

const STORAGE_KEY = 'qnu_thesis_db_v1';
const SESSION_KEY = 'qnu_thesis_session_v1';

let state = null;
const listeners = new Set();

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.schemaVersion === 1) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Không thể đọc dữ liệu LocalStorage, khởi tạo dữ liệu mẫu mới.', err);
  }
  const seeded = createSeedData();
  saveToStorage(seeded);
  return seeded;
}

function saveToStorage(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error('Lỗi lưu LocalStorage:', err);
  }
}

export function getState() {
  if (!state) {
    state = loadFromStorage();
  }
  return state;
}

export function mutateState(updater) {
  const current = getState();
  const next = updater(current) || current;
  state = next;
  saveToStorage(state);
  listeners.forEach((cb) => cb(state));
  return state;
}

export function subscribe(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function resetDemoData() {
  const seeded = createSeedData();
  state = seeded;
  saveToStorage(seeded);
  sessionStorage.removeItem(SESSION_KEY);
  listeners.forEach((cb) => cb(state));
  return seeded;
}

export function getSessionUserId() {
  try {
    return sessionStorage.getItem(SESSION_KEY) || null;
  } catch {
    return null;
  }
}

export function setSessionUserId(userId) {
  try {
    if (userId) {
      sessionStorage.setItem(SESSION_KEY, userId);
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch (err) {
    console.error('Lỗi SessionStorage:', err);
  }
}

export function pushNotification(db, { userId, title, message, link = '#/home' }) {
  if (!userId) return;
  db.notifications.unshift({
    id: generateId('NTF'),
    userId,
    title,
    message,
    read: false,
    createdAt: new Date().toISOString(),
    link,
  });
}

export function pushAuditLog(db, { actorId, actorName, action, targetId = '', detail = '' }) {
  db.auditLogs.unshift({
    id: generateId('AUD'),
    timestamp: new Date().toISOString(),
    actorId,
    actorName,
    action,
    targetId,
    detail,
  });
}


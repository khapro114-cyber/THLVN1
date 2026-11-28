import { getState, getSessionUserId, setSessionUserId, mutateState, pushAuditLog } from './store.js';

const QNU_DOMAINS = ['@student.qnu.edu.vn', '@qnu.edu.vn'];

export function isValidQnuEmail(email) {
  if (!email) return false;
  const trimmed = String(email).trim().toLowerCase();
  const basicFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  if (!basicFormat) return false;
  return QNU_DOMAINS.some((domain) => trimmed.endsWith(domain));
}

export function getCurrentUser() {
  const userId = getSessionUserId();
  if (!userId) return null;
  const db = getState();
  const user = db.users.find((u) => u.id === userId);
  if (!user || user.status === 'locked') {
    setSessionUserId(null);
    return null;
  }
  return user;
}

export function getCurrentStudentProfile() {
  const user = getCurrentUser();
  if (!user || user.role !== 'student') return null;
  return getState().students.find((s) => s.userId === user.id) || null;
}

export function getCurrentLecturerProfile() {
  const user = getCurrentUser();
  if (!user || user.role !== 'lecturer') return null;
  return getState().lecturers.find((l) => l.userId === user.id) || null;
}

export function loginWithCredentials(email, password) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!isValidQnuEmail(normalizedEmail)) {
    return {
      ok: false,
      error: 'Email không hợp lệ. Vui lòng sử dụng email trường (@student.qnu.edu.vn hoặc @qnu.edu.vn).',
    };
  }
  if (!password) {
    return { ok: false, error: 'Vui lòng nhập mật khẩu.' };
  }
  const db = getState();
  const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user) {
    return {
      ok: false,
      error: 'Tài khoản chưa được cấp quyền trên hệ thống. Vui lòng liên hệ Giáo vụ Khoa.',
    };
  }
  if (user.status === 'locked') {
    return {
      ok: false,
      error: 'Tài khoản đã bị khóa. Vui lòng liên hệ Giáo vụ Khoa để được hỗ trợ.',
    };
  }
  if (user.passwordDemo !== password) {
    return { ok: false, error: 'Mật khẩu không chính xác.' };
  }

  // Role is strictly derived from Admin-managed user record, never from email domain alone
  setSessionUserId(user.id);
  mutateState((draft) => {
    pushAuditLog(draft, {
      actorId: user.id,
      actorName: user.fullName,
      action: 'Đăng nhập hệ thống',
      targetId: user.role,
      detail: `Đăng nhập thành công với vai trò ${getRoleLabel(user.role)}.`,
    });
  });

  return { ok: true, user };
}

export function logout() {
  setSessionUserId(null);
}

export function getRoleLabel(role) {
  switch (role) {
    case 'student':
      return 'Sinh viên';
    case 'lecturer':
      return 'Giảng viên';
    case 'admin':
      return 'Admin (Giáo vụ Khoa)';
    default:
      return 'Khách';
  }
}

export function hasRole(allowedRoles) {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  const user = getCurrentUser();
  if (!user) return false;
  return allowedRoles.includes(user.role);
}


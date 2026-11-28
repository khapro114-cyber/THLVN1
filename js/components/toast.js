import { escapeHtml } from '../core/utils.js';

export function showToast(message, type = 'info', duration = 3800) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'status');

  const titleMap = {
    success: 'Thành công',
    warning: 'Cảnh báo',
    danger: 'Lỗi',
    info: 'Thông báo',
  };

  toast.innerHTML = `
    <div>
      <div class="font-bold text-sm">${escapeHtml(titleMap[type] || 'Thông báo')}</div>
      <div class="text-sm text-secondary mt-1">${escapeHtml(message)}</div>
    </div>
    <button type="button" class="btn btn-ghost btn-sm" aria-label="Đóng thông báo">&times;</button>
  `;

  const closeBtn = toast.querySelector('button');
  const remove = () => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  };
  closeBtn.addEventListener('click', remove);
  root.appendChild(toast);

  if (duration > 0) {
    setTimeout(remove, duration);
  }
}


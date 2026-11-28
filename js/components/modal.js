import { escapeHtml } from '../core/utils.js';

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.classList.remove('open');
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = '';
}

export function openModal({ title, bodyHtml, footerHtml = '', size = 'md', onMount = null }) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  const sizeClass = size === 'lg' ? 'modal-lg' : '';
  root.innerHTML = `
    <div class="modal-dialog ${sizeClass}" role="dialog" aria-modal="true" aria-labelledby="modal-title-text">
      <div class="modal-header">
        <h3 id="modal-title-text" class="mb-0">${escapeHtml(title)}</h3>
        <button type="button" class="btn btn-ghost btn-sm" data-modal-close aria-label="Đóng">&times;</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div>
  `;

  root.classList.add('open');
  root.setAttribute('aria-hidden', 'false');

  root.querySelectorAll('[data-modal-close]').forEach((btn) => {
    btn.addEventListener('click', closeModal);
  });

  root.onclick = (e) => {
    if (e.target === root) closeModal();
  };

  if (typeof onMount === 'function') {
    onMount(root, closeModal);
  }
}

export function confirmModal({ title, message, confirmText = 'Xác nhận', confirmVariant = 'btn-primary', onConfirm }) {
  openModal({
    title,
    bodyHtml: `<p class="mb-0 text-secondary">${escapeHtml(message)}</p>`,
    footerHtml: `
      <button type="button" class="btn btn-secondary" data-modal-close>Hủy</button>
      <button type="button" class="btn ${confirmVariant}" id="modal-confirm-btn">${escapeHtml(confirmText)}</button>
    `,
    onMount: (root) => {
      const btn = root.querySelector('#modal-confirm-btn');
      btn.addEventListener('click', () => {
        closeModal();
        if (typeof onConfirm === 'function') onConfirm();
      });
    },
  });
}


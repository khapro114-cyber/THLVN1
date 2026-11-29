import { getState } from '../core/store.js';
import { navigate } from '../core/router.js';
import { escapeHtml, normalizeVi } from '../core/utils.js';
import {
  getActivePeriod,
  isWithinRegistrationWindow,
  getThesisDisplayMeta,
} from '../services/thesisService.js';

const viewState = {
  keyword: '',
  lecturerId: 'ALL',
  field: 'ALL',
  capacity: 'ALL', // ALL | available | full
  page: 1,
  pageSize: 6,
};

export function renderThesisBankView(container) {
  const db = getState();
  const activePeriod = getActivePeriod(db);
  const windowOpen = isWithinRegistrationWindow(activePeriod);

  // Thesis Bank strictly displays Faculty-approved theses in the active period
  const approvedTheses = db.theses.filter(
    (t) => t.registrationPeriodId === activePeriod?.id && t.status === 'approved'
  );

  const fields = [...new Set(approvedTheses.map((t) => t.field))];
  const lecturers = db.lecturers.map((l) => {
    const u = db.users.find((usr) => usr.id === l.userId);
    return { lecturerId: l.lecturerId, fullName: u?.fullName || l.lecturerId };
  });

  const kwNorm = normalizeVi(viewState.keyword);
  const filtered = approvedTheses.filter((t) => {
    if (kwNorm) {
      const hay = normalizeVi(`${t.id} ${t.title} ${t.field} ${(t.keywords || []).join(' ')}`);
      if (!hay.includes(kwNorm)) return false;
    }
    if (viewState.lecturerId !== 'ALL' && t.lecturerId !== viewState.lecturerId) return false;
    if (viewState.field !== 'ALL' && t.field !== viewState.field) return false;
    const remaining = Math.max(0, t.maxStudents - (t.registeredStudents || []).length);
    if (viewState.capacity === 'available' && remaining <= 0) return false;
    if (viewState.capacity === 'full' && remaining > 0) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / viewState.pageSize));
  if (viewState.page > totalPages) viewState.page = totalPages;
  const start = (viewState.page - 1) * viewState.pageSize;
  const pageItems = filtered.slice(start, start + viewState.pageSize);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Ngân hàng đề tài Khóa luận (${escapeHtml(activePeriod?.name || '')})</h2>
        <p>Chỉ hiển thị các đề tài đã được Ban chủ nhiệm Khoa phê duyệt công nhận. Tổng số: <strong>${approvedTheses.length}</strong> đề tài.</p>
      </div>
      <span class="badge ${windowOpen ? 'badge-success' : 'badge-warning'}">
        ${windowOpen ? 'Cổng đăng ký đang mở' : 'Ngoài thời gian mở đăng ký'}
      </span>
    </div>

    <div class="card mb-4">
      <div class="grid grid-4" style="align-items:end;">
        <div class="form-group mb-0">
          <label class="form-label" for="tb-search">Tìm theo tên / mã đề tài</label>
          <input id="tb-search" type="text" class="form-control" value="${escapeHtml(viewState.keyword)}" placeholder="VD: RAG, DT-001, Microservices..." />
        </div>
        <div class="form-group mb-0">
          <label class="form-label" for="tb-lecturer">Giảng viên hướng dẫn</label>
          <select id="tb-lecturer" class="form-control">
            <option value="ALL">Tất cả giảng viên</option>
            ${lecturers
              .map(
                (l) => `<option value="${l.lecturerId}" ${viewState.lecturerId === l.lecturerId ? 'selected' : ''}>${escapeHtml(l.fullName)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-group mb-0">
          <label class="form-label" for="tb-field">Lĩnh vực nghiên cứu</label>
          <select id="tb-field" class="form-control">
            <option value="ALL">Tất cả lĩnh vực</option>
            ${fields
              .map((f) => `<option value="${escapeHtml(f)}" ${viewState.field === f ? 'selected' : ''}>${escapeHtml(f)}</option>`)
              .join('')}
          </select>
        </div>
        <div class="form-group mb-0">
          <label class="form-label" for="tb-capacity">Trạng thái chỉ tiêu</label>
            <select id="tb-capacity" class="form-control">
              <option value="ALL" ${viewState.capacity === 'ALL' ? 'selected' : ''}>Tất cả</option>
              <option value="available" ${viewState.capacity === 'available' ? 'selected' : ''}>Còn chỗ</option>
              <option value="full" ${viewState.capacity === 'full' ? 'selected' : ''}>Đã đủ chỗ</option>
            </select>
          </div>
        </div>
      </div>
      <div class="flex gap-2 mt-3">
        <button type="button" class="btn btn-primary" id="tb-apply-btn">
          Áp dụng bộ lọc
        </button>
        
        <button type="button" class="btn btn-secondary" id="tb-reset-btn">
        Đặt lại
        </button>
      </div>
    </div>

    ${
      pageItems.length
        ? `
      <div class="grid grid-2">
        ${pageItems
          .map((t) => {
            const meta = getThesisDisplayMeta(t, db);
            const accepted = (t.registeredStudents || []).length;
            return `
              <article class="card flex flex-col justify-between">
                <div>
                  <div class="flex justify-between items-center gap-2 flex-wrap mb-2">
                    <span class="mono font-bold text-primary">${escapeHtml(t.id)}</span>
                    <span class="badge ${meta.effective.badge}">${escapeHtml(meta.effective.label)}</span>
                  </div>
                  <h3 class="mb-2">${escapeHtml(t.title)}</h3>
                  <div class="text-sm text-secondary mb-2">
                    GVHD: <strong>${escapeHtml(meta.lecturerName)}</strong> • Lĩnh vực: <strong>${escapeHtml(t.field)}</strong>
                  </div>
                  <p class="text-sm text-secondary mb-3">${escapeHtml(t.description)}</p>
                  <div class="tag-list mb-3">
                    ${(t.requiredSkills || []).map((s) => `<span class="tag">${escapeHtml(s)}</span>`).join('')}
                  </div>
                </div>
                <div class="flex justify-between items-center pt-3" style="border-top:1px solid var(--color-border);">
                  <span class="text-sm font-semibold">
                    Chỉ tiêu: ${accepted}/${t.maxStudents} SV (Còn ${meta.effective.remainingSlots} chỗ)
                  </span>
                  <button type="button" class="btn btn-primary btn-sm" data-view-thesis="${t.id}">Xem chi tiết</button>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `
        : `<div class="empty-state">Không tìm thấy đề tài nào phù hợp với tiêu chí tìm kiếm hiện tại.</div>`
    }

    <div class="pagination">
      <span class="text-sm text-muted">Hiển thị ${pageItems.length} / ${filtered.length} đề tài (Trang ${viewState.page}/${totalPages})</span>
      <div class="flex gap-2">
        <button type="button" class="btn btn-secondary btn-sm" id="tb-prev" ${viewState.page <= 1 ? 'disabled' : ''}>Trang trước</button>
        <button type="button" class="btn btn-secondary btn-sm" id="tb-next" ${viewState.page >= totalPages ? 'disabled' : ''}>Trang tiếp theo</button>
      </div>
    </div>
  `;

  //lưu từ khóa tìm kiếm
  container.querySelector('#tb-search').addEventListener('input', (e) => {
    viewState.keyword = e.target.value;
  });
//lưu giảng viên đc chọn
  container.querySelector('#tb-lecturer').addEventListener('change', (e) => {
    viewState.lecturerId = e.target.value;
  });
//lưu lĩnh vực nghiên cứu
  container.querySelector('#tb-field').addEventListener('change', (e) => {
    viewState.field = e.target.value;
  });
//lưu trạng thái 
  container.querySelector('#tb-capacity').addEventListener('change', (e) => {
    viewState.capacity = e.target.value;
  });
//nhấn nút áp dụng bộ lọc
  container.querySelector('#tb-apply-btn').addEventListener('click', () => {
    viewState.page = 1;
    renderThesisBankView(container);
  });
//nhấn nút đặt lại
  container.querySelector('#tb-reset-btn').addEventListener('click', () => {
    viewState.keyword = '';
    viewState.lecturerId = 'ALL';
    viewState.field = 'ALL';
    viewState.capacity = 'ALL';
    viewState.page = 1;
    renderThesisBankView(container);
  });
// chuyển trang trc
  container.querySelector('#tb-prev').addEventListener('click', () => {
    if (viewState.page > 1) {
      viewState.page -= 1;
      renderThesisBankView(container);
    }
  });
// chueyenr trang sau
  container.querySelector('#tb-next').addEventListener('click', () => {
    if (viewState.page < totalPages) {
      viewState.page += 1;
      renderThesisBankView(container);
    }
  });
// nhấn nút xem chi tiết
  container.querySelectorAll('[data-view-thesis]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigate('/thesis-detail', { id: btn.getAttribute('data-view-thesis') });
    });
  });
}


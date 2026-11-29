import { getCurrentUser, getCurrentStudentProfile } from '../core/auth.js';
import { getState } from '../core/store.js';
import { navigate } from '../core/router.js';
import { escapeHtml } from '../core/utils.js';
import { getThesisDisplayMeta } from '../services/thesisService.js';
import { getStudentRegistrationEligibility } from '../services/registrationService.js';

export function renderThesisDetailView(container, { params = new URLSearchParams() } = {}) {
  const thesisId = params.get('id');
  const db = getState();
  const thesis = db.theses.find((t) => t.id === thesisId);

  if (!thesis) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Không tìm thấy đề tài</h3>
        <p>Đề tài không tồn tại hoặc đã bị xóa.</p>
        <button type="button" class="btn btn-primary" id="back-bank-btn">Về ngân hàng đề tài</button>
      </div>
    `;
    container.querySelector('#back-bank-btn').onclick = () => navigate('/theses');
    return;
  }

  const user = getCurrentUser();
  const stu = getCurrentStudentProfile();
  const meta = getThesisDisplayMeta(thesis, db);
  const accepted = (thesis.registeredStudents || []).length;

  // Hide pending/draft topics from unauthorized students/guests
  if (thesis.status !== 'approved' && (!user || user.role === 'student')) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Đề tài chưa được công bố</h3>
        <p>Đề tài này đang ở trạng thái chờ xét duyệt của Khoa nên sinh viên chưa thể xem hoặc đăng ký.</p>
        <button type="button" class="btn btn-primary" id="back-bank-btn">Về ngân hàng đề tài</button>
      </div>
    `;
    container.querySelector('#back-bank-btn').onclick = () => navigate('/theses');
    return;
  }

  const eligibility = user?.role === 'student' ? getStudentRegistrationEligibility(stu, thesis, db) : null;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="flex items-center gap-2 flex-wrap mb-1">
          <span class="mono font-bold text-primary">${escapeHtml(thesis.id)}</span>
          <span class="badge ${meta.effective.badge}">${escapeHtml(meta.effective.label)}</span>
          <span class="badge badge-neutral">${escapeHtml(meta.periodName)}</span>
        </div>
        <h2>${escapeHtml(thesis.title)}</h2>
        <p class="text-sm text-secondary mt-2">
          Lĩnh vực nghiên cứu:
          <strong>${escapeHtml(thesis.field || 'Chưa cập nhật')}</strong>
        </p>
      </div>
      <button type="button" class="btn btn-secondary" id="back-bank-btn">Về ngân hàng đề tài</button>
    </div>

    <div class="grid grid-sidebar-right">
      <div class="flex flex-col gap-4">
        <div class="card">
          <h3 class="card-title mb-2">Mô tả &amp; Phạm vi nghiên cứu</h3>
          <p class="text-secondary">${escapeHtml(thesis.description)}</p>

          <h4 class="mt-4 mb-2">Kỹ năng đầu vào / Công nghệ yêu cầu</h4>
          <div class="tag-list">
            ${(thesis.requiredSkills || []).map((s) => `<span class="tag">${escapeHtml(s)}</span>`).join('')}
          </div>

          <h4 class="mt-4 mb-2">Từ khóa chuyên môn</h4>
          <div class="tag-list">
            ${(thesis.keywords || []).map((k) => `<span class="badge badge-primary">${escapeHtml(k)}</span>`).join('')}
          </div>
        </div>

        <div class="card">
          <h3 class="card-title mb-2">Mục tiêu &amp; Sản phẩm dự kiến</h3>
          <p class="text-secondary"><strong>Mục tiêu đầu ra:</strong> ${escapeHtml(thesis.objectives)}</p>
          <p class="text-secondary mb-0"><strong>Sản phẩm dự kiến:</strong> ${escapeHtml(thesis.expectedProducts || 'Báo cáo khóa luận và mã nguồn sản phẩm.')}</p>
        </div>
      </div>

      <div class="flex flex-col gap-4">
        <div class="card">
          <h3 class="card-title mb-3">Giảng viên hướng dẫn</h3>
          <div class="font-bold">${escapeHtml(meta.lecturerName)}</div>
          <div class="text-sm text-secondary">${escapeHtml(meta.lecturerTitle)}</div>
          <div class="text-xs text-muted mt-1">${escapeHtml(meta.lecturer?.department || '')}</div>
          <div class="text-xs text-muted mt-1">SĐT: ${escapeHtml(meta.lecturer?.phone || 'Chưa cập nhật')}</div>
          <div class="mt-3">
            <div class="text-xs font-semibold mb-1">Hướng nghiên cứu:</div>
            <div class="tag-list">
              ${(meta.lecturer?.researchFields || []).map((rf) => `<span class="tag">${escapeHtml(rf)}</span>`).join('')}
            </div>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title mb-2">Tình trạng chỉ tiêu &amp; Đăng ký</h3>
          <div class="text-sm mb-3">
            Đã chấp thuận sơ bộ: <strong>${accepted} / ${thesis.maxStudents} sinh viên</strong> (Còn ${meta.effective.remainingSlots} chỗ)
          </div>

          ${
            !user
              ? `<div class="alert alert-info mb-3"><div class="text-xs">Vui lòng đăng nhập bằng tài khoản Sinh viên QNU để gửi nguyện vọng đăng ký.</div></div>
                 <button type="button" class="btn btn-primary w-full" id="detail-login-btn">Đăng nhập để đăng ký</button>`
              : user.role === 'student'
              ? eligibility.eligible
                ? `<div class="alert alert-success mb-3"><div class="text-xs">Hồ sơ của bạn (${escapeHtml(user.fullName)}) đủ điều kiện gửi nguyện vọng.</div></div>
                   <button type="button" class="btn btn-primary w-full" id="btn-go-register">Đăng ký nguyện vọng</button>`
                : `<div class="alert alert-warning mb-0">
                     <div class="text-xs">
                       ${escapeHtml(eligibility.reason)}
                       ${
                         eligibility.code === 'MISSING_SKILLS'
                           ? '<div class="mt-2"><button type="button" class="btn btn-sm btn-secondary" id="go-profile-fix">Cập nhật kỹ năng ngay</button></div>'
                           : ''
                       }
                     </div>
                   </div>`
              : `<div class="text-xs text-muted">Bạn đang đăng nhập với vai trò ${escapeHtml(user.role)}. Chức năng đăng ký nguyện vọng chỉ áp dụng cho Sinh viên.</div>`
          }
        </div>
      </div>
    </div>
  `;

  container.querySelector('#back-bank-btn').onclick = () => navigate('/theses');
  const loginBtn = container.querySelector('#detail-login-btn');
  if (loginBtn) loginBtn.onclick = () => navigate('/login', { redirect: `/thesis-detail?id=${thesis.id}` });

  const regBtn = container.querySelector('#btn-go-register');
  if (regBtn) regBtn.onclick = () => navigate('/registrations', { thesisId: thesis.id });

  const profBtn = container.querySelector('#go-profile-fix');
  if (profBtn) profBtn.onclick = () => navigate('/profile');
}


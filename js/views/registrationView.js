import { getCurrentUser, getCurrentStudentProfile, getCurrentLecturerProfile } from '../core/auth.js';
import { getState } from '../core/store.js';
import { navigate } from '../core/router.js';
import {
  escapeHtml,
  formatDateTime,
  validateUploadFile,
  readFileAsSmallPreview,
  downloadTextOrDataUrl,
} from '../core/utils.js';
import { getThesisDisplayMeta } from '../services/thesisService.js';
import {
  getStudentRegistrationEligibility,
  submitRegistration,
  reviewRegistrationByLecturer,
} from '../services/registrationService.js';
import { openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

const REG_STATUS_MAP = {
  pending_lecturer: { label: 'Chờ giảng viên duyệt', badge: 'badge-warning' },
  approved_guidance: { label: 'Đã chấp thuận hướng dẫn (Chờ QĐ Khoa)', badge: 'badge-info' },
  assigned_official: { label: 'Được giao chính thức', badge: 'badge-success' },
  rejected_lecturer: { label: 'Giảng viên từ chối', badge: 'badge-danger' },
};

function renderStudentRegistrations(container, user, stu, db, params) {
  const selectedThesisId = params.get('thesisId');
  const thesis = selectedThesisId ? db.theses.find((t) => t.id === selectedThesisId) : null;
  const myRegs = db.registrations.filter((r) => r.studentId === stu.studentId);

  let formSection = '';
  if (thesis) {
    const meta = getThesisDisplayMeta(thesis, db);
    const elig = getStudentRegistrationEligibility(stu, thesis, db);
    const gpaText = stu.gpa !== null && stu.gpa !== undefined ? stu.gpa.toFixed(2) : 'Chưa có dữ liệu';

    formSection = `
      <div class="grid grid-sidebar-right mb-6">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Gửi nguyện vọng đăng ký đề tài</h3>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-back-detail">Quay lại chi tiết</button>
          </div>
          ${
            !elig.eligible
              ? `<div class="alert alert-warning mb-0"><div>${escapeHtml(elig.reason)}</div></div>`
              : `
            <form id="student-register-form">
              <div class="form-group">
                <label class="form-label" for="reg-message">Lời nhắn cho giảng viên <span class="required">*</span></label>
                <textarea id="reg-message" class="form-control" required placeholder="Giới thiệu ngắn gọn về kinh nghiệm, lý do chọn đề tài..."></textarea>
              </div>
              <div class="form-group">
                <label class="form-label" for="reg-idea">Ý tưởng bổ sung / Đề xuất hướng triển khai</label>
                <textarea id="reg-idea" class="form-control" placeholder="Nêu ý tưởng mở rộng hoặc công nghệ dự kiến áp dụng (nếu có)..."></textarea>
              </div>
              <div class="form-group">
                <label class="form-label" for="reg-file">Tệp minh chứng / CV đính kèm (PDF, Word, ZIP)</label>
                <input id="reg-file" type="file" class="form-control" accept=".doc,.docx,.pdf,.zip" />
                <div class="form-hint">Tùy chọn. Chấp nhận .doc, .docx, .pdf, .zip (tối đa 25MB).</div>
              </div>
              <div class="flex justify-end gap-2">
                <button type="button" class="btn btn-secondary" id="btn-cancel-reg">Hủy</button>
                <button type="submit" class="btn btn-primary">Gửi nguyện vọng</button>
              </div>
            </form>
          `
          }
        </div>

        <div class="flex flex-col gap-4">
          <div class="card">
            <h3 class="card-title mb-2">Đề tài lựa chọn</h3>
            <div class="mono font-bold text-primary">${escapeHtml(thesis.id)}</div>
            <div class="font-semibold mt-1">${escapeHtml(thesis.title)}</div>
            <div class="text-sm text-secondary mt-1">GVHD: <strong>${escapeHtml(meta.lecturerName)}</strong></div>
            <div class="mt-2"><span class="badge ${meta.effective.badge}">${escapeHtml(meta.effective.label)}</span></div>
          </div>

          <div class="card">
            <div class="card-header" style="margin-bottom:0.6rem;padding-bottom:0.5rem;">
              <h3 class="card-title">Hồ sơ người đăng ký</h3>
              <button type="button" class="btn btn-ghost btn-sm" id="btn-goto-profile">Sửa hồ sơ</button>
            </div>
            <div class="text-sm"><strong>${escapeHtml(user.fullName)}</strong> (${escapeHtml(stu.studentId)})</div>
            <div class="text-xs text-secondary mt-1">Lớp: ${escapeHtml(stu.className)} • GPA: <strong>${escapeHtml(gpaText)}</strong></div>
            <div class="text-xs text-secondary mt-1">SĐT: ${escapeHtml(stu.phone || 'Chưa cập nhật')}</div>
            <div class="tag-list mt-2">
              ${(stu.skills || []).map((s) => `<span class="tag">${escapeHtml(s)}</span>`).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Đăng ký &amp; Theo dõi nguyện vọng</h2>
        <p>Lưu ý: Giảng viên chấp thuận hướng dẫn chỉ mang tính sơ bộ. Kết quả chính thức căn cứ theo Quyết định do Khoa ban hành.</p>
      </div>
      <button type="button" class="btn btn-primary" id="btn-browse-bank">Tìm đề tài trong Ngân hàng</button>
    </div>

    ${formSection}

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Danh sách nguyện vọng của tôi (${myRegs.length})</h3>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Mã NV</th>
              <th>Đề tài</th>
              <th>Giảng viên</th>
              <th>Thời gian gửi</th>
              <th>Trạng thái</th>
              <th>Phản hồi / Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            ${
              myRegs.length
                ? myRegs
                    .map((r) => {
                      const t = db.theses.find((th) => th.id === r.thesisId);
                      const lec = db.lecturers.find((l) => l.lecturerId === r.lecturerId);
                      const lecUser = lec ? db.users.find((u) => u.id === lec.userId) : null;
                      const st = REG_STATUS_MAP[r.status] || { label: r.status, badge: 'badge-neutral' };
                      const asn = db.assignments.find((a) => a.registrationId === r.id);
                      return `
                        <tr>
                          <td class="mono text-xs">${escapeHtml(r.id)}</td>
                          <td>
                            <div class="font-semibold">${escapeHtml(t?.id || r.thesisId)} — ${escapeHtml(t?.title || '')}</div>
                            <div class="text-xs text-muted mt-1">Lời nhắn: ${escapeHtml(r.message)}</div>
                          </td>
                          <td>${escapeHtml(lecUser?.fullName || r.lecturerId)}</td>
                          <td class="text-xs">${formatDateTime(r.createdAt)}</td>
                          <td><span class="badge ${st.badge}">${escapeHtml(st.label)}</span></td>
                          <td class="text-xs">
                            ${
                              r.status === 'rejected_lecturer'
                                ? `<span class="text-danger">${escapeHtml(r.rejectReason)}</span>`
                                : r.status === 'assigned_official'
                                ? `<span class="text-success font-semibold">QĐ: ${escapeHtml(asn?.decisionNumber || '')}</span>`
                                : r.status === 'approved_guidance'
                                ? 'Đang chờ Giáo vụ tổng hợp trình Khoa ra quyết định.'
                                : 'Đang chờ giảng viên xem xét.'
                            }
                          </td>
                        </tr>
                      `;
                    })
                    .join('')
                : '<tr><td colspan="6" class="text-center text-muted">Bạn chưa gửi nguyện vọng đăng ký đề tài nào.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#btn-browse-bank').onclick = () => navigate('/theses');
  const backBtn = container.querySelector('#btn-back-detail');
  if (backBtn && thesis) backBtn.onclick = () => navigate('/thesis-detail', { id: thesis.id });
  const cancelBtn = container.querySelector('#btn-cancel-reg');
  if (cancelBtn && thesis) cancelBtn.onclick = () => navigate('/thesis-detail', { id: thesis.id });
  const profBtn = container.querySelector('#btn-goto-profile');
  if (profBtn) profBtn.onclick = () => navigate('/profile');

  const regForm = container.querySelector('#student-register-form');
  if (regForm && thesis) {
    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const message = container.querySelector('#reg-message').value;
      const additionalIdea = container.querySelector('#reg-idea').value;
      const fileInput = container.querySelector('#reg-file');
      const file = fileInput?.files?.[0] || null;

      let attachmentName = '';
      let attachmentDataUrl = null;
      if (file) {
        const check = validateUploadFile(file);
        if (!check.valid) {
          showToast(check.message, 'danger');
          return;
        }
        attachmentName = file.name;
        attachmentDataUrl = await readFileAsSmallPreview(file);
      }

      const res = submitRegistration({
        student: stu,
        thesisId: thesis.id,
        message,
        additionalIdea,
        attachmentName,
        attachmentDataUrl,
        actor: user,
      });
      if (!res.ok) {
        showToast(res.error, 'danger');
        return;
      }
      showToast('Đã gửi nguyện vọng đăng ký thành công!', 'success');
      navigate('/registrations');
    });
  }
}

let lecturerFilterThesisId = 'ALL';
let selectedRegId = null;

function renderLecturerReviews(container, user, lec, db) {
  const myTheses = db.theses.filter((t) => t.lecturerId === lec.lecturerId && t.status === 'approved');
  const myRegs = db.registrations.filter(
    (r) =>
      r.lecturerId === lec.lecturerId &&
      (lecturerFilterThesisId === 'ALL' || r.thesisId === lecturerFilterThesisId)
  );

  if (!selectedRegId || !myRegs.some((r) => r.id === selectedRegId)) {
    selectedRegId = myRegs.find((r) => r.status === 'pending_lecturer')?.id || myRegs[0]?.id || null;
  }

  const activeReg = myRegs.find((r) => r.id === selectedRegId) || null;
  const activeStu = activeReg ? db.students.find((s) => s.studentId === activeReg.studentId) : null;
  const activeStuUser = activeStu ? db.users.find((u) => u.id === activeStu.userId) : null;
  const activeThesis = activeReg ? db.theses.find((t) => t.id === activeReg.thesisId) : null;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Xét duyệt sinh viên đăng ký đề tài</h2>
        <p>Xem hồ sơ GPA, kỹ năng chuyên môn, lời nhắn và chọn Chấp thuận sơ bộ hoặc Từ chối có lý do.</p>
      </div>
      <div class="form-group mb-0" style="min-width:260px;">
        <select id="lec-filter-thesis" class="form-control">
          <option value="ALL">Tất cả đề tài của tôi (${db.registrations.filter((r) => r.lecturerId === lec.lecturerId).length} hồ sơ)</option>
          ${myTheses
            .map(
              (t) => `<option value="${t.id}" ${lecturerFilterThesisId === t.id ? 'selected' : ''}>${escapeHtml(t.id)} — ${escapeHtml(t.title.slice(0, 48))}...</option>`
            )
            .join('')}
        </select>
      </div>
    </div>

    <div class="grid grid-sidebar-right">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Hồ sơ ứng tuyển (${myRegs.length})</h3>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Sinh viên</th>
                <th>Đề tài</th>
                <th>GPA</th>
                <th>Kỹ năng</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              ${
                myRegs.length
                  ? myRegs
                      .map((r) => {
                        const s = db.students.find((st) => st.studentId === r.studentId);
                        const su = s ? db.users.find((u) => u.id === s.userId) : null;
                        const st = REG_STATUS_MAP[r.status] || { label: r.status, badge: 'badge-neutral' };
                        return `
                          <tr class="${r.id === selectedRegId ? 'selected-row' : ''}" style="cursor:pointer;" data-select-reg="${r.id}">
                            <td>
                              <div class="font-semibold">${escapeHtml(su?.fullName || r.studentId)}</div>
                              <div class="text-xs mono text-muted">${escapeHtml(r.studentId)}</div>
                            </td>
                            <td class="mono font-semibold">${escapeHtml(r.thesisId)}</td>
                            <td>${s?.gpa !== null && s?.gpa !== undefined ? s.gpa.toFixed(2) : 'Chưa có'}</td>
                            <td class="text-xs">${escapeHtml((s?.skills || []).slice(0, 3).join(', '))}</td>
                            <td><span class="badge ${st.badge}">${escapeHtml(st.label)}</span></td>
                          </tr>
                        `;
                      })
                      .join('')
                  : '<tr><td colspan="5" class="text-center text-muted">Chưa có sinh viên nào đăng ký đề tài của bạn.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Chi tiết hồ sơ sinh viên</h3>
        </div>
        ${
          activeReg && activeStu
            ? `
          <div class="mb-3">
            <div class="flex justify-between items-center gap-2">
              <span class="mono text-xs text-muted">Mã NV: ${escapeHtml(activeReg.id)}</span>
              <span class="badge ${REG_STATUS_MAP[activeReg.status]?.badge || 'badge-neutral'}">${escapeHtml(REG_STATUS_MAP[activeReg.status]?.label || activeReg.status)}</span>
            </div>
            <h4 class="mt-2 mb-1">${escapeHtml(activeStuUser?.fullName || '')} (${escapeHtml(activeStu.studentId)})</h4>
            <div class="text-xs text-secondary">Lớp: ${escapeHtml(activeStu.className)} • GPA: <strong>${activeStu.gpa !== null && activeStu.gpa !== undefined ? activeStu.gpa.toFixed(2) : 'Chưa có dữ liệu'}</strong></div>
            <div class="text-xs text-secondary">Email: ${escapeHtml(activeStuUser?.email || '')} • SĐT: ${escapeHtml(activeStu.phone || 'Chưa có')}</div>
          </div>

          <div class="mb-3">
            <div class="text-xs font-semibold mb-1">Kỹ năng chuyên môn:</div>
            <div class="tag-list">
              ${(activeStu.skills || []).map((sk) => `<span class="tag">${escapeHtml(sk)}</span>`).join('')}
            </div>
          </div>

          <div class="comment-item">
            <div class="text-xs font-semibold">Đề tài ứng tuyển: ${escapeHtml(activeThesis?.id || '')}</div>
            <div class="text-xs text-secondary mt-1">${escapeHtml(activeThesis?.title || '')}</div>
            <div class="text-xs text-muted mt-1">Chỉ tiêu đã nhận: ${(activeThesis?.registeredStudents || []).length}/${activeThesis?.maxStudents || 1}</div>
          </div>

          <div class="comment-item">
            <div class="text-xs font-semibold">Lời nhắn sinh viên:</div>
            <div class="text-sm mt-1">${escapeHtml(activeReg.message)}</div>
            ${
              activeReg.additionalIdea
                ? `<div class="text-xs font-semibold mt-2">Ý tưởng bổ sung:</div><div class="text-sm mt-1">${escapeHtml(activeReg.additionalIdea)}</div>`
                : ''
            }
            ${
              activeReg.attachmentName
                ? `<div class="mt-2"><button type="button" class="btn btn-soft btn-sm" id="btn-dl-reg-attach">Tải minh chứng: ${escapeHtml(activeReg.attachmentName)}</button></div>`
                : ''
            }
          </div>

          ${
            activeReg.status === 'pending_lecturer'
              ? `
            <div class="flex gap-2 mt-3">
              <button type="button" class="btn btn-success w-full" id="btn-approve-reg">Chấp thuận sơ bộ</button>
              <button type="button" class="btn btn-danger w-full" id="btn-reject-reg">Từ chối có lý do</button>
            </div>
          `
              : activeReg.status === 'rejected_lecturer'
              ? `<div class="alert alert-danger mt-2 mb-0"><div class="text-xs"><strong>Lý do từ chối:</strong> ${escapeHtml(activeReg.rejectReason)}</div></div>`
              : `<div class="alert alert-info mt-2 mb-0"><div class="text-xs">Hồ sơ đã được chấp thuận hướng dẫn sơ bộ. Giáo vụ Khoa sẽ tổng hợp để trình Khoa ra quyết định chính thức.</div></div>`
          }
        `
            : '<p class="text-muted text-sm mb-0">Chọn một dòng bên trái để xem chi tiết hồ sơ ứng tuyển.</p>'
        }
      </div>
    </div>
  `;

  container.querySelector('#lec-filter-thesis').addEventListener('change', (e) => {
    lecturerFilterThesisId = e.target.value;
    renderLecturerReviews(container, user, lec, getState());
  });

  container.querySelectorAll('[data-select-reg]').forEach((row) => {
    row.addEventListener('click', () => {
      selectedRegId = row.getAttribute('data-select-reg');
      renderLecturerReviews(container, user, lec, getState());
    });
  });

  const dlAttach = container.querySelector('#btn-dl-reg-attach');
  if (dlAttach && activeReg) {
    dlAttach.onclick = () => {
      downloadTextOrDataUrl(
        activeReg.attachmentName,
        activeReg.attachmentDataUrl,
        `Tệp đính kèm nguyện vọng ${activeReg.id} của SV ${activeReg.studentId}`
      );
    };
  }

  const approveBtn = container.querySelector('#btn-approve-reg');
  if (approveBtn && activeReg) {
    approveBtn.onclick = () => {
      const res = reviewRegistrationByLecturer({
        registrationId: activeReg.id,
        decision: 'approve',
        lecturer: lec,
        actor: user,
      });
      if (!res.ok) {
        showToast(res.error, 'danger');
        return;
      }
      showToast('Đã chấp thuận hướng dẫn sơ bộ và trừ 1 chỉ tiêu đề tài.', 'success');
      renderLecturerReviews(container, user, lec, getState());
    };
  }

  const rejectBtn = container.querySelector('#btn-reject-reg');
  if (rejectBtn && activeReg) {
    rejectBtn.onclick = () => {
      openModal({
        title: `Từ chối nguyện vọng — ${activeStuUser?.fullName || activeReg.studentId}`,
        bodyHtml: `
          <form id="reject-reg-form">
            <div class="form-group mb-0">
              <label class="form-label">Lý do từ chối <span class="required">*</span></label>
              <textarea class="form-control" name="reason" required placeholder="VD: Đề tài yêu cầu nền tảng Python/ML vững hơn hoặc nhóm đã ưu tiên ứng viên phù hợp định hướng..."></textarea>
            </div>
          </form>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary" data-modal-close>Quay lại</button>
          <button type="submit" form="reject-reg-form" class="btn btn-danger">Xác nhận từ chối</button>
        `,
        onMount: (root, close) => {
          root.querySelector('#reject-reg-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const reason = String(new FormData(e.target).get('reason') || '');
            const res = reviewRegistrationByLecturer({
              registrationId: activeReg.id,
              decision: 'reject',
              rejectReason: reason,
              lecturer: lec,
              actor: user,
            });
            if (!res.ok) {
              showToast(res.error, 'danger');
              return;
            }
            close();
            showToast('Đã gửi phản hồi từ chối cho sinh viên.', 'info');
            renderLecturerReviews(container, user, lec, getState());
          });
        },
      });
    };
  }
}

export function renderRegistrationView(container, { params = new URLSearchParams() } = {}) {
  const user = getCurrentUser();
  const db = getState();
  if (!user) return;

  if (user.role === 'student') {
    const stu = getCurrentStudentProfile();
    if (stu) renderStudentRegistrations(container, user, stu, db, params);
    return;
  }

  if (user.role === 'lecturer') {
    const lec = getCurrentLecturerProfile();
    if (lec) renderLecturerReviews(container, user, lec, db);
    return;
  }

  // Admin redirect info
  container.innerHTML = `
    <div class="card">
      <h3 class="mb-2">Tổng hợp đăng ký thuộc phạm vi Giáo vụ Khoa</h3>
      <p class="text-secondary">Vui lòng truy cập chức năng <strong>Giao đề tài chính thức</strong> để tổng hợp và xác nhận quyết định của Khoa.</p>
      <button type="button" class="btn btn-primary" id="go-admin-asn">Mở màn hình Giao đề tài chính thức</button>
    </div>
  `;
  container.querySelector('#go-admin-asn').onclick = () => navigate('/admin-assignments');
}


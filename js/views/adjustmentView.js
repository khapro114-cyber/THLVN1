import { getCurrentUser, getCurrentStudentProfile, getCurrentLecturerProfile } from '../core/auth.js';
import { getState } from '../core/store.js';
import {
  escapeHtml,
  formatDateTime,
  validateUploadFile,
  readFileAsSmallPreview,
  downloadTextOrDataUrl,
} from '../core/utils.js';
import {
  submitAdjustmentRequest,
  processAdjustmentByAdmin,
  withdrawAdjustment,
} from '../services/adjustmentService.js';
import { showToast } from '../components/toast.js';

const ADJ_STATUS_MAP = {
  pending_faculty: { label: 'Chờ Khoa xem xét', badge: 'badge-warning' },
  approved: { label: 'Đã phê duyệt', badge: 'badge-info' },
  updated: { label: 'Đã cập nhật theo QĐ', badge: 'badge-success' },
  rejected: { label: 'Từ chối', badge: 'badge-danger' },
  withdrawn: { label: 'Đã rút', badge: 'badge-neutral' },
};

const filterState = {
  status: 'ALL',
  keyword: '',
};
let selectedAdjId = null;

export function renderAdjustmentView(container) {
  const user = getCurrentUser();
  const db = getState();
  if (!user) return;

  const isAdmin = user.role === 'admin';
  const stu = getCurrentStudentProfile();
  const lec = getCurrentLecturerProfile();

  // Official assignments eligible for adjustment request
  const myOfficialAssignments = db.assignments.filter((a) => {
    if (a.status !== 'official') return false;
    if (user.role === 'student') return a.studentId === stu?.studentId;
    if (user.role === 'lecturer') return a.lecturerId === lec?.lecturerId;
    return false;
  });

  // Adjustments visible to current user
  const visibleAdjustments = db.adjustments
    .filter((adj) => {
      if (isAdmin) return true;
      const asn = db.assignments.find((a) => a.id === adj.assignmentId);
      if (!asn) return false;
      if (user.role === 'student') return asn.studentId === stu?.studentId;
      if (user.role === 'lecturer') return asn.lecturerId === lec?.lecturerId;
      return false;
    })
    .filter((adj) => {
      if (filterState.status !== 'ALL' && adj.status !== filterState.status) return false;
      if (filterState.keyword) {
        const kw = filterState.keyword.toLowerCase();
        const asn = db.assignments.find((a) => a.id === adj.assignmentId);
        if (
          !adj.id.toLowerCase().includes(kw) &&
          !(asn?.studentId || '').toLowerCase().includes(kw) &&
          !adj.requesterName.toLowerCase().includes(kw)
        ) {
          return false;
        }
      }
      return true;
    });

  if (!selectedAdjId || !visibleAdjustments.some((a) => a.id === selectedAdjId)) {
    selectedAdjId = visibleAdjustments[0]?.id || null;
  }
  const activeAdj = visibleAdjustments.find((a) => a.id === selectedAdjId) || null;
  const activeAsn = activeAdj ? db.assignments.find((a) => a.id === activeAdj.assignmentId) : null;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Điều chỉnh đề tài &amp; Giảng viên sau phân công</h2>
        <p>Sau khi có Quyết định giao đề tài chính thức, mọi thay đổi tên đề tài hoặc giảng viên hướng dẫn phải gửi đề nghị kèm lý do để Khoa xem xét.</p>
      </div>
    </div>

    ${
      !isAdmin
        ? `
      <div class="card mb-4">
        <div class="card-header">
          <h3 class="card-title">Gửi yêu cầu điều chỉnh (So sánh Trước &amp; Sau)</h3>
        </div>
        ${
          myOfficialAssignments.length
            ? `
          <form id="adj-create-form">
            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label">Phân công chính thức áp dụng <span class="required">*</span></label>
                <select id="adj-asn" class="form-control">
                  ${myOfficialAssignments
                    .map((a) => {
                      const t = db.theses.find((th) => th.id === a.thesisId);
                      const st = db.students.find((s) => s.studentId === a.studentId);
                      const su = st ? db.users.find((u) => u.id === st.userId) : null;
                      return `<option value="${a.id}">${escapeHtml(a.id)} (${escapeHtml(a.decisionNumber)}) — ${escapeHtml(su?.fullName || a.studentId)} — ${escapeHtml(t?.id || '')}</option>`;
                    })
                    .join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Loại yêu cầu điều chỉnh <span class="required">*</span></label>
                <select id="adj-type" class="form-control">
                  <option value="change_title">Đổi tên đề tài khóa luận</option>
                  <option value="change_lecturer">Đổi giảng viên hướng dẫn</option>
                </select>
              </div>
            </div>

            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label">Giá trị hiện tại (Trước điều chỉnh)</label>
                <input id="adj-old-preview" type="text" class="form-control" disabled />
              </div>
              <div class="form-group">
                <label class="form-label">Nội dung đề xuất mới (Sau điều chỉnh) <span class="required">*</span></label>
                <div id="adj-new-container"></div>
              </div>
            </div>

            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label">Lý do điều chỉnh <span class="required">*</span></label>
                <textarea id="adj-reason" class="form-control" required placeholder="Trình bày rõ lý do cần điều chỉnh..."></textarea>
              </div>
              <div class="form-group">
                <label class="form-label">Minh chứng đính kèm (PDF, Word)</label>
                <input id="adj-evidence" type="file" class="form-control" accept=".pdf,.doc,.docx" />
                <div class="form-hint">Đơn xin điều chỉnh có xác nhận trao đổi hoặc tài liệu minh chứng.</div>
              </div>
            </div>

            <div class="flex justify-end">
              <button type="submit" class="btn btn-primary">Gửi yêu cầu để Khoa xem xét</button>
            </div>
          </form>
        `
            : `<p class="text-muted mb-0">Bạn chưa có phân công đề tài chính thức nào nên chưa cần thực hiện quy trình điều chỉnh sau phân công.</p>`
        }
      </div>
    `
        : ''
    }

    <div class="grid grid-sidebar-right">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Hàng đợi &amp; Lịch sử yêu cầu (${visibleAdjustments.length})</h3>
          <div class="flex gap-2 flex-wrap">
            <input id="adj-search" type="text" class="form-control" style="width:170px;" value="${escapeHtml(filterState.keyword)}" placeholder="Tìm mã / MSSV..." />
            <select id="adj-filter-status" class="form-control" style="width:170px;">
              <option value="ALL" ${filterState.status === 'ALL' ? 'selected' : ''}>Tất cả trạng thái</option>
              <option value="pending_faculty" ${filterState.status === 'pending_faculty' ? 'selected' : ''}>Chờ Khoa xem xét</option>
              <option value="approved" ${filterState.status === 'approved' ? 'selected' : ''}>Đã phê duyệt</option>
              <option value="updated" ${filterState.status === 'updated' ? 'selected' : ''}>Đã cập nhật</option>
              <option value="rejected" ${filterState.status === 'rejected' ? 'selected' : ''}>Từ chối</option>
              <option value="withdrawn" ${filterState.status === 'withdrawn' ? 'selected' : ''}>Đã rút</option>
            </select>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã YC</th>
                <th>Người gửi</th>
                <th>Loại điều chỉnh</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              ${
                visibleAdjustments.length
                  ? visibleAdjustments
                      .map((a) => {
                        const st = ADJ_STATUS_MAP[a.status] || { label: a.status, badge: 'badge-neutral' };
                        return `
                          <tr class="${a.id === selectedAdjId ? 'selected-row' : ''}" style="cursor:pointer;" data-select-adj="${a.id}">
                            <td class="mono font-semibold">${escapeHtml(a.id)}</td>
                            <td>
                              <div class="font-semibold">${escapeHtml(a.requesterName)}</div>
                              <div class="text-xs text-muted">${formatDateTime(a.createdAt)}</div>
                            </td>
                            <td class="text-xs">${a.changeType === 'change_title' ? 'Đổi tên đề tài' : 'Đổi giảng viên'}</td>
                            <td><span class="badge ${st.badge}">${escapeHtml(st.label)}</span></td>
                          </tr>
                        `;
                      })
                      .join('')
                  : '<tr><td colspan="4" class="text-center text-muted">Chưa có yêu cầu điều chỉnh nào.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Chi tiết &amp; Timeline xử lý</h3>
        </div>
        ${
          activeAdj
            ? `
          <div class="flex justify-between items-center mb-2">
            <span class="mono font-bold text-primary">${escapeHtml(activeAdj.id)} — ${escapeHtml(activeAsn?.decisionNumber || activeAdj.assignmentId)}</span>
            <span class="badge ${ADJ_STATUS_MAP[activeAdj.status]?.badge || 'badge-neutral'}">${escapeHtml(ADJ_STATUS_MAP[activeAdj.status]?.label || activeAdj.status)}</span>
          </div>

          <div class="comment-item">
            <div class="text-xs text-muted">Trước điều chỉnh:</div>
            <div class="text-sm font-semibold mb-2">${escapeHtml(activeAdj.oldValue)}</div>
            <div class="text-xs text-muted">Đề xuất sau điều chỉnh:</div>
            <div class="text-sm font-semibold text-primary">${escapeHtml(activeAdj.proposedValue)}</div>
          </div>

          <div class="text-sm mb-2"><strong>Lý do:</strong> ${escapeHtml(activeAdj.reason)}</div>
          ${
            activeAdj.evidenceName
              ? `<div class="mb-3"><button type="button" class="btn btn-soft btn-sm" id="btn-dl-adj-ev">Xem minh chứng: ${escapeHtml(activeAdj.evidenceName)}</button></div>`
              : ''
          }
          ${
            activeAdj.decisionDocRef
              ? `<div class="alert alert-success mb-3"><div class="text-xs"><strong>Văn bản Khoa:</strong> ${escapeHtml(activeAdj.decisionDocRef)} (${escapeHtml(activeAdj.decisionDate)})<br/>${escapeHtml(activeAdj.adminNote)}</div></div>`
              : ''
          }

          ${
            !isAdmin && activeAdj.requesterId === user.id && activeAdj.status === 'pending_faculty'
              ? `<button type="button" class="btn btn-secondary btn-sm mb-3" id="btn-withdraw-adj">Rút yêu cầu</button>`
              : ''
          }

          ${
            isAdmin && (activeAdj.status === 'pending_faculty' || activeAdj.status === 'approved')
              ? `
            <form id="admin-adj-form" class="card mb-3" style="background:var(--color-bg);">
              <h4 class="mb-2">Xử lý theo quyết định của Khoa</h4>
              <div class="form-group">
                <label class="form-label">Trạng thái xử lý <span class="required">*</span></label>
                <select id="adm-adj-status" class="form-control">
                  <option value="updated">Đã có QĐ Khoa — Cập nhật thông tin chính thức ngay</option>
                  <option value="approved">Đã phê duyệt chủ trương (Chờ cập nhật)</option>
                  <option value="rejected">Từ chối yêu cầu điều chỉnh</option>
                </select>
              </div>
              <div class="grid grid-2">
                <div class="form-group">
                  <label class="form-label">Số văn bản quyết định</label>
                  <input id="adm-adj-ref" type="text" class="form-control" value="${escapeHtml(activeAdj.decisionDocRef || 'QĐ-142/QĐ-KCNTT')}" />
                </div>
                <div class="form-group">
                  <label class="form-label">Ngày văn bản</label>
                  <input id="adm-adj-date" type="date" class="form-control" value="${escapeHtml(activeAdj.decisionDate || '2026-11-28')}" />
                </div>
              </div>
              <div class="form-group">
                <label class="form-label">Ghi chú kết luận <span class="required">*</span></label>
                <textarea id="adm-adj-note" class="form-control" required placeholder="Ghi rõ nội dung quyết định và cập nhật hệ thống..."></textarea>
              </div>
              <button type="submit" class="btn btn-primary w-full">Lưu &amp; Thông báo các bên</button>
            </form>
          `
              : ''
          }

          <h4 class="mb-2">Timeline Nhật ký xử lý (Audit Log)</h4>
          <ul class="timeline">
            ${(activeAdj.history || [])
              .map(
                (h) => `
              <li class="timeline-item">
                <span class="timeline-dot"></span>
                <div class="text-xs font-bold">${escapeHtml(h.action)}</div>
                <div class="text-xs text-muted">${escapeHtml(h.actorName)} • ${formatDateTime(h.timestamp)}</div>
                <div class="text-xs text-secondary mt-1">${escapeHtml(h.detail)}</div>
              </li>
            `
              )
              .join('')}
          </ul>
        `
            : '<p class="text-muted text-sm mb-0">Chọn một yêu cầu điều chỉnh để xem chi tiết và Timeline.</p>'
        }
      </div>
    </div>
  `;

  // Setup before/after reactive inputs for creation form
  const createForm = container.querySelector('#adj-create-form');
  if (createForm && myOfficialAssignments.length) {
    const asnSelect = container.querySelector('#adj-asn');
    const typeSelect = container.querySelector('#adj-type');
    const oldPreview = container.querySelector('#adj-old-preview');
    const newContainer = container.querySelector('#adj-new-container');

    const syncBeforeAfter = () => {
      const asn = db.assignments.find((a) => a.id === asnSelect.value);
      const thesis = asn ? db.theses.find((t) => t.id === asn.thesisId) : null;
      if (typeSelect.value === 'change_title') {
        oldPreview.value = thesis?.title || '';
        newContainer.innerHTML = `<input id="adj-new-val" type="text" class="form-control" required placeholder="Nhập tên đề tài đề xuất mới..." />`;
      } else {
        const curLec = db.lecturers.find((l) => l.lecturerId === asn?.lecturerId);
        const curLecUser = curLec ? db.users.find((u) => u.id === curLec.userId) : null;
        oldPreview.value = curLecUser ? `${curLec.lecturerId} - ${curLecUser.fullName}` : '';
        newContainer.innerHTML = `
          <select id="adj-new-val" class="form-control" required>
            ${db.lecturers
              .filter((l) => l.lecturerId !== asn?.lecturerId)
              .map((l) => {
                const u = db.users.find((usr) => usr.id === l.userId);
                const val = `${l.lecturerId} - ${u?.fullName || l.lecturerId}`;
                return `<option value="${escapeHtml(val)}">${escapeHtml(val)}</option>`;
              })
              .join('')}
          </select>
        `;
      }
    };

    asnSelect.addEventListener('change', syncBeforeAfter);
    typeSelect.addEventListener('change', syncBeforeAfter);
    syncBeforeAfter();

    createForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fileInput = container.querySelector('#adj-evidence');
      const file = fileInput?.files?.[0] || null;
      let evidenceName = '';
      let evidenceDataUrl = null;
      if (file) {
        const check = validateUploadFile(file, ['.pdf', '.doc', '.docx']);
        if (!check.valid) {
          showToast(check.message, 'danger');
          return;
        }
        evidenceName = file.name;
        evidenceDataUrl = await readFileAsSmallPreview(file);
      }

      const res = submitAdjustmentRequest({
        assignmentId: asnSelect.value,
        changeType: typeSelect.value,
        proposedValue: container.querySelector('#adj-new-val').value,
        reason: container.querySelector('#adj-reason').value,
        evidenceName,
        evidenceDataUrl,
        actor: user,
      });
      if (!res.ok) {
        showToast(res.error, 'danger');
        return;
      }
      selectedAdjId = res.adjustmentId;
      showToast(`Đã gửi yêu cầu điều chỉnh ${res.adjustmentId}.`, 'success');
      renderAdjustmentView(container);
    });
  }

  container.querySelector('#adj-search').addEventListener('input', (e) => {
    filterState.keyword = e.target.value;
    renderAdjustmentView(container);
    const input = container.querySelector('#adj-search');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });

  container.querySelector('#adj-filter-status').addEventListener('change', (e) => {
    filterState.status = e.target.value;
    renderAdjustmentView(container);
  });

  container.querySelectorAll('[data-select-adj]').forEach((row) => {
    row.addEventListener('click', () => {
      selectedAdjId = row.getAttribute('data-select-adj');
      renderAdjustmentView(container);
    });
  });

  const dlEvBtn = container.querySelector('#btn-dl-adj-ev');
  if (dlEvBtn && activeAdj) {
    dlEvBtn.onclick = () => {
      downloadTextOrDataUrl(
        activeAdj.evidenceName,
        activeAdj.evidenceDataUrl,
        `Minh chứng yêu cầu điều chỉnh ${activeAdj.id}`
      );
    };
  }

  const withdrawBtn = container.querySelector('#btn-withdraw-adj');
  if (withdrawBtn && activeAdj) {
    withdrawBtn.onclick = () => {
      const res = withdrawAdjustment({ adjustmentId: activeAdj.id, actor: user });
      if (!res.ok) showToast(res.error, 'danger');
      else showToast('Đã rút yêu cầu điều chỉnh.', 'info');
      renderAdjustmentView(container);
    };
  }

  const admForm = container.querySelector('#admin-adj-form');
  if (admForm && activeAdj) {
    admForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const res = processAdjustmentByAdmin({
        adjustmentId: activeAdj.id,
        nextStatus: container.querySelector('#adm-adj-status').value,
        decisionDocRef: container.querySelector('#adm-adj-ref').value,
        decisionDate: container.querySelector('#adm-adj-date').value,
        adminNote: container.querySelector('#adm-adj-note').value,
        adminUser: user,
      });
      if (!res.ok) {
        showToast(res.error, 'danger');
        return;
      }
      showToast(`Đã cập nhật xử lý yêu cầu ${activeAdj.id} và thông báo cho các bên.`, 'success');
      renderAdjustmentView(container);
    });
  }
}


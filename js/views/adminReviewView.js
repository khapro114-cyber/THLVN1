import { getCurrentUser } from '../core/auth.js';
import { getState } from '../core/store.js';
import { escapeHtml, formatDateTime, validateUploadFile } from '../core/utils.js';
import {
  computeEffectiveThesisStatus,
  checkThesisDuplicates,
  recordFacultyDecision,
  getThesisDisplayMeta,
} from '../services/thesisService.js';
import { showToast } from '../components/toast.js';

const filterState = {
  keyword: '',
  status: 'pending_review',
  lecturerId: 'ALL',
};
let selectedThesisId = null;

export function renderAdminReviewView(container) {
  const user = getCurrentUser();
  const db = getState();
  if (!user || user.role !== 'admin') return;

  const theses = db.theses
    .filter((t) => t.status !== 'draft')
    .filter((t) => {
      if (filterState.status !== 'ALL' && t.status !== filterState.status) return false;
      if (filterState.lecturerId !== 'ALL' && t.lecturerId !== filterState.lecturerId) return false;
      if (filterState.keyword) {
        const kw = filterState.keyword.toLowerCase();
        if (!t.id.toLowerCase().includes(kw) && !t.title.toLowerCase().includes(kw)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(a.submittedAt || a.createdAt) - new Date(b.submittedAt || b.createdAt));

  if (!selectedThesisId || !theses.some((t) => t.id === selectedThesisId)) {
    selectedThesisId = theses[0]?.id || null;
  }

  const activeThesis = theses.find((t) => t.id === selectedThesisId) || null;
  const activeMeta = activeThesis ? getThesisDisplayMeta(activeThesis, db) : null;
  const dupCheck = activeThesis ? checkThesisDuplicates(activeThesis, db, activeThesis.id) : null;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Duyệt đề tài &amp; Rà soát trùng lặp (Giáo vụ Khoa)</h2>
        <p>Ban chủ nhiệm Khoa là người quyết định duyệt đề tài; Admin tổng hợp theo thứ tự gửi, rà soát trùng lặp và ghi nhận kết quả chính thức của Khoa.</p>
      </div>
    </div>

    <div class="card mb-4">
      <div class="grid grid-3">
        <div class="form-group mb-0">
          <label class="form-label" for="ar-search">Tìm mã hoặc tên đề tài</label>
          <input id="ar-search" type="text" class="form-control" value="${escapeHtml(filterState.keyword)}" placeholder="VD: DT-003, PhoBERT..." />
        </div>
        <div class="form-group mb-0">
          <label class="form-label" for="ar-status">Trạng thái hồ sơ</label>
          <select id="ar-status" class="form-control">
            <option value="pending_review" ${filterState.status === 'pending_review' ? 'selected' : ''}>Chờ Khoa duyệt</option>
            <option value="needs_revision" ${filterState.status === 'needs_revision' ? 'selected' : ''}>Yêu cầu sửa</option>
            <option value="approved" ${filterState.status === 'approved' ? 'selected' : ''}>Đã công nhận</option>
            <option value="rejected" ${filterState.status === 'rejected' ? 'selected' : ''}>Từ chối</option>
            <option value="ALL" ${filterState.status === 'ALL' ? 'selected' : ''}>Tất cả trạng thái</option>
          </select>
        </div>
        <div class="form-group mb-0">
          <label class="form-label" for="ar-lec">Giảng viên đề xuất</label>
          <select id="ar-lec" class="form-control">
            <option value="ALL">Tất cả giảng viên</option>
            ${db.lecturers
              .map((l) => {
                const u = db.users.find((usr) => usr.id === l.userId);
                return `<option value="${l.lecturerId}" ${filterState.lecturerId === l.lecturerId ? 'selected' : ''}>${escapeHtml(u?.fullName || l.lecturerId)}</option>`;
              })
              .join('')}
          </select>
        </div>
      </div>
    </div>

    <div class="grid grid-sidebar-right">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Danh sách hồ sơ theo thứ tự gửi (${theses.length})</h3>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Thời điểm gửi</th>
                <th>Giảng viên</th>
                <th>Tên đề tài</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              ${
                theses.length
                  ? theses
                      .map((t) => {
                        const m = getThesisDisplayMeta(t, db);
                        return `
                          <tr class="${t.id === selectedThesisId ? 'selected-row' : ''}" style="cursor:pointer;" data-select-ar="${t.id}">
                            <td class="mono font-semibold">${escapeHtml(t.id)}</td>
                            <td class="text-xs">${formatDateTime(t.submittedAt || t.createdAt)}</td>
                            <td class="text-xs">${escapeHtml(m.lecturerName)}</td>
                            <td>${escapeHtml(t.title)}</td>
                            <td><span class="badge ${m.effective.badge}">${escapeHtml(m.effective.label)}</span></td>
                          </tr>
                        `;
                      })
                      .join('')
                  : '<tr><td colspan="5" class="text-center text-muted">Không có hồ sơ đề tài nào trong bộ lọc hiện tại.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>

      <div>
        ${
          activeThesis && activeMeta
            ? `
          <div class="card mb-4">
            <div class="card-header">
              <div>
                <span class="mono font-bold text-primary">${escapeHtml(activeThesis.id)}</span>
                <span class="badge ${activeMeta.effective.badge} ml-1">${escapeHtml(activeMeta.effective.label)}</span>
              </div>
              <span class="text-xs text-muted">Gửi lúc: ${formatDateTime(activeThesis.submittedAt || activeThesis.createdAt)}</span>
            </div>
            <h3 class="mb-2">${escapeHtml(activeThesis.title)}</h3>
            <div class="text-xs text-secondary mb-2">
              GV: <strong>${escapeHtml(activeMeta.lecturerName)}</strong> • Lĩnh vực: <strong>${escapeHtml(activeThesis.field)}</strong> • Tối đa: <strong>${activeThesis.maxStudents} SV</strong>
            </div>
            <p class="text-sm text-secondary mb-2">${escapeHtml(activeThesis.description)}</p>
            <div class="tag-list mb-3">
              ${(activeThesis.requiredSkills || []).map((s) => `<span class="tag">${escapeHtml(s)}</span>`).join('')}
            </div>

            ${
              activeThesis.differentiationNote
                ? `<div class="alert alert-info mb-3"><div class="text-xs"><strong>Giải trình khác biệt của giảng viên:</strong> ${escapeHtml(activeThesis.differentiationNote)}</div></div>`
                : ''
            }

            <h4 class="mb-2">Đối chiếu hồ sơ tương tự (Lớp 2)</h4>
            ${
              dupCheck.hasWarnings
                ? `
              <div class="table-wrap mb-3">
                <table class="data-table">
                  <thead>
                    <tr><th>Mã</th><th>Đề tài tương đồng</th><th>Đợt</th><th>Tương đồng</th></tr>
                  </thead>
                  <tbody>
                    ${dupCheck.matches
                      .slice(0, 4)
                      .map(
                        (m) => `
                      <tr>
                        <td class="mono text-xs">${escapeHtml(m.thesisId)}</td>
                        <td class="text-xs">${escapeHtml(m.title)}</td>
                        <td class="text-xs">${escapeHtml(m.periodName)}</td>
                        <td><span class="badge ${m.score >= 70 ? 'badge-danger' : 'badge-warning'}">${m.score}%</span></td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>
            `
                : '<p class="text-xs text-success mb-3">Không có đề tài tương đồng cao cần lưu ý.</p>'
            }

            <form id="faculty-decision-form" class="card" style="background:var(--color-bg);">
              <h4 class="mb-2">Ghi nhận kết quả quyết định của Khoa</h4>
              <div class="form-group">
                <label class="form-label">Kết quả Ban chủ nhiệm Khoa <span class="required">*</span></label>
                <select id="fd-decision" class="form-control">
                  <option value="approved">Công nhận (Đưa vào Ngân hàng đề tài)</option>
                  <option value="needs_revision">Yêu cầu sửa (Trả lại giảng viên chỉnh sửa)</option>
                  <option value="rejected">Từ chối (Trùng nội dung / Không đạt yêu cầu)</option>
                </select>
              </div>
              <div class="grid grid-2">
                <div class="form-group">
                  <label class="form-label">Số / Tham chiếu văn bản <span class="required">*</span></label>
                  <input id="fd-ref" type="text" class="form-control" value="${escapeHtml(activeThesis.decisionDocRef || 'TB-130/KCNTT')}" required />
                </div>
                <div class="form-group">
                  <label class="form-label">Ngày quyết định</label>
                  <input id="fd-date" type="date" class="form-control" value="${escapeHtml(activeThesis.decisionDate || '2026-11-28')}" />
                </div>
              </div>
              <div class="form-group">
                <label class="form-label">Đơn vị ban hành</label>
                <input id="fd-unit" type="text" class="form-control" value="${escapeHtml(activeThesis.decisionUnit || 'Ban chủ nhiệm Khoa CNTT')}" />
              </div>
              <div class="form-group">
                <label class="form-label">Lý do / Nội dung kết luận <span class="required">*</span></label>
                <textarea id="fd-note" class="form-control" required placeholder="Ghi rõ kết luận của Ban chủ nhiệm Khoa (và đề tài bị trùng nếu yêu cầu sửa/từ chối)...">${escapeHtml(activeThesis.facultyNote || '')}</textarea>
              </div>
              <div class="form-group">
                <label class="form-label">Minh chứng văn bản Khoa (PDF/Word)</label>
                <input id="fd-evidence" type="file" class="form-control" accept=".pdf,.doc,.docx" />
              </div>
              <button type="submit" class="btn btn-primary w-full">Lưu kết quả của Khoa</button>
            </form>
          </div>
        `
            : '<div class="card"><p class="text-muted mb-0">Chọn một đề tài bên trái để rà soát và ghi nhận kết quả của Khoa.</p></div>'
        }
      </div>
    </div>
  `;

  container.querySelector('#ar-search').addEventListener('input', (e) => {
    filterState.keyword = e.target.value;
    renderAdminReviewView(container);
    const input = container.querySelector('#ar-search');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
  container.querySelector('#ar-status').addEventListener('change', (e) => {
    filterState.status = e.target.value;
    renderAdminReviewView(container);
  });
  container.querySelector('#ar-lec').addEventListener('change', (e) => {
    filterState.lecturerId = e.target.value;
    renderAdminReviewView(container);
  });

  container.querySelectorAll('[data-select-ar]').forEach((row) => {
    row.addEventListener('click', () => {
      selectedThesisId = row.getAttribute('data-select-ar');
      renderAdminReviewView(container);
    });
  });

  const decForm = container.querySelector('#faculty-decision-form');
  if (decForm && activeThesis) {
    decForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const fileInput = container.querySelector('#fd-evidence');
      const file = fileInput?.files?.[0] || null;
      if (file) {
        const check = validateUploadFile(file, ['.pdf', '.doc', '.docx']);
        if (!check.valid) {
          showToast(check.message, 'danger');
          return;
        }
      }
      const res = recordFacultyDecision({
        thesisId: activeThesis.id,
        decision: container.querySelector('#fd-decision').value,
        decisionDocRef: container.querySelector('#fd-ref').value,
        decisionDate: container.querySelector('#fd-date').value,
        decisionUnit: container.querySelector('#fd-unit').value,
        facultyNote: container.querySelector('#fd-note').value,
        evidenceName: file?.name || '',
        adminUser: user,
      });
      if (!res.ok) {
        showToast(res.error, 'danger');
        return;
      }
      showToast(`Đã ghi nhận kết quả của Khoa cho đề tài ${activeThesis.id}.`, 'success');
      renderAdminReviewView(container);
    });
  }
}


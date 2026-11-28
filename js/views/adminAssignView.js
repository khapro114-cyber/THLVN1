import { getCurrentUser } from '../core/auth.js';
import { getState } from '../core/store.js';
import { escapeHtml, downloadCsv } from '../core/utils.js';
import { getActivePeriod } from '../services/thesisService.js';
import {
  detectAssignmentAnomalies,
  confirmOfficialAssignments,
} from '../services/registrationService.js';
import { confirmModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

const filterState = {
  keyword: '',
  status: 'ALL', // ALL | approved_guidance | assigned_official | unassigned
};
const selectedRegIds = new Set();

export function renderAdminAssignView(container) {
  const user = getCurrentUser();
  const db = getState();
  if (!user || user.role !== 'admin') return;

  const activePeriod = getActivePeriod(db);
  const anomalies = detectAssignmentAnomalies(db);

  // Build unified student-thesis-lecturer rows
  const activeStudents = db.students.filter((s) => {
    const u = db.users.find((usr) => usr.id === s.userId);
    return u && u.status === 'active';
  });

  const rows = activeStudents
    .map((s) => {
      const stuUser = db.users.find((u) => u.id === s.userId);
      const asn = db.assignments.find(
        (a) => a.studentId === s.studentId && a.registrationPeriodId === activePeriod.id && a.status === 'official'
      );
      const prelim = db.registrations.find(
        (r) => r.studentId === s.studentId && r.status === 'approved_guidance'
      );
      const pending = db.registrations.find(
        (r) => r.studentId === s.studentId && r.status === 'pending_lecturer'
      );

      const thesisId = asn?.thesisId || prelim?.thesisId || pending?.thesisId || null;
      const lecId = asn?.lecturerId || prelim?.lecturerId || pending?.lecturerId || null;
      const thesis = thesisId ? db.theses.find((t) => t.id === thesisId) : null;
      const lec = lecId ? db.lecturers.find((l) => l.lecturerId === lecId) : null;
      const lecUser = lec ? db.users.find((u) => u.id === lec.userId) : null;

      let statusKey = 'unassigned';
      let statusLabel = 'Chưa có đề tài';
      let statusBadge = 'badge-neutral';

      if (asn) {
        statusKey = 'assigned_official';
        statusLabel = `Chính thức — ${asn.decisionNumber}`;
        statusBadge = 'badge-success';
      } else if (prelim) {
        statusKey = 'approved_guidance';
        statusLabel = 'GV đồng ý sơ bộ';
        statusBadge = 'badge-info';
      } else if (pending) {
        statusKey = 'unassigned';
        statusLabel = 'Đang chờ GV duyệt';
        statusBadge = 'badge-warning';
      }

      return {
        student: s,
        studentName: stuUser?.fullName || s.studentId,
        thesis,
        lecturerName: lecUser?.fullName || 'Chưa có',
        prelimRegId: prelim?.id || null,
        asn,
        statusKey,
        statusLabel,
        statusBadge,
      };
    })
    .filter((r) => {
      if (filterState.status !== 'ALL' && r.statusKey !== filterState.status) return false;
      if (filterState.keyword) {
        const kw = filterState.keyword.toLowerCase();
        const match =
          r.student.studentId.toLowerCase().includes(kw) ||
          r.studentName.toLowerCase().includes(kw) ||
          (r.thesis?.id || '').toLowerCase().includes(kw) ||
          (r.thesis?.title || '').toLowerCase().includes(kw);
        if (!match) return false;
      }
      return true;
    });

  // Pre-select all preliminary approved items if selection empty
  const prelimRows = rows.filter((r) => r.prelimRegId);
  if (selectedRegIds.size === 0) {
    prelimRows.forEach((r) => selectedRegIds.add(r.prelimRegId));
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Tổng hợp &amp; Xác nhận giao đề tài chính thức</h2>
        <p>Giáo vụ kiểm tra bất thường, xuất danh sách trình Ban chủ nhiệm Khoa và nhập số Quyết định để khóa phân công chính thức.</p>
      </div>
      <button type="button" class="btn btn-secondary" id="btn-export-faculty-list">Xuất danh sách trình Khoa (.csv)</button>
    </div>

    <div class="card mb-4" style="border-color: var(--color-warning-border); background: var(--color-warning-soft);">
      <h3 class="card-title mb-2" style="color:#92400E;">Kiểm tra &amp; Đối soát bất thường tự động</h3>
      <div class="grid grid-3 text-sm">
        <div>
          <strong>Sinh viên chưa được chấp thuận/giao:</strong> ${anomalies.unassignedStudents.length} SV
          <div class="text-xs text-secondary mt-1">
            ${anomalies.unassignedStudents.map((s) => s.studentId).join(', ') || 'Không có'}
          </div>
        </div>
        <div>
          <strong>Sinh viên trùng nhóm:</strong> ${anomalies.duplicateGroupStudents.length} trường hợp
          <div class="text-xs text-secondary mt-1">
            ${anomalies.duplicateGroupStudents.length ? anomalies.duplicateGroupStudents.map((d) => `${d.studentId} (${d.thesisIds.join(', ')})`).join('; ') : 'Không phát hiện trùng nhóm'}
          </div>
        </div>
        <div>
          <strong>Giảng viên vượt hạn mức 5 đề tài:</strong> ${anomalies.overloadedLecturers.length} GV
          <div class="text-xs text-secondary mt-1">
            ${anomalies.overloadedLecturers.length ? anomalies.overloadedLecturers.map((o) => `${o.lecturer.lecturerId} (${o.count}/5)`).join(', ') : 'Tất cả giảng viên đều <= 5 đề tài'}
          </div>
        </div>
      </div>
    </div>

    <div class="grid grid-sidebar-right">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Danh sách Sinh viên – Đề tài – Giảng viên (${rows.length})</h3>
          <div class="flex gap-2 flex-wrap">
            <input id="aa-search" type="text" class="form-control" style="width:200px;" value="${escapeHtml(filterState.keyword)}" placeholder="Tìm MSSV / Đề tài..." />
            <select id="aa-status" class="form-control" style="width:190px;">
              <option value="ALL" ${filterState.status === 'ALL' ? 'selected' : ''}>Tất cả trạng thái</option>
              <option value="approved_guidance" ${filterState.status === 'approved_guidance' ? 'selected' : ''}>Chờ QĐ (GV đồng ý sơ bộ)</option>
              <option value="assigned_official" ${filterState.status === 'assigned_official' ? 'selected' : ''}>Đã giao chính thức</option>
              <option value="unassigned" ${filterState.status === 'unassigned' ? 'selected' : ''}>Chưa có đề tài</option>
            </select>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Chọn</th>
                <th>Sinh viên</th>
                <th>Đề tài &amp; GVHD</th>
                <th>Trạng thái phân công</th>
              </tr>
            </thead>
            <tbody>
              ${
                rows.length
                  ? rows
                      .map(
                        (r) => `
                    <tr>
                      <td>
                        ${
                          r.prelimRegId
                            ? `<input type="checkbox" data-check-reg="${r.prelimRegId}" ${selectedRegIds.has(r.prelimRegId) ? 'checked' : ''} />`
                            : r.asn
                            ? '<span class="text-xs text-success">Đã khóa</span>'
                            : '—'
                        }
                      </td>
                      <td>
                        <div class="font-semibold">${escapeHtml(r.studentName)}</div>
                        <div class="text-xs mono text-muted">${escapeHtml(r.student.studentId)} • ${escapeHtml(r.student.className)}</div>
                      </td>
                      <td>
                        ${
                          r.thesis
                            ? `<div class="font-semibold">${escapeHtml(r.thesis.id)} — ${escapeHtml(r.thesis.title)}</div>
                               <div class="text-xs text-secondary mt-1">GVHD: ${escapeHtml(r.lecturerName)}</div>`
                            : '<span class="text-muted text-xs">Chưa có đề tài</span>'
                        }
                      </td>
                      <td><span class="badge ${r.statusBadge}">${escapeHtml(r.statusLabel)}</span></td>
                    </tr>
                  `
                      )
                      .join('')
                  : '<tr><td colspan="4" class="text-center text-muted">Không có dữ liệu phù hợp.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Xác nhận giao đề tài chính thức</h3>
        </div>
        <p class="text-xs text-secondary">
          Chỉ xác nhận sau khi Ban chủ nhiệm Khoa đã ban hành Quyết định chính thức. Hệ thống sẽ khóa danh sách, mở chức năng Theo dõi tiến độ và gửi thông báo tự động.
        </p>

        <form id="official-confirm-form">
          <div class="form-group">
            <label class="form-label">Số quyết định của Khoa <span class="required">*</span></label>
            <input id="aa-dec-num" type="text" class="form-control" value="QĐ-135/QĐ-KCNTT" required />
          </div>
          <div class="form-group">
            <label class="form-label">Ngày ban hành quyết định <span class="required">*</span></label>
            <input id="aa-dec-date" type="date" class="form-control" value="2026-11-28" required />
          </div>
          <div class="alert alert-info mb-3">
            <div class="text-xs">
              Số hồ sơ "GV đồng ý sơ bộ" đang chọn xác nhận: <strong>${prelimRows.filter((r) => selectedRegIds.has(r.prelimRegId)).length}</strong> sinh viên.
            </div>
          </div>
          <button type="submit" class="btn btn-primary w-full" ${prelimRows.length === 0 ? 'disabled' : ''}>
            Xác nhận giao đề tài chính thức
          </button>
        </form>
      </div>
    </div>
  `;

  container.querySelector('#aa-search').addEventListener('input', (e) => {
    filterState.keyword = e.target.value;
    renderAdminAssignView(container);
    const input = container.querySelector('#aa-search');
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });

  container.querySelector('#aa-status').addEventListener('change', (e) => {
    filterState.status = e.target.value;
    renderAdminAssignView(container);
  });

  container.querySelectorAll('[data-check-reg]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const id = chk.getAttribute('data-check-reg');
      if (chk.checked) selectedRegIds.add(id);
      else selectedRegIds.delete(id);
      renderAdminAssignView(container);
    });
  });

  container.querySelector('#btn-export-faculty-list').onclick = () => {
    downloadCsv(
      `QNU_DanhSachTrinhKhoa_${activePeriod.id}.csv`,
      ['MSSV', 'Họ và tên', 'Lớp', 'Mã đề tài', 'Tên đề tài', 'Giảng viên hướng dẫn', 'Trạng thái'],
      rows.map((r) => [
        r.student.studentId,
        r.studentName,
        r.student.className,
        r.thesis?.id || 'Chưa có',
        r.thesis?.title || 'Chưa có',
        r.lecturerName,
        r.statusLabel,
      ])
    );
    showToast('Đã xuất danh sách tổng hợp trình Khoa.', 'success');
  };

  container.querySelector('#official-confirm-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const regIds = prelimRows.map((r) => r.prelimRegId).filter((id) => selectedRegIds.has(id));
    const decNum = container.querySelector('#aa-dec-num').value;
    const decDate = container.querySelector('#aa-dec-date').value;

    confirmModal({
      title: 'Xác nhận giao đề tài chính thức',
      message: `Xác nhận giao chính thức cho ${regIds.length} sinh viên theo quyết định ${decNum} (${decDate})? Sau khi xác nhận, danh sách sẽ bị khóa và chỉ điều chỉnh qua quy trình Điều chỉnh sau phân công.`,
      confirmText: 'Xác nhận & Khóa danh sách',
      onConfirm: () => {
        const res = confirmOfficialAssignments({
          registrationIds: regIds,
          decisionNumber: decNum,
          decisionDate: decDate,
          adminUser: user,
        });
        if (!res.ok) {
          showToast(res.error, 'danger');
          return;
        }
        selectedRegIds.clear();
        showToast(`Đã xác nhận giao đề tài chính thức cho ${res.count} sinh viên.`, 'success');
        renderAdminAssignView(container);
      },
    });
  });
}


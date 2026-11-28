import { getCurrentUser } from '../core/auth.js';
import { getState, mutateState, pushAuditLog } from '../core/store.js';
import { escapeHtml, formatDateTime } from '../core/utils.js';
import {
  getActivePeriod,
  isWithinRegistrationWindow,
  computeEffectiveThesisStatus,
} from '../services/thesisService.js';
import { showToast } from '../components/toast.js';

export function renderAdminPeriodsView(container) {
  const user = getCurrentUser();
  const db = getState();
  if (!user || user.role !== 'admin') return;

  const activePeriod = getActivePeriod(db);
  const windowOpen = isWithinRegistrationWindow(activePeriod);
  const periodTheses = db.theses.filter((t) => t.registrationPeriodId === activePeriod?.id);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Cấu hình đợt đăng ký &amp; Quản lý trạng thái đề tài</h2>
        <p>Thiết lập thời gian mở/đóng cổng đăng ký. Đề tài chỉ mở đăng ký khi đồng thời: Khoa đã công nhận + Trong hạn mở + Còn chỉ tiêu.</p>
      </div>
      <span class="badge ${windowOpen ? 'badge-success' : 'badge-danger'}" style="font-size:0.86rem;">
        Trạng thái cổng hiện tại: ${windowOpen ? 'Đang mở đăng ký' : 'Đã đóng đăng ký'}
      </span>
    </div>

    <div class="grid grid-sidebar-right mb-4">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Cấu hình thông tin đợt hiện hành</h3>
        </div>
        <form id="period-config-form">
          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label" for="per-name">Tên đợt <span class="required">*</span></label>
              <input id="per-name" type="text" class="form-control" value="${escapeHtml(activePeriod?.name || '')}" required />
            </div>
            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label" for="per-year">Năm học</label>
                <input id="per-year" type="text" class="form-control" value="${escapeHtml(activePeriod?.academicYear || '')}" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="per-cohort">Khóa áp dụng</label>
                <input id="per-cohort" type="text" class="form-control" value="${escapeHtml(activePeriod?.cohort || '')}" required />
              </div>
            </div>
          </div>

          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label" for="per-start">Thời gian bắt đầu <span class="required">*</span></label>
              <input id="per-start" type="datetime-local" class="form-control" value="${escapeHtml(activePeriod?.startDate || '')}" required />
            </div>
            <div class="form-group">
              <label class="form-label" for="per-end">Thời gian kết thúc <span class="required">*</span></label>
              <input id="per-end" type="datetime-local" class="form-control" value="${escapeHtml(activePeriod?.endDate || '')}" required />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="per-msg">Thông báo hiển thị cho sinh viên</label>
            <textarea id="per-msg" class="form-control">${escapeHtml(activePeriod?.studentMessage || '')}</textarea>
          </div>

          <div class="form-group">
            <label class="flex items-center gap-2" style="cursor:pointer;">
              <input id="per-active" type="checkbox" ${activePeriod?.isActive ? 'checked' : ''} />
              <span class="font-semibold">Kích hoạt cổng đăng ký cho đợt này</span>
            </label>
          </div>

          <div class="flex justify-between flex-wrap gap-2">
            <div class="flex gap-2">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-sim-close">Thử đóng cổng (hết hạn)</button>
              <button type="button" class="btn btn-soft btn-sm" id="btn-sim-open">Mở cổng hôm nay</button>
            </div>
            <button type="submit" class="btn btn-primary">Lưu cấu hình đợt</button>
          </div>
        </form>
      </div>

      <div class="flex flex-col gap-3">
        <div class="card">
          <h3 class="card-title mb-2">Xem trước quy tắc hiển thị nút Đăng ký</h3>
          <div class="comment-item ${windowOpen ? 'lecturer' : ''}">
            <div class="flex justify-between items-center">
              <strong class="text-xs">1. Đang trong thời gian mở &amp; Còn chỗ</strong>
              <span class="badge badge-success">Hiện nút Đăng ký</span>
            </div>
            <div class="text-xs text-secondary mt-1">Thỏa cả 3 điều kiện: Đã công nhận + Trong giờ mở (${formatDateTime(activePeriod?.startDate)} – ${formatDateTime(activePeriod?.endDate)}) + Còn chỉ tiêu.</div>
          </div>
          <div class="comment-item">
            <div class="flex justify-between items-center">
              <strong class="text-xs">2. Đã đủ chỗ (VD: 1/1 hoặc 2/2)</strong>
              <span class="badge badge-danger">Tự động ẩn nút</span>
            </div>
            <div class="text-xs text-secondary mt-1">Dù đang trong giờ mở đăng ký, đề tài đã đủ chỉ tiêu vẫn tự động chuyển trạng thái "Đã đủ chỗ" và ẩn nút đăng ký.</div>
          </div>
          <div class="comment-item mb-0">
            <div class="flex justify-between items-center">
              <strong class="text-xs">3. Hết hạn hoặc tắt kích hoạt đợt</strong>
              <span class="badge badge-neutral">Tự động ẩn nút</span>
            </div>
            <div class="text-xs text-secondary mt-1">Khi hết hạn đăng ký, đề tài còn chỗ cũng tự động ẩn nút đăng ký.</div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Quản lý vòng đời trạng thái đề tài (${periodTheses.length})</h3>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên đề tài</th>
              <th>Chỉ tiêu</th>
              <th>Trạng thái gốc</th>
              <th>Hiển thị thực tế</th>
              <th>Điều chỉnh trạng thái</th>
            </tr>
          </thead>
          <tbody>
            ${periodTheses
              .map((t) => {
                const eff = computeEffectiveThesisStatus(t, db);
                return `
                  <tr>
                    <td class="mono font-semibold">${escapeHtml(t.id)}</td>
                    <td>${escapeHtml(t.title)}</td>
                    <td>${(t.registeredStudents || []).length}/${t.maxStudents}</td>
                    <td class="text-xs">${escapeHtml(t.status)}</td>
                    <td><span class="badge ${eff.badge}">${escapeHtml(eff.label)}</span></td>
                    <td>
                      ${
                        t.status === 'approved'
                          ? `<button type="button" class="btn btn-secondary btn-sm" data-toggle-close="${t.id}">Đóng đề tài</button>`
                          : t.status === 'closed'
                          ? `<button type="button" class="btn btn-soft btn-sm" data-toggle-reopen="${t.id}">Mở lại (Đã công nhận)</button>`
                          : '<span class="text-xs text-muted">Qua bước duyệt Khoa</span>'
                      }
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#btn-sim-close').onclick = () => {
    container.querySelector('#per-active').checked = false;
    showToast('Đã bỏ kích hoạt cổng đăng ký. Bấm "Lưu cấu hình đợt" để áp dụng.', 'info');
  };

  container.querySelector('#btn-sim-open').onclick = () => {
    container.querySelector('#per-active').checked = true;
    container.querySelector('#per-start').value = '2026-11-01T08:00';
    container.querySelector('#per-end').value = '2026-12-20T23:59';
    showToast('Đã đặt lịch mở cổng. Bấm "Lưu cấu hình đợt" để áp dụng.', 'info');
  };

  container.querySelector('#period-config-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const startVal = container.querySelector('#per-start').value;
    const endVal = container.querySelector('#per-end').value;
    if (new Date(startVal) >= new Date(endVal)) {
      showToast('Thời gian kết thúc phải sau thời gian bắt đầu.', 'danger');
      return;
    }

    mutateState((draft) => {
      const p = draft.registrationPeriods.find((item) => item.id === activePeriod.id);
      if (p) {
        p.name = container.querySelector('#per-name').value.trim();
        p.academicYear = container.querySelector('#per-year').value.trim();
        p.cohort = container.querySelector('#per-cohort').value.trim();
        p.startDate = startVal;
        p.endDate = endVal;
        p.studentMessage = container.querySelector('#per-msg').value.trim();
        p.isActive = container.querySelector('#per-active').checked;
      }
      pushAuditLog(draft, {
        actorId: user.id,
        actorName: user.fullName,
        action: 'Cập nhật cấu hình đợt đăng ký',
        targetId: activePeriod.id,
        detail: `${startVal} đến ${endVal} — Kích hoạt: ${container.querySelector('#per-active').checked ? 'Bật' : 'Tắt'}`,
      });
    });

    showToast('Đã lưu cấu hình đợt đăng ký.', 'success');
    renderAdminPeriodsView(container);
  });

  container.querySelectorAll('[data-toggle-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-toggle-close');
      mutateState((draft) => {
        const t = draft.theses.find((item) => item.id === tid);
        if (t) t.status = 'closed';
      });
      showToast(`Đã đóng đề tài ${tid}.`, 'info');
      renderAdminPeriodsView(container);
    });
  });

  container.querySelectorAll('[data-toggle-reopen]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-toggle-reopen');
      mutateState((draft) => {
        const t = draft.theses.find((item) => item.id === tid);
        if (t) t.status = 'approved';
      });
      showToast(`Đã khôi phục trạng thái Đã công nhận cho ${tid}.`, 'success');
      renderAdminPeriodsView(container);
    });
  });
}


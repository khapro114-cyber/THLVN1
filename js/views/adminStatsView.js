import { getState } from "../core/store.js";
import { escapeHtml } from "../core/utils.js";
import { computeAdminStats } from "../services/statsService.js";
import {
  renderDonutChart,
  renderHorizontalBarChart,
} from "../components/charts.js";
import { showToast } from "../components/toast.js";

const filterState = {
  periodId: "PER-2026-1",
  cohort: "ALL",
  major: "ALL",
};
// Hiển thị dữ liệu trống thành chữ "Chưa có"
function hienThiDuLieu(value) {
  if (value === null || value === undefined || value === "") {
    return "Chưa có";
  }

  return String(value);
}
export function renderAdminStatsView(container) {
  const db = getState();
  const cohorts = [...new Set(db.students.map((s) => s.cohort))];
  const majors = [...new Set(db.students.map((s) => s.major))];

  const stats = computeAdminStats(filterState, db);
  const assignedPct = stats.totalStudents
    ? Math.round((stats.assignedCount / stats.totalStudents) * 100)
    : 0;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Thống kê toàn khoa &amp; Xuất dữ liệu báo cáo</h2>
        <p>Theo dõi tỷ lệ phân công sinh viên, hạn mức 5 đề tài giảng viên và kết xuất danh sách phục vụ hội đồng.</p>
      </div>
      <button type="button" class="btn btn-primary" id="btn-export-xlsx">Xuất báo cáo Excel (.xlsx)</button>
    </div>

    <div class="card mb-4">
      <div class="grid grid-3">
        <div class="form-group mb-0">
          <label class="form-label" for="st-period">Đợt khóa luận</label>
          <select id="st-period" class="form-control">
            ${db.registrationPeriods
              .map(
                (p) =>
                  `<option value="${p.id}" ${filterState.periodId === p.id ? "selected" : ""}>${escapeHtml(p.name)}</option>`,
              )
              .join("")}
          </select>
        </div>
        <div class="form-group mb-0">
          <label class="form-label" for="st-cohort">Khóa học</label>
          <select id="st-cohort" class="form-control">
            <option value="ALL">Tất cả khóa</option>
            ${cohorts.map((c) => `<option value="${escapeHtml(c)}" ${filterState.cohort === c ? "selected" : ""}>${escapeHtml(c)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group mb-0">
          <label class="form-label" for="st-major">Chuyên ngành</label>
          <select id="st-major" class="form-control">
            <option value="ALL">Tất cả chuyên ngành</option>
            ${majors.map((m) => `<option value="${escapeHtml(m)}" ${filterState.major === m ? "selected" : ""}>${escapeHtml(m)}</option>`).join("")}
          </select>
        </div>
      </div>
    </div>

    <div class="grid grid-4 mb-4">
      <div class="stat-card">
        <span class="stat-label">Tổng sinh viên (theo bộ lọc)</span>
        <span class="stat-value">${stats.totalStudents}</span>
        <span class="stat-sub">Đã giao chính thức: ${stats.assignedCount} (${assignedPct}%)</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Sinh viên chưa giao chính thức</span>
        <span class="stat-value text-warning">${stats.unassignedCount}</span>
        <span class="stat-sub">${stats.prelimPendingCount} chờ QĐ Khoa • ${stats.needAssignCount} chưa có GV</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Giảng viên &amp; Hạn mức 5 đề tài</span>
        <span class="stat-value">${stats.totalLecturers} GV</span>
        <span class="stat-sub">Đủ 5/5: ${stats.lecturersAtLimit} • Còn nhận được: ${stats.lecturersAvailable}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Ngân hàng đề tài đợt</span>
        <span class="stat-value text-primary">${stats.approvedThesesCount}</span>
        <span class="stat-sub">Đang chờ Khoa duyệt: ${stats.pendingThesesCount} đề tài</span>
      </div>
    </div>

    <div class="grid grid-2 mb-4">
      ${renderDonutChart({
        title: "Tỷ lệ sinh viên đã có đề tài / chưa giao chính thức",
        centerValue: `${assignedPct}%`,
        centerLabel: "Đã giao",
        segments: [
          {
            label: "Đã giao chính thức",
            value: stats.assignedCount,
            color: "#059669",
          },
          {
            label: "GV đồng ý (chờ QĐ Khoa)",
            value: stats.prelimPendingCount,
            color: "#6366F1",
          },
          {
            label: "Chưa có đề tài",
            value: stats.needAssignCount,
            color: "#D97706",
          },
        ],
      })}

      ${renderDonutChart({
        title: "Tình trạng hạn mức 5 đề tài/giảng viên",
        centerValue: `${stats.totalLecturers} GV`,
        centerLabel: "Giảng viên",
        segments: [
          {
            label: "Đã đủ 5/5 đề tài (khóa tạo mới)",
            value: stats.lecturersAtLimit,
            color: "#DC2626",
          },
          {
            label: "Còn chỉ tiêu nhận đề tài",
            value: stats.lecturersAvailable,
            color: "#6366F1",
          },
        ],
      })}
    </div>

    <div class="grid grid-2 mb-4">
      ${renderHorizontalBarChart({
        title: "Phân bố sinh viên đã giao theo chuyên ngành",
        unit: "SV",
        items: stats.byMajor.map((m) => ({
          label: m.major,
          value: m.assigned,
          total: m.total,
          color: "#6366F1",
        })),
      })}

      ${renderHorizontalBarChart({
        title: "Đề tài đã công nhận theo lĩnh vực",
        unit: "đề tài",
        items: stats.thesesByField.map((f) => ({
          label: f.field,
          value: f.count,
          total: Math.max(1, stats.approvedThesesCount),
          color: "#8B5CF6",
        })),
      })}
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">
            Xem trước dữ liệu xuất báo cáo (${stats.previewRows.length} dòng)
          </h3>
          <div class="text-xs text-muted mt-1">
            Quy tắc chuẩn hóa: Dữ liệu trống hiển thị là "Chưa có". Dữ liệu được xuất thành tệp Excel (.xlsx).
          </div>
        </div>
        <button type="button" class="btn btn-soft btn-sm" id="btn-export-xlsx-2">Tải xuống Excel</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tên sinh viên</th>
              <th>Mã sinh viên</th>
              <th>Chuyên ngành</th>
              <th>Tên đề tài</th>
              <th>Giảng viên hướng dẫn</th>
              <th>Điểm quá trình</th>
            </tr>
          </thead>
          <tbody>
            ${
              stats.previewRows.length
                ? stats.previewRows
                    .map(
                      (r) => `
                  <tr>
                    <td class="font-semibold">${escapeHtml(hienThiDuLieu(r.studentName))}</td>
                    <td class="mono">${escapeHtml(hienThiDuLieu(r.studentId))}</td>
                    <td class="text-xs">${escapeHtml(hienThiDuLieu(r.major))}</td>
                    <td>${escapeHtml(hienThiDuLieu(r.thesisTitle))}</td>
                    <td>${escapeHtml(hienThiDuLieu(r.lecturerName))}</td>
                    <td class="font-semibold">${escapeHtml(hienThiDuLieu(r.processScore))}</td>
                  </tr>
                `,
                    )
                    .join("")
                : '<tr><td colspan="6" class="text-center text-muted">Không có dữ liệu phù hợp bộ lọc.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector("#st-period").addEventListener("change", (e) => {
    filterState.periodId = e.target.value;
    renderAdminStatsView(container);
  });
  container.querySelector("#st-cohort").addEventListener("change", (e) => {
    filterState.cohort = e.target.value;
    renderAdminStatsView(container);
  });
  container.querySelector("#st-major").addEventListener("change", (e) => {
    filterState.major = e.target.value;
    renderAdminStatsView(container);
  });
  //Hàm xuất dữ liệu excel
  const doExport = async () => {
    try {
      // B1: Lấy dữ liệu từ bảng xem trước
      const duLieuXuat = stats.previewRows.map((r) => ({
        "Tên sinh viên": hienThiDuLieu(r.studentName),
        "Mã sinh viên": hienThiDuLieu(r.studentId),
        "Chuyên ngành": hienThiDuLieu(r.major),
        "Tên đề tài": hienThiDuLieu(r.thesisTitle),
        "Giảng viên hướng dẫn": hienThiDuLieu(r.lecturerName),
        "Điểm quá trình": hienThiDuLieu(r.processScore),
      }));

      // B2: Chỉ tải thư viện Excel khi cần xuất file
      const XLSX =
        await import("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm");

      // B3: Chuyển dữ liệu thành Excel
      const worksheet = XLSX.utils.json_to_sheet(duLieuXuat);

      // B4: Tạo file Excel
      const workbook = XLSX.utils.book_new();

      // B5: Thêm bảng dữ liệu
      XLSX.utils.book_append_sheet(workbook, worksheet, "Báo Cáo Khóa Luận");

      // B6: Xuất file về máy
      const tenFile = `QNU_Báo Cáo_${filterState.periodId}_${filterState.cohort}.xlsx`;
      XLSX.writeFile(workbook, tenFile);

      showToast("Xuất file Excel thành công.", "success");
    } catch (error) {
      console.error("Lỗi xuất Excel:", error);
      showToast(
        "Không thể xuất Excel. Vui lòng kiểm tra kết nối Internet.",
        "error",
      );
    }
  };
  container.querySelector("#btn-export-xlsx").onclick = doExport;
  container.querySelector("#btn-export-xlsx-2").onclick = doExport;
}

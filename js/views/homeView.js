import {
  getCurrentUser,
  getCurrentStudentProfile,
  getCurrentLecturerProfile,
} from "../core/auth.js";
import { getState } from "../core/store.js";
import { navigate } from "../core/router.js";
import { escapeHtml, formatDate, formatDateTime } from "../core/utils.js";
import {
  getActivePeriod,
  isWithinRegistrationWindow,
  getLecturerActiveTheses,
  computeEffectiveThesisStatus,
} from "../services/thesisService.js";
import { computeAdminStats } from "../services/statsService.js";
import {
  getAccessibleAssignments,
  computeMilestoneSubmissionStatus,
} from "../services/progressService.js";

function renderPublicAnnouncements(db, activePeriod, isWindowOpen) {
  return `
    <div class="grid grid-sidebar-right mt-4">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Thông báo mới từ Giáo vụ Khoa</h3>
          <span class="badge ${isWindowOpen ? "badge-success" : "badge-neutral"}">
            ${isWindowOpen ? "Cổng đăng ký đang mở" : "Ngoài thời gian đăng ký"}
          </span>
        </div>
        ${db.announcements
          .map(
            (a) => `
          <div class="comment-item ${a.priority === "high" ? "lecturer" : ""}">
            <div class="flex justify-between gap-2 flex-wrap">
              <strong>${escapeHtml(a.title)}</strong>
              <span class="text-xs text-muted">${formatDate(a.createdAt)}</span>
            </div>
            <p class="text-sm text-secondary mt-1 mb-1">${escapeHtml(a.content)}</p>
            <div class="text-xs text-muted">Nguồn: ${escapeHtml(a.author)}</div>
          </div>
        `,
          )
          .join("")}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Mốc thời gian ${escapeHtml(activePeriod?.name || "")}</h3>
        </div>
        <ul class="timeline">
          <li class="timeline-item">
            <span class="timeline-dot"></span>
            <div class="font-semibold text-sm">Mở cổng đăng ký đề tài</div>
            <div class="text-xs text-muted">${formatDateTime(activePeriod?.startDate)}</div>
          </li>
          <li class="timeline-item">
            <span class="timeline-dot"></span>
            <div class="font-semibold text-sm">Đóng cổng đăng ký nguyện vọng</div>
            <div class="text-xs text-muted">${formatDateTime(activePeriod?.endDate)}</div>
          </li>
          <li class="timeline-item">
            <span class="timeline-dot"></span>
            <div class="font-semibold text-sm">Ban hành Quyết định giao đề tài</div>
            <div class="text-xs text-muted">Sau khi Admin tổng hợp &amp; trình Khoa duyệt</div>
          </li>
          <li class="timeline-item">
            <span class="timeline-dot"></span>
            <div class="font-semibold text-sm">Theo dõi tiến độ &amp; Báo cáo các mốc</div>
            <div class="text-xs text-muted">Áp dụng cho nhóm đã giao chính thức</div>
          </li>
        </ul>
      </div>
    </div>
  `;
}

function renderStudentDashboard(user, db, activePeriod, isWindowOpen) {
  const stu = getCurrentStudentProfile();
  const myRegs = db.registrations.filter((r) => r.studentId === stu?.studentId);
  const myAsn = db.assignments.find(
    (a) => a.studentId === stu?.studentId && a.status === "official",
  );
  const myMilestones = myAsn
    ? db.milestones.filter((m) => m.groupId === myAsn.id)
    : [];
  const openThesesCount = db.theses.filter(
    (t) =>
      t.registrationPeriodId === activePeriod?.id &&
      computeEffectiveThesisStatus(t, db).canRegister,
  ).length;
  const unreadNotifs = db.notifications.filter(
    (n) => n.userId === user.id && !n.read,
  ).length;

  const myThesis = myAsn
    ? db.theses.find((t) => t.id === myAsn.thesisId)
    : null;
  const myLec = myAsn
    ? db.lecturers.find((l) => l.lecturerId === myAsn.lecturerId)
    : null;
  const myLecUser = myLec ? db.users.find((u) => u.id === myLec.userId) : null;

  return `
    <div class="page-header">
      <div>
        <h2>Xin chào, ${escapeHtml(user.fullName)}</h2>
        <p>MSSV: <strong>${escapeHtml(stu?.studentId || "")}</strong> • Lớp: ${escapeHtml(stu?.className || "")} • ${escapeHtml(activePeriod?.name || "")}</p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <button type="button" class="btn btn-primary" data-go="/theses">Tra cứu ngân hàng đề tài</button>
        <button type="button" class="btn btn-soft" data-go="/ai-suggest">AI Gợi ý đề tài</button>
      </div>
    </div>

    ${
      !stu?.skills || stu.skills.length === 0
        ? `<div class="alert alert-warning mb-4">
             <div>
               <strong>Hồ sơ chưa đầy đủ kỹ năng chuyên môn:</strong> Bạn cần khai báo kỹ năng chuyên môn để đủ điều kiện gửi nguyện vọng và nhận gợi ý đề tài chính xác.
               <button type="button" class="btn btn-sm btn-secondary mt-2" data-go="/profile">Cập nhật hồ sơ ngay</button>
             </div>
           </div>`
        : ""
    }

    <div class="grid grid-4">
      <div class="stat-card">
        <span class="stat-label">Đề tài đang mở đăng ký</span>
        <span class="stat-value text-primary">${openThesesCount}</span>
        <span class="stat-sub">Trong ngân hàng đề tài đợt hiện tại</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Nguyện vọng đã gửi</span>
        <span class="stat-value">${myRegs.length}</span>
        <span class="stat-sub">${myAsn ? "Đã giao chính thức" : myRegs.some((r) => r.status === "approved_guidance") ? "Đã GV chấp thuận sơ bộ" : "Theo dõi xét duyệt"}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Mốc báo cáo tiến độ</span>
        <span class="stat-value">${myMilestones.length}</span>
        <span class="stat-sub">${myAsn ? `QĐ ${myAsn.decisionNumber}` : "Mở sau khi giao chính thức"}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Thông báo chưa đọc</span>
        <span class="stat-value">${unreadNotifs}</span>
        <span class="stat-sub">GPA hệ thống: ${stu?.gpa !== null && stu?.gpa !== undefined ? stu.gpa.toFixed(2) : "Chưa có dữ liệu"}</span>
      </div>
    </div>

    ${
      myAsn && myThesis
        ? `
      <div class="card mt-4">
        <div class="card-header">
          <div>
            <span class="badge badge-success">Được giao chính thức • ${escapeHtml(myAsn.decisionNumber)}</span>
            <h3 class="card-title mt-2">${escapeHtml(myThesis.id)} — ${escapeHtml(myThesis.title)}</h3>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-go="/progress">Vào Theo dõi tiến độ</button>
        </div>
        <p class="text-sm text-secondary mb-3">Giảng viên hướng dẫn: <strong>${escapeHtml(myLecUser?.fullName || "")}</strong></p>
        <div class="grid grid-3">
          ${myMilestones
            .slice(0, 3)
            .map((m) => {
              const st = computeMilestoneSubmissionStatus(m);
              return `
                <div class="comment-item mb-0">
                  <div class="flex justify-between items-center gap-2">
                    <strong class="text-sm">${escapeHtml(m.title)}</strong>
                    <span class="badge ${st.badge}">${escapeHtml(st.label)}</span>
                  </div>
                  <div class="text-xs text-muted mt-1">Hạn nộp: ${escapeHtml(m.dueDate)} ${escapeHtml(m.dueTime)}</div>
                  <div class="text-xs mt-1">Điểm: <strong>${m.score !== null && m.score !== undefined ? `${m.score}/10` : "Chưa chấm"}</strong></div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `
        : ""
    }

    ${renderPublicAnnouncements(db, activePeriod, isWindowOpen)}
  `;
}

function renderLecturerDashboard(user, db, activePeriod, isWindowOpen) {
  const lec = getCurrentLecturerProfile();
  const activeTheses = lec
    ? getLecturerActiveTheses(db, lec.lecturerId, activePeriod?.id)
    : [];
  const maxLimit = db.settings.maxActiveThesesPerLecturer || 5;
  const myThesesAll = lec
    ? db.theses.filter(
        (t) =>
          t.lecturerId === lec.lecturerId &&
          t.registrationPeriodId === activePeriod?.id,
      )
    : [];
  const pendingApps = lec
    ? db.registrations.filter(
        (r) =>
          r.lecturerId === lec.lecturerId && r.status === "pending_lecturer",
      )
    : [];
  const myGroups = getAccessibleAssignments(user, db);
  const myMilestones = db.milestones.filter((m) =>
    myGroups.some((g) => g.id === m.groupId),
  );

  return `
    <div class="page-header">
      <div>
        <h2>Bảng điều khiển Giảng viên — ${escapeHtml(user.fullName)}</h2>
        <p>${escapeHtml(lec?.degree || "")} • ${escapeHtml(lec?.department || "")} • ${escapeHtml(activePeriod?.name || "")}</p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <button type="button" class="btn btn-primary" data-go="/lecturer-theses">Quản lý đề tài (${activeTheses.length}/${maxLimit})</button>
        <button type="button" class="btn btn-soft" data-go="/registrations">Xét duyệt sinh viên (${pendingApps.length})</button>
      </div>
    </div>

    <div class="grid grid-4">
      <div class="stat-card">
        <span class="stat-label">Hạn mức đề tài đợt này</span>
        <span class="stat-value ${activeTheses.length >= maxLimit ? "text-danger" : "text-primary"}">${activeTheses.length} / ${maxLimit}</span>
        <span class="stat-sub">${activeTheses.length >= maxLimit ? "Đã đạt giới hạn 5 đề tài" : `Còn ${maxLimit - activeTheses.length} suất đề xuất`}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Nguyện vọng chờ duyệt</span>
        <span class="stat-value">${pendingApps.length}</span>
        <span class="stat-sub">Sinh viên đang chờ phản hồi</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Nhóm đã giao chính thức</span>
        <span class="stat-value">${myGroups.length}</span>
        <span class="stat-sub">Đã có quyết định Khoa</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Mốc báo cáo đang quản lý</span>
        <span class="stat-value">${myMilestones.length}</span>
        <span class="stat-sub">Thuộc các nhóm hướng dẫn chính thức</span>
      </div>
    </div>

    <div class="card mt-4">
      <div class="card-header">
        <h3 class="card-title">Đề tài của bạn trong ${escapeHtml(activePeriod?.name || "")}</h3>
        <button type="button" class="btn btn-secondary btn-sm" data-go="/lecturer-theses">Xem &amp; Đề xuất đề tài</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên đề tài</th>
              <th>Chỉ tiêu</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            ${
              myThesesAll.length
                ? myThesesAll
                    .map((t) => {
                      const eff = computeEffectiveThesisStatus(t, db);
                      return `
                        <tr>
                          <td class="mono font-semibold">${escapeHtml(t.id)}</td>
                          <td>${escapeHtml(t.title)}</td>
                          <td>${(t.registeredStudents || []).length}/${t.maxStudents}</td>
                          <td><span class="badge ${eff.badge}">${escapeHtml(eff.label)}</span></td>
                        </tr>
                      `;
                    })
                    .join("")
                : '<tr><td colspan="4" class="text-center text-muted">Chưa có đề tài nào trong đợt này.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>

    ${renderPublicAnnouncements(db, activePeriod, isWindowOpen)}
  `;
}

function renderAdminDashboard(user, db, activePeriod, isWindowOpen) {
  const stats = computeAdminStats({ periodId: activePeriod?.id }, db);
  const pendingReview = db.theses.filter((t) => t.status === "pending_review");
  const prelimCount = db.registrations.filter(
    (r) => r.status === "approved_guidance",
  ).length;
  const pendingAdjCount = db.adjustments.filter(
    (a) => a.status === "pending_faculty",
  ).length;

  return `
    <div class="page-header">
      <div>
        <h2>Dashboard Giáo vụ Khoa — ${escapeHtml(user.fullName)}</h2>
        <p>${escapeHtml(db.settings.facultyName)} • ${escapeHtml(activePeriod?.name || "")}</p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <button type="button" class="btn btn-primary" data-go="/admin-review">Duyệt đề tài (${pendingReview.length})</button>
        <button type="button" class="btn btn-soft" data-go="/admin-assignments">Giao đề tài chính thức (${prelimCount})</button>
        <button type="button" class="btn btn-secondary" data-go="/admin-stats">Thống kê &amp; Xuất báo cáo</button>
      </div>
    </div>

    <div class="grid grid-4">
      <div class="stat-card">
        <span class="stat-label">Sinh viên đã giao chính thức</span>
        <span class="stat-value text-success">${stats.assignedCount} / ${stats.totalStudents}</span>
        <span class="stat-sub">Chưa giao: ${stats.unassignedCount} (${stats.prelimPendingCount} chờ QĐ Khoa)</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Đề tài chờ Khoa duyệt</span>
        <span class="stat-value text-warning">${pendingReview.length}</span>
        <span class="stat-sub">Đã công nhận: ${stats.approvedThesesCount} đề tài</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Giảng viên đủ hạn mức 5/5</span>
        <span class="stat-value">${stats.lecturersAtLimit} / ${stats.totalLecturers}</span>
        <span class="stat-sub">Còn nhận được: ${stats.lecturersAvailable} giảng viên</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Điều chỉnh chờ xử lý</span>
        <span class="stat-value text-primary">${pendingAdjCount}</span>
        <span class="stat-sub">Cổng ĐK: ${isWindowOpen ? "Đang mở" : "Đã đóng"}</span>
      </div>
    </div>

    <div class="alert alert-primary mt-4">
      <div>
        <strong>Nguyên tắc phân quyền Khoa:</strong> Ban chủ nhiệm Khoa quyết định duyệt đề tài và ban hành Quyết định giao đề tài chính thức. Admin (Giáo vụ Khoa) thực hiện tổng hợp, rà soát trùng lặp và ghi nhận kết quả chính thức của Khoa lên hệ thống.
      </div>
    </div>

    ${renderPublicAnnouncements(db, activePeriod, isWindowOpen)}
  `;
}

export function renderHomeView(container) {
  const user = getCurrentUser();
  const db = getState();
  const activePeriod = getActivePeriod(db);
  const isWindowOpen = isWithinRegistrationWindow(activePeriod);

  if (user?.role === "student") {
    container.innerHTML = renderStudentDashboard(
      user,
      db,
      activePeriod,
      isWindowOpen,
    );
  } else if (user?.role === "lecturer") {
    container.innerHTML = renderLecturerDashboard(
      user,
      db,
      activePeriod,
      isWindowOpen,
    );
  } else if (user?.role === "admin") {
    container.innerHTML = renderAdminDashboard(
      user,
      db,
      activePeriod,
      isWindowOpen,
    );
  } else {
    const approvedCount = db.theses.filter(
      (t) =>
        t.registrationPeriodId === activePeriod?.id && t.status === "approved",
    ).length;

    container.innerHTML = `
      <section class="hero-banner">
        <span class="badge" style="background:rgba(255,255,255,0.2);color:#fff;">Trường Đại học Quy Nhơn • Khoa Công nghệ thông tin</span>
        <h2 style="font-size:1.75rem;margin-top:0.75rem;">QNU THESIS MANAGEMENT — Hệ thống Quản lý Đề tài Khóa luận</h2>
        <p class="mt-2">
          Nền tảng số hóa toàn diện quy trình đề xuất, rà soát trùng lặp, xét duyệt, đăng ký nguyện vọng, giao đề tài chính thức và theo dõi tiến độ khóa luận tốt nghiệp giữa Sinh viên, Giảng viên và Giáo vụ Khoa.
        </p>
        <div class="flex gap-3 flex-wrap mt-4">
          <button type="button" class="btn btn-white" data-go="/theses">Tra cứu ngân hàng đề tài (${approvedCount} đề tài)</button>
          <button type="button" class="btn btn-secondary" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.35);" data-go="/login">
            Đăng nhập tài khoản trường
          </button>
        </div>
      </section>
           <section class="card mt-4">
        <div class="card-header">
          <h3 class="card-title">Từ nguyện vọng đến khóa luận chính thức</h3>
        </div>
        <div class="grid grid-4">
          <div class="comment-item mb-0">
            <strong class="text-sm">01. Nhận diện đề tài</strong>
            <p class="text-xs text-secondary mt-1 mb-0">Tra cứu ngân hàng đề tài đã được Khoa công nhận.</p>
          </div>
          <div class="comment-item mb-0">
            <strong class="text-sm">02. Gửi nguyện vọng</strong>
            <p class="text-xs text-secondary mt-1 mb-0">Sinh viên gửi đăng ký và trao đổi với giảng viên.</p>
          </div>
          <div class="comment-item mb-0">
            <strong class="text-sm">03. Giảng viên phản hồi</strong>
            <p class="text-xs text-secondary mt-1 mb-0">Giảng viên xem hồ sơ và chấp thuận hướng dẫn sơ bộ.</p>
          </div>
          <div class="comment-item mb-0">
            <strong class="text-sm">04. Khoa giao chính thức</strong>
            <p class="text-xs text-secondary mt-1 mb-0">Khoa ban hành quyết định trước khi nhóm theo dõi tiến độ.</p>
          </div>
        </div>
      </section>
      
      <div class="grid grid-3 mt-4">
        <div class="card">
          <h3 class="card-title">Dành cho Sinh viên</h3>
          <p class="text-sm text-secondary mt-2 mb-0">
            Tra cứu ngân hàng đề tài minh bạch, dùng AI gợi ý theo kỹ năng &amp; GPA, gửi nguyện vọng trực tuyến, nộp báo cáo đa phiên bản và trao đổi với GVHD.
          </p>
        </div>
        <div class="card">
          <h3 class="card-title">Dành cho Giảng viên</h3>
          <p class="text-sm text-secondary mt-2 mb-0">
            Đề xuất đề tài với kiểm tra trùng lặp tự động và hạn mức 5 đề tài/đợt, xét duyệt hồ sơ ứng viên, thiết lập mốc báo cáo và chấm điểm quá trình.
          </p>
        </div>
        <div class="card">
          <h3 class="card-title">Dành cho Giáo vụ Khoa (Admin)</h3>
          <p class="text-sm text-secondary mt-2 mb-0">
            Tổng hợp đề tài trình Khoa duyệt, đối chiếu bất thường, xác nhận Quyết định giao đề tài chính thức, xử lý điều chỉnh và xuất báo cáo Excel.
          </p>
        </div>
      </div>

      ${renderPublicAnnouncements(db, activePeriod, isWindowOpen)}
    `;
  }

  container.querySelectorAll("[data-go]").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.getAttribute("data-go")));
  });
}

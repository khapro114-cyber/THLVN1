import {
  getCurrentUser,
  getCurrentStudentProfile,
  getCurrentLecturerProfile,
} from "../core/auth.js";
import { getState } from "../core/store.js";
import {
  escapeHtml,
  formatDateTime,
  formatFileSize,
  validateUploadFile,
  readFileAsSmallPreview,
  downloadTextOrDataUrl,
} from "../core/utils.js";
import {
  getAccessibleAssignments,
  computeMilestoneSubmissionStatus,
  saveMilestone,
  submitMilestoneReport,
  gradeAndCommentMilestone,
  replyToMilestoneComment,
} from "../services/progressService.js";
import { openModal } from "../components/modal.js";
import { showToast } from "../components/toast.js";

let selectedGroupId = null;
let selectedMilestoneId = null;

export function renderProgressView(container) {
  const user = getCurrentUser();
  const db = getState();
  if (!user) return;

  const groups = getAccessibleAssignments(user, db);
  if (groups.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Chưa có nhóm đề tài được giao chính thức</h3>
        <p>Chức năng Theo dõi tiến độ và Nộp báo cáo chỉ áp dụng cho các nhóm đã được Ban chủ nhiệm Khoa ban hành Quyết định giao đề tài chính thức.</p>
      </div>
    `;
    return;
  }

  if (!selectedGroupId || !groups.some((g) => g.id === selectedGroupId)) {
    selectedGroupId = groups[0].id;
  }

  const activeGroup = groups.find((g) => g.id === selectedGroupId);
  const thesis = db.theses.find((t) => t.id === activeGroup.thesisId);
  const stu = db.students.find((s) => s.studentId === activeGroup.studentId);
  const stuUser = stu ? db.users.find((u) => u.id === stu.userId) : null;
  const lec = db.lecturers.find((l) => l.lecturerId === activeGroup.lecturerId);
  const lecUser = lec ? db.users.find((u) => u.id === lec.userId) : null;

  const groupMilestones = db.milestones.filter(
    (m) => m.groupId === activeGroup.id,
  );
  const completedMilestones = groupMilestones.filter(
    (m) => (m.submissions || []).length > 0,
  ).length;
  const progressPercent = groupMilestones.length
    ? Math.round((completedMilestones / groupMilestones.length) * 100)
    : 0;
  if (
    !selectedMilestoneId ||
    !groupMilestones.some((m) => m.id === selectedMilestoneId)
  ) {
    selectedMilestoneId = groupMilestones[0]?.id || null;
  }
  const activeMs =
    groupMilestones.find((m) => m.id === selectedMilestoneId) || null;
  const activeStatus = activeMs
    ? computeMilestoneSubmissionStatus(activeMs)
    : null;
  const versions = activeMs ? [...(activeMs.submissions || [])].reverse() : [];

  const isStudent = user.role === "student";
  const isLecturer = user.role === "lecturer";

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Theo dõi tiến độ &amp; Phản hồi báo cáo</h2>
        <p>
          Nhóm: <strong>${escapeHtml(stuUser?.fullName || activeGroup.studentId)}</strong> •
          Đề tài: <strong>${escapeHtml(thesis?.id || "")}</strong> •
          GVHD: <strong>${escapeHtml(lecUser?.fullName || "")}</strong> •
          <span class="badge badge-success">${escapeHtml(activeGroup.decisionNumber)}</span>
        </p>
      </div>
      <div class="flex gap-2 flex-wrap items-center">
        ${
          groups.length > 1
            ? `<select id="progress-group-select" class="form-control" style="min-width:240px;">
                 ${groups
                   .map((g) => {
                     const st = db.students.find(
                       (s) => s.studentId === g.studentId,
                     );
                     const su = st
                       ? db.users.find((u) => u.id === st.userId)
                       : null;
                     return `<option value="${g.id}" ${g.id === activeGroup.id ? "selected" : ""}>${escapeHtml(g.thesisId)} — ${escapeHtml(su?.fullName || g.studentId)}</option>`;
                   })
                   .join("")}
               </select>`
            : ""
        }
        ${isLecturer ? `<button type="button" class="btn btn-primary" id="btn-new-milestone">+ Thêm mốc báo cáo</button>` : ""}
      </div>
    </div>
        <div class="card mb-4">
      <div class="flex justify-between items-center gap-3 flex-wrap">
        <div>
          <h3 class="card-title mb-1">Tiến độ khóa luận</h3>
          <p class="text-sm text-secondary mb-0">
            ${completedMilestones}/${groupMilestones.length} mốc đã có bài nộp
          </p>
        </div>
        <strong class="text-primary" style="font-size:1.25rem;">${progressPercent}%</strong>
      </div>
      <div style="height:10px;background:var(--color-border);border-radius:999px;overflow:hidden;margin-top:0.75rem;">
        <div role="progressbar" aria-label="Tiến độ khóa luận" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progressPercent}"
          style="height:100%;width:${progressPercent}%;background:var(--color-primary);border-radius:999px;transition:width .2s ease;"></div>
      </div>
    </div>

    <div class="grid grid-sidebar-left">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Lịch mốc báo cáo (${groupMilestones.length})</h3>
        </div>
        ${
          groupMilestones.length
            ? groupMilestones
                .map((m) => {
                  const st = computeMilestoneSubmissionStatus(m);
                  const isSel = m.id === activeMs?.id;
                  return `
                    <div class="comment-item ${isSel ? "lecturer" : ""}" style="cursor:pointer;" data-select-ms="${m.id}">
                      <div class="flex justify-between items-center gap-2">
                        <strong class="text-sm">${escapeHtml(m.title)}</strong>
                        <span class="badge ${st.badge}">${escapeHtml(st.label)}</span>
                      </div>
                      <div class="text-xs text-muted mt-1">Hạn nộp: ${escapeHtml(m.dueDate)} ${escapeHtml(m.dueTime)}</div>
                      <div class="flex justify-between text-xs mt-1">
                        <span>Phiên bản: <strong>${(m.submissions || []).length}</strong></span>
                        <span>Điểm: <strong>${m.score !== null && m.score !== undefined ? `${m.score} / 10` : "Chưa chấm"}</strong></span>
                      </div>
                    </div>
                  `;
                })
                .join("")
            : '<p class="text-sm text-muted">Chưa có mốc báo cáo nào được thiết lập.</p>'
        }
      </div>

      <div>
        ${
          activeMs
            ? `
          <div class="card mb-4">
            <div class="card-header">
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <h3 class="card-title">${escapeHtml(activeMs.title)}</h3>
                  <span class="badge ${activeStatus.badge}">${escapeHtml(activeStatus.label)}</span>
                </div>
                <div class="text-xs text-muted mt-1">Hạn chót: <strong>${escapeHtml(activeMs.dueDate)} ${escapeHtml(activeMs.dueTime)}</strong></div>
              </div>
              <div class="flex gap-2">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-view-ms-req">Xem yêu cầu mốc</button>
                ${isLecturer ? `<button type="button" class="btn btn-soft btn-sm" id="btn-edit-ms">Chỉnh sửa mốc</button>` : ""}
              </div>
            </div>

            <p class="text-sm text-secondary mb-3">${escapeHtml(activeMs.description)}</p>

            ${
              isStudent
                ? `
              <form id="submit-report-form" class="card" style="background:var(--color-bg);margin-bottom:1rem;">
                <h4 class="mb-2">Nộp / Cập nhật phiên bản mới (Không ghi đè bản cũ)</h4>
                <div class="grid grid-2">
                  <div class="form-group">
                    <label class="form-label">Tệp báo cáo (Word, PDF, ZIP)</label>
                    <input id="ms-file-input" type="file" class="form-control" accept=".doc,.docx,.pdf,.zip" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Hoặc dán đường dẫn liên kết (GitHub / Drive)</label>
                    <input id="ms-link-input" type="url" class="form-control" placeholder="https://..." />
                  </div>
                </div>
                <div class="form-group">
                  <label class="form-label">Ghi chú phiên bản nộp</label>
                  <input id="ms-note-input" type="text" class="form-control" placeholder="VD: Đã chỉnh sửa sơ đồ kiến trúc theo góp ý..." />
                </div>
                <div class="flex justify-end">
                  <button type="submit" class="btn btn-primary">Nộp báo cáo (Tạo v${(activeMs.submissions?.length || 0) + 1})</button>
                </div>
              </form>
            `
                : ""
            }

            <h4 class="mb-2">Lịch sử phiên bản đã nộp (${versions.length})</h4>
            ${
              versions.length
                ? versions
                    .map(
                      (v, idx) => `
                  <div class="comment-item flex justify-between items-center gap-3 flex-wrap">
                    <div>
                      <div class="flex items-center gap-2">
                        <span class="badge ${idx === 0 ? "badge-primary" : "badge-neutral"}">v${v.version}${idx === 0 ? " (Mới nhất)" : ""}</span>
                        <strong class="text-sm">${escapeHtml(v.type === "file" ? v.fileName : v.linkUrl)}</strong>
                        ${v.fileSize ? `<span class="text-xs text-muted">(${formatFileSize(v.fileSize)})</span>` : ""}
                      </div>
                      <div class="text-xs text-muted mt-1">Nộp bởi ${escapeHtml(v.submittedByName)} lúc ${formatDateTime(v.submittedAt)}</div>
                      ${v.note ? `<div class="text-xs text-secondary mt-1">Ghi chú: ${escapeHtml(v.note)}</div>` : ""}
                    </div>
                    <div>
                      ${
                        v.type === "link"
                          ? `<a href="${escapeHtml(v.linkUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Mở liên kết</a>`
                          : `<button type="button" class="btn btn-secondary btn-sm" data-dl-version="${v.version}">Xem / Tải tệp</button>`
                      }
                    </div>
                  </div>
                `,
                    )
                    .join("")
                : '<p class="text-sm text-muted">Sinh viên chưa nộp phiên bản nào ở mốc này.</p>'
            }
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Đánh giá quá trình &amp; Trao đổi trực tuyến</h3>
              <span class="badge badge-primary" style="font-size:0.9rem;">
                Điểm quá trình: ${activeMs.score !== null && activeMs.score !== undefined ? `${activeMs.score} / 10` : "Chưa chấm"}
              </span>
            </div>

            ${
              isLecturer
                ? `
              <form id="lecturer-grade-form" class="card mb-3" style="background:var(--color-bg);">
                <div class="grid grid-2">
                  <div class="form-group">
                    <label class="form-label">Điểm đánh giá quá trình (0 - 10)</label>
                    <input id="grade-score-input" type="number" step="0.1" min="0" max="10" class="form-control" value="${activeMs.score ?? ""}" placeholder="VD: 8.5" />
                  </div>
                  <div class="form-group">
                    <label class="form-label">Nhận xét giảng viên</label>
                    <input id="grade-comment-input" type="text" class="form-control" placeholder="Nhập nhận xét chi tiết cho sinh viên..." />
                  </div>
                </div>
                <div class="flex justify-end">
                  <button type="submit" class="btn btn-primary btn-sm">Lưu nhận xét &amp; điểm</button>
                </div>
              </form>
            `
                : ""
            }

            <div class="mb-3">
              ${
                activeMs.comments.length
                  ? activeMs.comments
                      .map(
                        (c) => `
                    <div class="comment-item ${c.authorRole === "lecturer" ? "lecturer" : ""}">
                      <div class="flex justify-between gap-2">
                        <strong class="text-xs">${escapeHtml(c.authorName)} (${c.authorRole === "lecturer" ? "Giảng viên" : "Sinh viên"})</strong>
                        <span class="text-xs text-muted">${formatDateTime(c.createdAt)}</span>
                      </div>
                      <div class="text-sm mt-1">${escapeHtml(c.content)}</div>
                    </div>
                  `,
                      )
                      .join("")
                  : '<p class="text-sm text-muted">Chưa có bình luận trao đổi nào.</p>'
              }
            </div>

            ${
              user.role !== "admin"
                ? `
              <form id="reply-comment-form" class="flex gap-2">
                <input id="reply-input" type="text" class="form-control" placeholder="Nhập phản hồi trao đổi với ${isStudent ? "giảng viên" : "sinh viên"}..." required />
                <button type="submit" class="btn btn-soft">Gửi trả lời</button>
              </form>
            `
                : ""
            }
          </div>
        `
            : '<div class="card"><p class="text-muted mb-0">Chọn hoặc tạo một mốc báo cáo để xem chi tiết.</p></div>'
        }
      </div>
    </div>
  `;

  const grpSelect = container.querySelector("#progress-group-select");
  if (grpSelect) {
    grpSelect.addEventListener("change", (e) => {
      selectedGroupId = e.target.value;
      selectedMilestoneId = null;
      renderProgressView(container);
    });
  }

  container.querySelectorAll("[data-select-ms]").forEach((el) => {
    el.addEventListener("click", () => {
      selectedMilestoneId = el.getAttribute("data-select-ms");
      renderProgressView(container);
    });
  });

  const reqBtn = container.querySelector("#btn-view-ms-req");
  if (reqBtn && activeMs) {
    reqBtn.onclick = () => {
      openModal({
        title: `Yêu cầu mốc: ${activeMs.title}`,
        bodyHtml: `
          <p><strong>Hạn chót:</strong> ${escapeHtml(activeMs.dueDate)} ${escapeHtml(activeMs.dueTime)}</p>
          <p class="mb-0">${escapeHtml(activeMs.description)}</p>
        `,
        footerHtml: `<button type="button" class="btn btn-primary" data-modal-close>Đóng</button>`,
      });
    };
  }

  const openMilestoneModal = (msToEdit = null) => {
    const lec = getCurrentLecturerProfile();
    openModal({
      title: msToEdit ? "Chỉnh sửa mốc báo cáo" : "Thiết lập mốc báo cáo mới",
      bodyHtml: `
        <form id="ms-editor-form">
          <div class="form-group">
            <label class="form-label">Tên mốc báo cáo <span class="required">*</span></label>
            <input type="text" class="form-control" name="title" value="${escapeHtml(msToEdit?.title || "")}" required placeholder="VD: Tuần 10 - Thử nghiệm mô hình" />
          </div>
          <div class="form-group">
            <label class="form-label">Mô tả yêu cầu <span class="required">*</span></label>
            <textarea class="form-control" name="description" required>${escapeHtml(msToEdit?.description || "")}</textarea>
          </div>
          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label">Ngày hạn nộp <span class="required">*</span></label>
              <input type="date" class="form-control" name="dueDate" value="${escapeHtml(msToEdit?.dueDate || "2026-12-15")}" required />
            </div>
            <div class="form-group">
              <label class="form-label">Giờ hạn nộp</label>
              <input type="time" class="form-control" name="dueTime" value="${escapeHtml(msToEdit?.dueTime || "23:59")}" required />
            </div>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-modal-close>Hủy</button>
        <button type="submit" form="ms-editor-form" class="btn btn-primary">Lưu mốc báo cáo</button>
      `,
      onMount: (root, close) => {
        root
          .querySelector("#ms-editor-form")
          .addEventListener("submit", (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const res = saveMilestone({
              milestoneId: msToEdit?.id || null,
              groupId: activeGroup.id,
              title: String(fd.get("title") || ""),
              description: String(fd.get("description") || ""),
              dueDate: String(fd.get("dueDate") || ""),
              dueTime: String(fd.get("dueTime") || "23:59"),
              lecturer: lec,
              actor: user,
            });
            if (!res.ok) {
              showToast(res.error, "danger");
              return;
            }
            selectedMilestoneId = res.milestoneId;
            close();
            showToast(
              "Đã lưu mốc báo cáo và gửi thông báo nhắc việc.",
              "success",
            );
            renderProgressView(container);
          });
      },
    });
  };

  const newMsBtn = container.querySelector("#btn-new-milestone");
  if (newMsBtn) newMsBtn.onclick = () => openMilestoneModal(null);

  const editMsBtn = container.querySelector("#btn-edit-ms");
  if (editMsBtn && activeMs)
    editMsBtn.onclick = () => openMilestoneModal(activeMs);

  const submitForm = container.querySelector("#submit-report-form");
  if (submitForm && activeMs) {
    submitForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const stuProfile = getCurrentStudentProfile();
      const fileInput = container.querySelector("#ms-file-input");
      const linkVal = container.querySelector("#ms-link-input").value.trim();
      const noteVal = container.querySelector("#ms-note-input").value.trim();
      const file = fileInput?.files?.[0] || null;

      if (!file && !linkVal) {
        showToast(
          "Vui lòng chọn tệp (Word/PDF/ZIP) hoặc nhập đường dẫn liên kết.",
          "danger",
        );
        return;
      }

      let submitType = "link";
      let fileDataUrl = null;
      if (file) {
        const check = validateUploadFile(file);
        if (!check.valid) {
          showToast(check.message, "danger");
          return;
        }
        submitType = "file";
        fileDataUrl = await readFileAsSmallPreview(file);
      }

      const res = submitMilestoneReport({
        milestoneId: activeMs.id,
        student: stuProfile,
        actor: user,
        submitType,
        file,
        fileDataUrl,
        linkUrl: linkVal,
        note: noteVal,
      });
      if (!res.ok) {
        showToast(res.error, "danger");
        return;
      }
      showToast(
        `Đã nộp báo cáo thành công (phiên bản v${res.version}).`,
        "success",
      );
      renderProgressView(container);
    });
  }

  container.querySelectorAll("[data-dl-version]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const verNum = Number(btn.getAttribute("data-dl-version"));
      const ver = activeMs?.submissions?.find((v) => v.version === verNum);
      if (ver) {
        downloadTextOrDataUrl(
          ver.fileName,
          ver.fileDataUrl,
          `Báo cáo mốc "${activeMs.title}" - Phiên bản v${ver.version} - Ghi chú: ${ver.note || "Không có"}`,
        );
      }
    });
  });

  const gradeForm = container.querySelector("#lecturer-grade-form");
  if (gradeForm && activeMs) {
    gradeForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const lecProfile = getCurrentLecturerProfile();
      const score = container.querySelector("#grade-score-input").value;
      const commentText = container.querySelector("#grade-comment-input").value;
      const res = gradeAndCommentMilestone({
        milestoneId: activeMs.id,
        score,
        commentText,
        lecturer: lecProfile,
        actor: user,
      });
      if (!res.ok) {
        showToast(res.error, "danger");
        return;
      }
      showToast("Đã lưu điểm đánh giá và nhận xét.", "success");
      renderProgressView(container);
    });
  }

  const replyForm = container.querySelector("#reply-comment-form");
  if (replyForm && activeMs) {
    replyForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = container.querySelector("#reply-input").value;
      const res = replyToMilestoneComment({
        milestoneId: activeMs.id,
        content: val,
        actor: user,
      });
      if (!res.ok) {
        showToast(res.error, "danger");
        return;
      }
      renderProgressView(container);
    });
  }
}

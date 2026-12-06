import { getCurrentUser, getCurrentLecturerProfile } from "../core/auth.js";
import { getState } from "../core/store.js";
import { escapeHtml } from "../core/utils.js";
import {
  getActivePeriod,
  getLecturerActiveTheses,
  computeEffectiveThesisStatus,
  checkThesisDuplicates,
  canLecturerEditThesis,
  saveOrSubmitThesis,
} from "../services/thesisService.js";
import { showToast } from "../components/toast.js";

let editingThesisId = null;

export function renderLecturerThesesView(container) {
  const user = getCurrentUser();
  const lec = getCurrentLecturerProfile();
  const db = getState();
  if (!user || !lec) return;

  const activePeriod = getActivePeriod(db);
  const activeTheses = getLecturerActiveTheses(
    db,
    lec.lecturerId,
    activePeriod?.id,
  );
  const maxLimit = db.settings.maxActiveThesesPerLecturer || 5;
  const maxStudentsLimit = db.settings.maxStudentsPerThesisLimit || 3;
  const isAtLimit = activeTheses.length >= maxLimit;

  const myPeriodTheses = db.theses.filter(
    (t) =>
      t.lecturerId === lec.lecturerId &&
      t.registrationPeriodId === activePeriod?.id,
  );
  const editingThesis = editingThesisId
    ? myPeriodTheses.find((t) => t.id === editingThesisId)
    : null;
  const canCreateNew = !isAtLimit || Boolean(editingThesis);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Đề xuất &amp; Quản lý đề tài (${escapeHtml(activePeriod?.name || "")})</h2>
        <p>Đề tài mới hoặc chỉnh sửa phải qua Ban chủ nhiệm Khoa công nhận trước khi hiển thị cho sinh viên đăng ký.</p>
      </div>
      <div class="flex items-center gap-2">
        <span class="badge ${isAtLimit ? "badge-danger" : "badge-primary"}" style="font-size:0.86rem;">
          Hạn mức đợt: ${activeTheses.length} / ${maxLimit} đề tài hiệu lực
        </span>
      </div>
    </div>

    ${
      isAtLimit && !editingThesis
        ? `<div class="alert alert-danger mb-4">
             <div>
               <strong>Đã khóa chức năng tạo đề tài mới:</strong> Bạn đang có <strong>${activeTheses.length}/${maxLimit}</strong> đề tài còn hiệu lực (Chờ Khoa duyệt hoặc Đã công nhận) trong ${escapeHtml(activePeriod?.name || "")}. Theo quy định của Khoa, giảng viên không được đề xuất vượt quá ${maxLimit} đề tài trong một đợt.
             </div>
           </div>`
        : `<div class="alert alert-info mb-4">
             <div>
               Còn <strong>${Math.max(0, maxLimit - activeTheses.length)} suất</strong> đề xuất trong đợt này. Hệ thống tự động kiểm tra trùng lặp theo tên, lĩnh vực và từ khóa với đề tài cùng đợt và các khóa trước.
             </div>
           </div>`
    }

    <div class="card mb-4">
      <div class="card-header">
        <h3 class="card-title">
          ${editingThesis ? `Chỉnh sửa đề tài ${escapeHtml(editingThesis.id)}` : "Khởi tạo đề tài mới"}
        </h3>
        ${editingThesis ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-cancel-edit">Hủy chỉnh sửa</button>` : ""}
      </div>

      ${
        !canCreateNew
          ? `<p class="text-muted mb-0">Biểu mẫu tạo đề tài mới đang tạm khóa do đã đạt hạn mức ${maxLimit}/${maxLimit} đề tài còn hiệu lực.</p>`
          : `
        <form id="thesis-proposal-form">
          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label" for="prop-title">Tên đề tài <span class="required">*</span></label>
              <input id="prop-title" type="text" class="form-control" value="${escapeHtml(editingThesis?.title || "")}" placeholder="VD: Xây dựng hệ thống..." required />
            </div>
            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label" for="prop-field">Lĩnh vực nghiên cứu <span class="required">*</span></label>
                <select id="prop-field" class="form-control">
                  ${[
                    "AI & Khoa học dữ liệu",
                    "Công nghệ phần mềm",
                    "Hệ thống thông tin",
                    "IoT & Hệ thống nhúng",
                    "An toàn thông tin",
                  ]
                    .map(
                      (f) =>
                        `<option value="${f}" ${editingThesis?.field === f ? "selected" : ""}>${f}</option>`,
                    )
                    .join("")}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label" for="prop-max-stu">Số SV tối đa (1–${maxStudentsLimit}) <span class="required">*</span></label>
                <input id="prop-max-stu" type="number" min="1" max="${maxStudentsLimit}" class="form-control" value="${editingThesis?.maxStudents || 2}" required />
              </div>
            </div>
          </div>

          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label" for="prop-skills">Kỹ năng đầu vào yêu cầu (ngăn cách dấu phẩy) <span class="required">*</span></label>
              <input id="prop-skills" type="text" class="form-control" value="${escapeHtml((editingThesis?.requiredSkills || []).join(", "))}" placeholder="VD: Python, Machine Learning, React, SQL" />
            </div>
            <div class="form-group">
              <label class="form-label" for="prop-keywords">Từ khóa tìm kiếm &amp; kiểm tra trùng lặp (dấu phẩy)</label>
              <input id="prop-keywords" type="text" class="form-control" value="${escapeHtml((editingThesis?.keywords || []).join(", "))}" placeholder="VD: NLP, Sentiment Analysis, PhoBERT" />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="prop-desc">Mô tả đề tài &amp; Phạm vi nghiên cứu <span class="required">*</span></label>
            <textarea id="prop-desc" class="form-control">${escapeHtml(editingThesis?.description || "")}</textarea>
          </div>

          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label" for="prop-obj">Mục tiêu đầu ra <span class="required">*</span></label>
              <textarea id="prop-obj" class="form-control">${escapeHtml(editingThesis?.objectives || "")}</textarea>
            </div>
            <div class="form-group">
                            <label class="form-label" for="prop-prod">Sản phẩm dự kiến <span class="required">*</span></label>
              <textarea id="prop-prod" class="form-control" required>${escapeHtml(editingThesis?.expectedProducts || "")}</textarea>
            </div>
          </div>

          <div id="dup-check-result" class="mb-3"></div>

          <div class="form-group">
            <label class="form-label" for="prop-diff">Giải trình điểm khác biệt / kế thừa (bắt buộc nếu có cảnh báo trùng lặp)</label>
            <textarea id="prop-diff" class="form-control" placeholder="Nêu rõ điểm mới về phạm vi, dữ liệu, công nghệ hoặc đối tượng áp dụng so với đề tài tương đồng...">${escapeHtml(editingThesis?.differentiationNote || "")}</textarea>
          </div>

          <div class="flex justify-between flex-wrap gap-2">
            <button type="button" class="btn btn-soft" id="btn-check-dup">Kiểm tra trùng lặp ngay</button>
            <div class="flex gap-2">
              <button type="button" class="btn btn-secondary" id="btn-save-draft">Giữ bản nháp</button>
              <button type="submit" class="btn btn-primary">Lưu &amp; Gửi Khoa duyệt</button>
            </div>
          </div>
        </form>
      `
      }
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Danh sách đề tài của tôi trong đợt (${myPeriodTheses.length})</h3>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên đề tài</th>
              <th>Lĩnh vực</th>
              <th>Chỉ tiêu</th>
              <th>Trạng thái</th>
              <th>Phản hồi của Khoa</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${
              myPeriodTheses.length
                ? myPeriodTheses
                    .map((t) => {
                      const eff = computeEffectiveThesisStatus(t, db);
                      const editable = canLecturerEditThesis(t, db);
                      return `
                        <tr>
                          <td class="mono font-semibold">${escapeHtml(t.id)}</td>
                          <td>${escapeHtml(t.title)}</td>
                          <td class="text-xs">${escapeHtml(t.field)}</td>
                          <td>${(t.registeredStudents || []).length}/${t.maxStudents}</td>
                          <td><span class="badge ${eff.badge}">${escapeHtml(eff.label)}</span></td>
                          <td class="text-xs">
                            ${t.decisionDocRef ? `<div><strong>${escapeHtml(t.decisionDocRef)}</strong></div>` : ""}
                            ${escapeHtml(t.facultyNote || "—")}
                          </td>
                          <td>
                            ${
                              editable
                                ? `<button type="button" class="btn btn-secondary btn-sm" data-edit-thesis="${t.id}">Chỉnh sửa</button>`
                                : '<span class="text-xs text-muted">Đã khóa sửa (đã có SV ĐK)</span>'
                            }
                          </td>
                        </tr>
                      `;
                    })
                    .join("")
                : '<tr><td colspan="7" class="text-center text-muted">Chưa có đề tài nào.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  const cancelEdit = container.querySelector("#btn-cancel-edit");
  if (cancelEdit) {
    cancelEdit.onclick = () => {
      editingThesisId = null;
      renderLecturerThesesView(container);
    };
  }

  container.querySelectorAll("[data-edit-thesis]").forEach((btn) => {
    btn.addEventListener("click", () => {
      editingThesisId = btn.getAttribute("data-edit-thesis");
      renderLecturerThesesView(container);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  const form = container.querySelector("#thesis-proposal-form");
  if (!form) return;

  const collectPayload = () => {
    const parseList = (str) =>
      String(str || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    return {
      title: container.querySelector("#prop-title").value,
      field: container.querySelector("#prop-field").value,
      maxStudents: Number(container.querySelector("#prop-max-stu").value),
      requiredSkills: parseList(container.querySelector("#prop-skills").value),
      keywords: parseList(container.querySelector("#prop-keywords").value),
      description: container.querySelector("#prop-desc").value,
      objectives: container.querySelector("#prop-obj").value,
      expectedProducts: container.querySelector("#prop-prod").value,
      differentiationNote: container.querySelector("#prop-diff").value,
    };
  };

  const renderDupBox = (dupResult) => {
    const box = container.querySelector("#dup-check-result");
    if (!box) return;
    if (!dupResult.hasWarnings) {
      box.innerHTML = `<div class="alert alert-success mb-0"><div class="text-xs">Kiểm tra tự động: Không phát hiện đề tài trùng lặp hoặc tương đồng cao.</div></div>`;
      return;
    }
    box.innerHTML = `
      <div class="alert ${dupResult.exactSamePeriod ? "alert-danger" : "alert-warning"} mb-0" style="flex-direction:column;">
        <div>
          <strong>${dupResult.exactSamePeriod ? "CHẶN GỬI DUYỆT — Trùng hoàn toàn tên đề tài trong cùng đợt!" : "Cảnh báo tương đồng — Cần nhập giải trình điểm khác biệt:"}</strong>
        </div>
        <div class="table-wrap w-full mt-2">
          <table class="data-table">
            <thead>
              <tr><th>Mã</th><th>Tên đề tài tương tự</th><th>Giảng viên</th><th>Đợt</th><th>Độ tương đồng</th></tr>
            </thead>
            <tbody>
              ${dupResult.matches
                .slice(0, 5)
                .map(
                  (m) => `
                <tr>
                  <td class="mono">${escapeHtml(m.thesisId)}</td>
                  <td>${escapeHtml(m.title)}</td>
                  <td class="text-xs">${escapeHtml(m.lecturerName)}</td>
                  <td class="text-xs">${escapeHtml(m.periodName)}</td>
                  <td><span class="badge ${m.exactTitle ? "badge-danger" : "badge-warning"}">${m.score}%</span></td>
                </tr>
              `,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  };

  container.querySelector("#btn-check-dup").onclick = () => {
    const p = collectPayload();
    if (!p.title.trim()) {
      showToast("Nhập tên đề tài để kiểm tra trùng lặp.", "warning");
      return;
    }
    const res = checkThesisDuplicates(
      { ...p, registrationPeriodId: activePeriod?.id },
      getState(),
      editingThesisId,
    );
    renderDupBox(res);
  };

  const handleSave = (submitToFaculty) => {
    const payload = collectPayload();
    const res = saveOrSubmitThesis({
      thesisId: editingThesisId,
      lecturerId: lec.lecturerId,
      payload,
      submitToFaculty,
      actor: user,
    });
    if (res.dupResult && res.dupResult.hasWarnings) {
      renderDupBox(res.dupResult);
    }
    if (!res.ok) {
      showToast(res.error, "danger");
      return;
    }
    editingThesisId = null;
    showToast(
      submitToFaculty
        ? `Đã gửi đề tài ${res.thesisId} lên Khoa chờ xét duyệt.`
        : `Đã lưu bản nháp đề tài ${res.thesisId}.`,
      "success",
    );
    renderLecturerThesesView(container);
  };

  container.querySelector("#btn-save-draft").onclick = () => handleSave(false);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    handleSave(true);
  });
}

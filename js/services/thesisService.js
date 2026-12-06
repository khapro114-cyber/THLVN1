import {
  getState,
  mutateState,
  pushNotification,
  pushAuditLog,
} from "../core/store.js";
import {
  computeThesisSimilarity,
  generateId,
  normalizeVi,
} from "../core/utils.js";

export function getActivePeriod(db = getState()) {
  return (
    db.registrationPeriods.find((p) => p.id === db.activePeriodId) ||
    db.registrationPeriods.find((p) => p.isActive) ||
    db.registrationPeriods[0]
  );
}

export function isWithinRegistrationWindow(period, now = new Date()) {
  if (!period || !period.isActive) return false;
  const start = new Date(period.startDate);
  const end = new Date(period.endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()))
    return false;
  return now >= start && now <= end;
}

export function getLecturerActiveTheses(db, lecturerId, periodId = null) {
  const targetPeriodId = periodId || getActivePeriod(db)?.id;
  return db.theses.filter(
    (t) =>
      t.lecturerId === lecturerId &&
      t.registrationPeriodId === targetPeriodId &&
      t.status !== "draft" &&
      t.status !== "rejected",
  );
}

export function syncLecturerActiveCounts(db) {
  const activePeriodId = getActivePeriod(db)?.id;
  db.lecturers.forEach((lec) => {
    lec.activeThesisCount = getLecturerActiveTheses(
      db,
      lec.lecturerId,
      activePeriodId,
    ).length;
  });
}

export function computeEffectiveThesisStatus(thesis, db = getState()) {
  const period = db.registrationPeriods.find(
    (p) => p.id === thesis.registrationPeriodId,
  );
  const acceptedCount = (thesis.registeredStudents || []).length;
  const remainingSlots = Math.max(0, (thesis.maxStudents || 1) - acceptedCount);

  switch (thesis.status) {
    case "draft":
      return {
        key: "draft",
        label: "Bản nháp",
        badge: "badge-neutral",
        canRegister: false,
        remainingSlots,
      };
    case "pending_review":
      return {
        key: "pending_review",
        label: "Chờ Khoa duyệt",
        badge: "badge-warning",
        canRegister: false,
        remainingSlots,
      };
    case "needs_revision":
      return {
        key: "needs_revision",
        label: "Yêu cầu chỉnh sửa",
        badge: "badge-warning",
        canRegister: false,
        remainingSlots,
      };
    case "rejected":
      return {
        key: "rejected",
        label: "Bị từ chối",
        badge: "badge-danger",
        canRegister: false,
        remainingSlots,
      };
    case "closed":
      return {
        key: "closed",
        label: "Đã đóng",
        badge: "badge-neutral",
        canRegister: false,
        remainingSlots: 0,
      };
    case "approved": {
      if (remainingSlots <= 0) {
        return {
          key: "full",
          label: "Đã đủ chỗ",
          badge: "badge-danger",
          canRegister: false,
          remainingSlots: 0,
        };
      }
      if (isWithinRegistrationWindow(period)) {
        return {
          key: "open",
          label: "Đang mở đăng ký",
          badge: "badge-success",
          canRegister: true,
          remainingSlots,
        };
      }
      return {
        key: "approved",
        label: "Đã công nhận (Ngoài hạn ĐK)",
        badge: "badge-info",
        canRegister: false,
        remainingSlots,
      };
    }
    default:
      return {
        key: "unknown",
        label: thesis.status,
        badge: "badge-neutral",
        canRegister: false,
        remainingSlots,
      };
  }
}

/**
 * Layer 1 Duplicate Detection: compares title (case & accent insensitive),
 * field and keywords against active theses in same period and past cohorts.
 */
export function checkThesisDuplicates(
  candidate,
  db = getState(),
  excludeThesisId = null,
) {
  const activePeriodId =
    candidate.registrationPeriodId || getActivePeriod(db)?.id;
  const matches = [];
  let exactSamePeriod = false;

  db.theses.forEach((existing) => {
    if (existing.id === excludeThesisId) return;
    if (existing.status === "draft" || existing.status === "rejected") return;

    const { exactTitle, score } = computeThesisSimilarity(candidate, existing);
    const samePeriod = existing.registrationPeriodId === activePeriodId;

    if (exactTitle && samePeriod) {
      exactSamePeriod = true;
    }

    if (exactTitle || score >= 45) {
      const lecturerUser = db.users.find((u) => {
        const lec = db.lecturers.find(
          (l) => l.lecturerId === existing.lecturerId,
        );
        return lec && u.id === lec.userId;
      });
      const period = db.registrationPeriods.find(
        (p) => p.id === existing.registrationPeriodId,
      );
      matches.push({
        thesisId: existing.id,
        title: existing.title,
        field: existing.field,
        lecturerName: lecturerUser?.fullName || existing.lecturerId,
        periodName: period?.name || existing.registrationPeriodId,
        samePeriod,
        exactTitle,
        score,
        submittedAt: existing.submittedAt || existing.createdAt,
      });
    }
  });

  matches.sort((a, b) => b.score - a.score);
  return {
    exactSamePeriod,
    hasWarnings: matches.length > 0,
    matches,
  };
}

export function canLecturerEditThesis(thesis, db = getState()) {
  if (!thesis) return false;
  if (thesis.status === "draft" || thesis.status === "needs_revision")
    return true;
  if (thesis.status === "rejected" || thesis.status === "closed") return false;
  // Approved or pending_review: only editable when NO student has registered yet
  const hasAnyRegistration =
    (thesis.registeredStudents || []).length > 0 ||
    db.registrations.some(
      (r) => r.thesisId === thesis.id && r.status !== "rejected_lecturer",
    );
  return !hasAnyRegistration;
}

export function saveOrSubmitThesis({
  thesisId = null,
  lecturerId,
  payload,
  submitToFaculty = false,
  actor,
}) {
  const db = getState();
  const activePeriod = getActivePeriod(db);
  const maxLimit = db.settings.maxActiveThesesPerLecturer || 5;
  const maxStudentsLimit = db.settings.maxStudentsPerThesisLimit || 3;

  // Validate required fields when submitting (and basic title even for draft)
  const title = (payload.title || "").trim();
  if (!title) {
    return { ok: false, error: "Tên đề tài không được để trống." };
  }

  const maxStudents = Number(payload.maxStudents);
  if (
    !payload.field ||
    !payload.description?.trim() ||
    !payload.objectives?.trim() ||
    !payload.expectedProducts?.trim() ||
    !(payload.requiredSkills || []).length
  ) {
    return {
      ok: false,
      error:
        "Vui lòng điền đầy đủ: Tên đề tài, Lĩnh vực, Mô tả, Kỹ năng đầu vào, Mục tiêu đầu ra và Sản phẩm dự kiến.",
    };
  }
  if (
    !Number.isInteger(maxStudents) ||
    maxStudents < 1 ||
    maxStudents > maxStudentsLimit
  ) {
    return {
      ok: false,
      error: `Số sinh viên tối đa phải từ 1 đến ${maxStudentsLimit} (theo khung quy định Khoa).`,
    };
  }

  const existing = thesisId ? db.theses.find((t) => t.id === thesisId) : null;
  if (existing && existing.lecturerId !== lecturerId) {
    return {
      ok: false,
      error: "Bạn không có quyền chỉnh sửa đề tài của giảng viên khác.",
    };
  }
  if (existing && !canLecturerEditThesis(existing, db)) {
    return {
      ok: false,
      error: "Không thể chỉnh sửa đề tài đã có sinh viên đăng ký hoặc đã đóng.",
    };
  }

  // Enforce 5-thesis active limit when creating or submitting from draft
  const activeTheses = getLecturerActiveTheses(db, lecturerId, activePeriod.id);
  const alreadyCounted =
    existing && existing.status !== "draft" && existing.status !== "rejected";
  if (submitToFaculty && !alreadyCounted && activeTheses.length >= maxLimit) {
    return {
      ok: false,
      error: `Bạn đã đạt giới hạn tối đa ${maxLimit} đề tài còn hiệu lực trong ${activePeriod.name}. Không thể gửi thêm đề tài mới.`,
    };
  }

  const dupResult = checkThesisDuplicates(
    {
      title,
      field: payload.field,
      keywords: payload.keywords || [],
      registrationPeriodId: activePeriod.id,
    },
    db,
    existing?.id || null,
  );

  if (submitToFaculty && dupResult.exactSamePeriod) {
    return {
      ok: false,
      error:
        "Tên đề tài trùng hoàn toàn với đề tài đã tồn tại trong cùng đợt. Hệ thống chặn gửi duyệt; vui lòng đổi tên hoặc điều chỉnh nội dung.",
      dupResult,
    };
  }

  if (
    submitToFaculty &&
    dupResult.hasWarnings &&
    !(payload.differentiationNote || "").trim()
  ) {
    return {
      ok: false,
      error:
        "Phát hiện đề tài tương đồng. Vui lòng nhập rõ giải trình điểm khác biệt (phạm vi, công nghệ, đối tượng) trước khi gửi Khoa.",
      dupResult,
    };
  }

  const nowIso = new Date().toISOString();
  let savedId = existing?.id;

  mutateState((draft) => {
    const nextStatus = submitToFaculty ? "pending_review" : "draft";
    if (existing) {
      const target = draft.theses.find((t) => t.id === existing.id);
      target.title = title;
      target.field = payload.field || target.field;
      target.keywords = payload.keywords || [];
      target.description = payload.description || "";
      target.objectives = payload.objectives || "";
      target.expectedProducts = payload.expectedProducts || "";
      target.requiredSkills = payload.requiredSkills || [];
      target.maxStudents =
        Number.isInteger(maxStudents) && maxStudents > 0
          ? maxStudents
          : target.maxStudents;
      target.differentiationNote = payload.differentiationNote || "";
      target.status = nextStatus;
      if (submitToFaculty) {
        target.facultyDecision = null;
        target.submittedAt = target.submittedAt || nowIso;
      }
    } else {
      const num = draft.theses.length + 1;
      savedId = `DT-${String(num).padStart(3, "0")}`;
      while (draft.theses.some((t) => t.id === savedId)) {
        savedId = generateId("DT");
      }
      draft.theses.unshift({
        id: savedId,
        title,
        field: payload.field || "Công nghệ phần mềm",
        keywords: payload.keywords || [],
        description: payload.description || "",
        objectives: payload.objectives || "",
        expectedProducts: payload.expectedProducts || "",
        requiredSkills: payload.requiredSkills || [],
        lecturerId,
        maxStudents:
          Number.isInteger(maxStudents) && maxStudents > 0 ? maxStudents : 2,
        registeredStudents: [],
        status: nextStatus,
        facultyDecision: null,
        decisionDocRef: "",
        decisionDate: "",
        decisionUnit: "",
        facultyNote: "",
        differentiationNote: payload.differentiationNote || "",
        registrationPeriodId: activePeriod.id,
        createdAt: nowIso,
        submittedAt: submitToFaculty ? nowIso : null,
      });
    }

    syncLecturerActiveCounts(draft);

    if (submitToFaculty) {
      draft.users
        .filter((u) => u.role === "admin")
        .forEach((adminUser) => {
          pushNotification(draft, {
            userId: adminUser.id,
            title: `Đề tài mới chờ Khoa duyệt: ${savedId}`,
            message: `${actor.fullName} đã gửi đề tài "${title}" lên hệ thống.`,
            link: "#/admin-review",
          });
        });
      pushAuditLog(draft, {
        actorId: actor.id,
        actorName: actor.fullName,
        action: "Gửi đề tài lên Khoa xét duyệt",
        targetId: savedId,
        detail: `Đề tài "${title}" chuyển trạng thái Chờ Khoa duyệt.`,
      });
    }
  });

  return { ok: true, thesisId: savedId, dupResult };
}

/**
 * Admin records Faculty Board decision (Công nhận / Yêu cầu sửa / Từ chối).
 */
export function recordFacultyDecision({
  thesisId,
  decision, // 'approved' | 'needs_revision' | 'rejected'
  decisionDocRef,
  decisionDate,
  decisionUnit = "Ban chủ nhiệm Khoa CNTT",
  facultyNote,
  evidenceName = "",
  adminUser,
}) {
  if (!adminUser || adminUser.role !== "admin") {
    return {
      ok: false,
      error:
        "Chỉ Admin (Giáo vụ Khoa) mới được ghi nhận kết quả phê duyệt của Khoa.",
    };
  }
  if (!["approved", "needs_revision", "rejected"].includes(decision)) {
    return { ok: false, error: "Kết quả phê duyệt không hợp lệ." };
  }
  if (!decisionDocRef?.trim() || !facultyNote?.trim()) {
    return {
      ok: false,
      error:
        "Vui lòng nhập số/tham chiếu văn bản Khoa và lý do/nội dung kết luận.",
    };
  }

  const db = getState();
  const thesis = db.theses.find((t) => t.id === thesisId);
  if (!thesis) return { ok: false, error: "Không tìm thấy đề tài." };

  const decisionLabels = {
    approved: "Công nhận",
    needs_revision: "Yêu cầu sửa",
    rejected: "Từ chối",
  };

  mutateState((draft) => {
    const target = draft.theses.find((t) => t.id === thesisId);
    target.status = decision;
    target.facultyDecision = decision;
    target.decisionDocRef = decisionDocRef.trim();
    target.decisionDate = decisionDate || new Date().toISOString().slice(0, 10);
    target.decisionUnit = decisionUnit.trim() || "Ban chủ nhiệm Khoa CNTT";
    target.facultyNote = facultyNote.trim();
    if (evidenceName) target.decisionEvidenceName = evidenceName;

    syncLecturerActiveCounts(draft);

    const lecturer = draft.lecturers.find(
      (l) => l.lecturerId === target.lecturerId,
    );
    if (lecturer) {
      pushNotification(draft, {
        userId: lecturer.userId,
        title: `Kết quả duyệt đề tài ${target.id}: ${decisionLabels[decision]}`,
        message: `Văn bản ${target.decisionDocRef}: ${target.facultyNote}`,
        link: "#/lecturer-theses",
      });
    }

    pushAuditLog(draft, {
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      action: `Ghi nhận quyết định Khoa: ${decisionLabels[decision]}`,
      targetId: target.id,
      detail: `Văn bản ${target.decisionDocRef} (${target.decisionDate}) — ${target.facultyNote}`,
    });
  });

  return { ok: true };
}

export function getThesisDisplayMeta(thesis, db = getState()) {
  const lec = db.lecturers.find((l) => l.lecturerId === thesis.lecturerId);
  const lecUser = lec ? db.users.find((u) => u.id === lec.userId) : null;
  const period = db.registrationPeriods.find(
    (p) => p.id === thesis.registrationPeriodId,
  );
  const effective = computeEffectiveThesisStatus(thesis, db);
  return {
    lecturer: lec,
    lecturerName: lecUser?.fullName || thesis.lecturerId,
    lecturerTitle: lec ? `${lec.degree} • ${lec.academicTitle}` : "",
    periodName: period?.name || thesis.registrationPeriodId,
    effective,
  };
}

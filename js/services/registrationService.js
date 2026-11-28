import { getState, mutateState, pushNotification, pushAuditLog } from '../core/store.js';
import { generateId } from '../core/utils.js';
import { computeEffectiveThesisStatus, getActivePeriod, getLecturerActiveTheses } from './thesisService.js';

export function getStudentRegistrationEligibility(student, thesis, db = getState()) {
  if (!student) {
    return { eligible: false, reason: 'Chỉ tài khoản Sinh viên mới có thể đăng ký đề tài.' };
  }
  if (!student.skills || student.skills.length === 0) {
    return {
      eligible: false,
      code: 'MISSING_SKILLS',
      reason: 'Bạn cần cập nhật danh sách Kỹ năng chuyên môn trong Hồ sơ cá nhân trước khi đăng ký đề tài.',
    };
  }

  const effective = computeEffectiveThesisStatus(thesis, db);
  if (!effective.canRegister) {
    if (effective.key === 'full') {
      return { eligible: false, reason: 'Đề tài này đã đủ chỉ tiêu sinh viên.' };
    }
    if (thesis.status !== 'approved') {
      return { eligible: false, reason: 'Đề tài chưa được Khoa công nhận nên chưa thể đăng ký.' };
    }
    return { eligible: false, reason: 'Hiện không nằm trong thời gian mở đăng ký của đợt.' };
  }

  // Cannot register a second time if already preliminary-accepted or officially assigned
  const activePeriod = getActivePeriod(db);
  const periodThesisIds = new Set(
    db.theses.filter((t) => t.registrationPeriodId === activePeriod.id).map((t) => t.id)
  );
  const existingAcceptedOrOfficial = db.registrations.find(
    (r) =>
      r.studentId === student.studentId &&
      periodThesisIds.has(r.thesisId) &&
      (r.status === 'approved_guidance' || r.status === 'assigned_official')
  );
  if (existingAcceptedOrOfficial) {
    return {
      eligible: false,
      reason: `Bạn đã được chấp thuận/giao ở đề tài ${existingAcceptedOrOfficial.thesisId}, không thể đăng ký thêm đề tài khác.`,
    };
  }

  const duplicatePending = db.registrations.find(
    (r) =>
      r.studentId === student.studentId &&
      r.thesisId === thesis.id &&
      r.status === 'pending_lecturer'
  );
  if (duplicatePending) {
    return { eligible: false, reason: 'Bạn đã gửi nguyện vọng cho đề tài này và đang chờ giảng viên xét duyệt.' };
  }

  return { eligible: true, reason: 'Đủ điều kiện gửi nguyện vọng.' };
}

export function submitRegistration({ student, thesisId, message, additionalIdea, attachmentName = '', attachmentDataUrl = null, actor }) {
  const db = getState();
  const thesis = db.theses.find((t) => t.id === thesisId);
  if (!thesis) return { ok: false, error: 'Không tìm thấy đề tài.' };

  const check = getStudentRegistrationEligibility(student, thesis, db);
  if (!check.eligible) {
    return { ok: false, error: check.reason };
  }
  if (!message?.trim()) {
    return { ok: false, error: 'Vui lòng nhập lời nhắn gửi giảng viên hướng dẫn.' };
  }

  const regId = generateId('REG');
  const nowIso = new Date().toISOString();

  mutateState((draft) => {
    draft.registrations.unshift({
      id: regId,
      studentId: student.studentId,
      thesisId: thesis.id,
      lecturerId: thesis.lecturerId,
      message: message.trim(),
      additionalIdea: (additionalIdea || '').trim(),
      attachmentName,
      attachmentDataUrl,
      status: 'pending_lecturer',
      rejectReason: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const lec = draft.lecturers.find((l) => l.lecturerId === thesis.lecturerId);
    if (lec) {
      pushNotification(draft, {
        userId: lec.userId,
        title: `Nguyện vọng mới cho đề tài ${thesis.id}`,
        message: `Sinh viên ${actor.fullName} (${student.studentId}) vừa đăng ký đề tài "${thesis.title}".`,
        link: '#/registrations',
      });
    }

    pushAuditLog(draft, {
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'Gửi nguyện vọng đăng ký đề tài',
      targetId: thesis.id,
      detail: `Mã nguyện vọng ${regId}.`,
    });
  });

  return { ok: true, registrationId: regId };
}

export function reviewRegistrationByLecturer({ registrationId, decision, rejectReason = '', lecturer, actor }) {
  const db = getState();
  const reg = db.registrations.find((r) => r.id === registrationId);
  if (!reg) return { ok: false, error: 'Không tìm thấy hồ sơ đăng ký.' };
  if (reg.lecturerId !== lecturer?.lecturerId) {
    return { ok: false, error: 'Bạn chỉ có quyền xét duyệt sinh viên đăng ký đề tài của mình.' };
  }
  if (reg.status !== 'pending_lecturer') {
    return { ok: false, error: 'Hồ sơ này đã được xử lý trước đó.' };
  }

  const thesis = db.theses.find((t) => t.id === reg.thesisId);
  if (!thesis || thesis.status !== 'approved') {
    return { ok: false, error: 'Chỉ được nhận hướng dẫn đối với đề tài đã được Khoa công nhận.' };
  }

  if (decision === 'approve') {
    if ((thesis.registeredStudents || []).length >= thesis.maxStudents) {
      return { ok: false, error: 'Đề tài đã đạt số lượng sinh viên tối đa, không thể chấp thuận thêm.' };
    }
    // Check if student already accepted elsewhere
    const otherAccepted = db.registrations.find(
      (r) =>
        r.id !== reg.id &&
        r.studentId === reg.studentId &&
        (r.status === 'approved_guidance' || r.status === 'assigned_official')
    );
    if (otherAccepted) {
      return { ok: false, error: `Sinh viên này đã được chấp thuận ở đề tài ${otherAccepted.thesisId}.` };
    }
  } else if (decision === 'reject') {
    if (!rejectReason?.trim()) {
      return { ok: false, error: 'Vui lòng nhập lý do từ chối để phản hồi cho sinh viên.' };
    }
  } else {
    return { ok: false, error: 'Thao tác không hợp lệ.' };
  }

  mutateState((draft) => {
    const targetReg = draft.registrations.find((r) => r.id === registrationId);
    const targetThesis = draft.theses.find((t) => t.id === targetReg.thesisId);
    const stu = draft.students.find((s) => s.studentId === targetReg.studentId);

    targetReg.updatedAt = new Date().toISOString();
    if (decision === 'approve') {
      targetReg.status = 'approved_guidance';
      if (!targetThesis.registeredStudents.includes(targetReg.studentId)) {
        targetThesis.registeredStudents.push(targetReg.studentId);
      }
      // Auto-reject any other pending applications of the same student in this period
      draft.registrations.forEach((other) => {
        if (other.id !== targetReg.id && other.studentId === targetReg.studentId && other.status === 'pending_lecturer') {
          other.status = 'rejected_lecturer';
          other.rejectReason = `Hệ thống tự đóng vì sinh viên đã được chấp thuận hướng dẫn tại đề tài ${targetThesis.id}.`;
          other.updatedAt = new Date().toISOString();
        }
      });

      if (stu) {
        pushNotification(draft, {
          userId: stu.userId,
          title: `Đã chấp thuận hướng dẫn sơ bộ (${targetThesis.id})`,
          message: `${actor.fullName} đã chấp thuận hướng dẫn sơ bộ. Kết quả chính thức sẽ có hiệu lực sau khi Giáo vụ trình Khoa ban hành Quyết định.`,
          link: '#/registrations',
        });
      }
      pushAuditLog(draft, {
        actorId: actor.id,
        actorName: actor.fullName,
        action: 'Chấp thuận hướng dẫn sơ bộ',
        targetId: targetReg.id,
        detail: `SV ${targetReg.studentId} vào đề tài ${targetThesis.id} (chờ QĐ Khoa).`,
      });
    } else {
      targetReg.status = 'rejected_lecturer';
      targetReg.rejectReason = rejectReason.trim();
      if (stu) {
        pushNotification(draft, {
          userId: stu.userId,
          title: `Nguyện vọng chưa được chấp nhận (${targetThesis.id})`,
          message: `Lý do từ ${actor.fullName}: ${targetReg.rejectReason}`,
          link: '#/registrations',
        });
      }
      pushAuditLog(draft, {
        actorId: actor.id,
        actorName: actor.fullName,
        action: 'Từ chối nguyện vọng đăng ký',
        targetId: targetReg.id,
        detail: `Lý do: ${targetReg.rejectReason}`,
      });
    }
  });

  return { ok: true };
}

/**
 * Admin anomaly checks prior to Faculty official assignment decision.
 */
export function detectAssignmentAnomalies(db = getState()) {
  const activePeriod = getActivePeriod(db);
  const periodTheses = db.theses.filter((t) => t.registrationPeriodId === activePeriod.id);
  const periodThesisIds = new Set(periodTheses.map((t) => t.id));

  // 1. Students without preliminary approval or official assignment
  const assignedOrApprovedStudents = new Set(
    db.registrations
      .filter((r) => periodThesisIds.has(r.thesisId) && (r.status === 'approved_guidance' || r.status === 'assigned_official'))
      .map((r) => r.studentId)
  );
  const unassignedStudents = db.students.filter((s) => {
    const u = db.users.find((usr) => usr.id === s.userId);
    return u && u.status === 'active' && !assignedOrApprovedStudents.has(s.studentId);
  });

  // 2. Duplicate group check (student appearing in >1 approved/official registrations or theses)
  const studentRegMap = new Map();
  db.registrations
    .filter((r) => periodThesisIds.has(r.thesisId) && (r.status === 'approved_guidance' || r.status === 'assigned_official'))
    .forEach((r) => {
      const arr = studentRegMap.get(r.studentId) || [];
      arr.push(r.thesisId);
      studentRegMap.set(r.studentId, arr);
    });
  const duplicateGroupStudents = [];
  studentRegMap.forEach((thesisIds, studentId) => {
    if (thesisIds.length > 1) {
      duplicateGroupStudents.push({ studentId, thesisIds });
    }
  });

  // 3. Lecturer exceeding 5 active theses
  const maxLimit = db.settings.maxActiveThesesPerLecturer || 5;
  const overloadedLecturers = db.lecturers
    .map((l) => ({
      lecturer: l,
      count: getLecturerActiveTheses(db, l.lecturerId, activePeriod.id).length,
    }))
    .filter((item) => item.count > maxLimit);

  return {
    unassignedStudents,
    duplicateGroupStudents,
    overloadedLecturers,
  };
}

/**
 * Admin confirms official Faculty assignment decision -> unlocks Progress Tracking.
 */
export function confirmOfficialAssignments({ registrationIds, decisionNumber, decisionDate, adminUser }) {
  if (!adminUser || adminUser.role !== 'admin') {
    return { ok: false, error: 'Chỉ Admin (Giáo vụ Khoa) mới có quyền xác nhận danh sách giao đề tài chính thức.' };
  }
  if (!registrationIds || registrationIds.length === 0) {
    return { ok: false, error: 'Vui lòng chọn ít nhất một sinh viên đã được GV chấp thuận sơ bộ.' };
  }
  if (!decisionNumber?.trim() || !decisionDate) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ Số quyết định giao đề tài và Ngày ban hành.' };
  }

  const db = getState();
  const anomalies = detectAssignmentAnomalies(db);
  if (anomalies.duplicateGroupStudents.length > 0) {
    return {
      ok: false,
      error: 'Phát hiện sinh viên trùng nhóm trong danh sách đối soát. Vui lòng xử lý trước khi xác nhận.',
    };
  }

  const nowIso = new Date().toISOString();
  const activePeriod = getActivePeriod(db);
  let createdCount = 0;

  mutateState((draft) => {
    registrationIds.forEach((regId) => {
      const reg = draft.registrations.find((r) => r.id === regId);
      if (!reg || reg.status !== 'approved_guidance') return;

      reg.status = 'assigned_official';
      reg.updatedAt = nowIso;

      const asnId = `ASN-${String(draft.assignments.length + 1).padStart(3, '0')}`;
      draft.assignments.push({
        id: asnId,
        registrationId: reg.id,
        studentId: reg.studentId,
        thesisId: reg.thesisId,
        lecturerId: reg.lecturerId,
        registrationPeriodId: activePeriod.id,
        decisionNumber: decisionNumber.trim(),
        decisionDate,
        confirmedBy: adminUser.id,
        confirmedAt: nowIso,
        status: 'official',
      });
      createdCount += 1;

      const stu = draft.students.find((s) => s.studentId === reg.studentId);
      const lec = draft.lecturers.find((l) => l.lecturerId === reg.lecturerId);
      if (stu) {
        pushNotification(draft, {
          userId: stu.userId,
          title: `Giao đề tài chính thức (${decisionNumber.trim()})`,
          message: `Bạn đã được giao chính thức đề tài ${reg.thesisId}. Chức năng Theo dõi tiến độ đã được mở.`,
          link: '#/progress',
        });
      }
      if (lec) {
        pushNotification(draft, {
          userId: lec.userId,
          title: `Xác nhận giao đề tài chính thức (${decisionNumber.trim()})`,
          message: `Sinh viên ${reg.studentId} thực hiện đề tài ${reg.thesisId} đã có quyết định chính thức.`,
          link: '#/progress',
        });
      }
    });

    if (createdCount > 0) {
      pushAuditLog(draft, {
        actorId: adminUser.id,
        actorName: adminUser.fullName,
        action: `Xác nhận giao đề tài chính thức (${decisionNumber.trim()})`,
        targetId: decisionNumber.trim(),
        detail: `Đã khóa và xác nhận ${createdCount} phân công chính thức theo QĐ ngày ${decisionDate}.`,
      });
    }
  });

  if (createdCount === 0) {
    return { ok: false, error: 'Không có hồ sơ hợp lệ ở trạng thái "Đã chấp thuận hướng dẫn" để xác nhận.' };
  }
  return { ok: true, count: createdCount };
}


import { getState, mutateState, pushNotification, pushAuditLog } from '../core/store.js';
import { generateId } from '../core/utils.js';

export function submitAdjustmentRequest({
  assignmentId,
  changeType, // 'change_title' | 'change_lecturer'
  proposedValue,
  reason,
  evidenceName = '',
  evidenceDataUrl = null,
  actor,
}) {
  const db = getState();
  const asn = db.assignments.find((a) => a.id === assignmentId && a.status === 'official');
  if (!asn) {
    return { ok: false, error: 'Chỉ nhóm đã được giao đề tài chính thức mới được gửi yêu cầu điều chỉnh.' };
  }

  // Check authorization
  const stu = db.students.find((s) => s.userId === actor.id);
  const lec = db.lecturers.find((l) => l.userId === actor.id);
  const isOwner =
    (actor.role === 'student' && stu?.studentId === asn.studentId) ||
    (actor.role === 'lecturer' && lec?.lecturerId === asn.lecturerId);
  if (!isOwner) {
    return { ok: false, error: 'Bạn không có quyền gửi yêu cầu điều chỉnh cho phân công này.' };
  }

  if (!proposedValue?.trim() || !reason?.trim()) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ nội dung đề xuất mới và lý do điều chỉnh.' };
  }

  const thesis = db.theses.find((t) => t.id === asn.thesisId);
  let oldValue = '';
  if (changeType === 'change_title') {
    oldValue = thesis?.title || asn.thesisId;
    if (proposedValue.trim() === oldValue.trim()) {
      return { ok: false, error: 'Tên đề tài đề xuất mới phải khác với tên hiện tại.' };
    }
  } else if (changeType === 'change_lecturer') {
    const oldLec = db.lecturers.find((l) => l.lecturerId === asn.lecturerId);
    const oldLecUser = oldLec ? db.users.find((u) => u.id === oldLec.userId) : null;
    oldValue = oldLecUser ? `${oldLec.lecturerId} - ${oldLecUser.fullName}` : asn.lecturerId;
    if (proposedValue.trim() === asn.lecturerId) {
      return { ok: false, error: 'Giảng viên đề xuất mới phải khác giảng viên hiện tại.' };
    }
  } else {
    return { ok: false, error: 'Loại điều chỉnh không hợp lệ.' };
  }

  const adjId = `ADJ-${String(db.adjustments.length + 1).padStart(3, '0')}`;
  const nowIso = new Date().toISOString();

  mutateState((draft) => {
    draft.adjustments.unshift({
      id: adjId,
      assignmentId: asn.id,
      requesterId: actor.id,
      requesterName: actor.fullName,
      requesterRole: actor.role,
      changeType,
      oldValue,
      proposedValue: proposedValue.trim(),
      reason: reason.trim(),
      evidenceName,
      evidenceDataUrl,
      status: 'pending_faculty',
      decisionDocRef: '',
      decisionDate: '',
      adminNote: '',
      createdAt: nowIso,
      history: [
        {
          timestamp: nowIso,
          actorName: `${actor.fullName} (${actor.role === 'student' ? 'Sinh viên' : 'Giảng viên'})`,
          action:
            changeType === 'change_title'
              ? 'Gửi yêu cầu điều chỉnh tên đề tài'
              : 'Gửi yêu cầu đổi giảng viên hướng dẫn',
          detail: `Lý do: ${reason.trim()}`,
        },
      ],
    });

    draft.users
      .filter((u) => u.role === 'admin')
      .forEach((adminUser) => {
        pushNotification(draft, {
          userId: adminUser.id,
          title: `Yêu cầu điều chỉnh sau phân công (${adjId})`,
          message: `${actor.fullName} đề nghị điều chỉnh cho phân công ${asn.id}.`,
          link: '#/adjustments',
        });
      });

    pushAuditLog(draft, {
      actorId: actor.id,
      actorName: actor.fullName,
      action: `Tạo yêu cầu điều chỉnh ${adjId}`,
      targetId: asn.id,
      detail: `${changeType}: "${oldValue}" -> "${proposedValue.trim()}"`,
    });
  });

  return { ok: true, adjustmentId: adjId };
}

export function processAdjustmentByAdmin({
  adjustmentId,
  nextStatus, // 'approved' | 'updated' | 'rejected'
  decisionDocRef,
  decisionDate,
  adminNote,
  adminUser,
}) {
  if (!adminUser || adminUser.role !== 'admin') {
    return { ok: false, error: 'Chỉ Admin (Giáo vụ Khoa) mới có quyền xử lý và cập nhật quyết định điều chỉnh.' };
  }
  if (!['approved', 'updated', 'rejected'].includes(nextStatus)) {
    return { ok: false, error: 'Trạng thái xử lý không hợp lệ.' };
  }
  if ((nextStatus === 'approved' || nextStatus === 'updated') && !decisionDocRef?.trim()) {
    return { ok: false, error: 'Vui lòng nhập Số văn bản quyết định của Khoa trước khi phê duyệt/cập nhật.' };
  }
  if (!adminNote?.trim()) {
    return { ok: false, error: 'Vui lòng nhập ghi chú / nội dung xử lý.' };
  }

  const db = getState();
  const adj = db.adjustments.find((a) => a.id === adjustmentId);
  if (!adj) return { ok: false, error: 'Không tìm thấy yêu cầu điều chỉnh.' };
  if (adj.status === 'updated' || adj.status === 'rejected' || adj.status === 'withdrawn') {
    return { ok: false, error: 'Yêu cầu này đã hoàn tất xử lý hoặc đã được rút.' };
  }

  const nowIso = new Date().toISOString();
  const statusLabels = {
    approved: 'Đã phê duyệt (Chờ cập nhật dữ liệu)',
    updated: 'Đã cập nhật theo quyết định Khoa',
    rejected: 'Từ chối điều chỉnh',
  };

  mutateState((draft) => {
    const target = draft.adjustments.find((a) => a.id === adjustmentId);
    const asn = draft.assignments.find((a) => a.id === target.assignmentId);

    target.status = nextStatus;
    target.decisionDocRef = decisionDocRef?.trim() || target.decisionDocRef;
    target.decisionDate = decisionDate || new Date().toISOString().slice(0, 10);
    target.adminNote = adminNote.trim();

    target.history.push({
      timestamp: nowIso,
      actorName: `${adminUser.fullName} (Admin - Giáo vụ)`,
      action: statusLabels[nextStatus],
      detail: `${target.decisionDocRef ? `Văn bản ${target.decisionDocRef} (${target.decisionDate}). ` : ''}${adminNote.trim()}`,
    });

    // Apply official update when status === 'updated'
    if (nextStatus === 'updated' && asn) {
      if (target.changeType === 'change_title') {
        const thesis = draft.theses.find((t) => t.id === asn.thesisId);
        if (thesis) thesis.title = target.proposedValue;
      } else if (target.changeType === 'change_lecturer') {
        const newLecId = target.proposedValue.split(' ')[0].trim();
        const newLec = draft.lecturers.find((l) => l.lecturerId === newLecId);
        if (newLec) {
          asn.lecturerId = newLec.lecturerId;
          const reg = draft.registrations.find((r) => r.id === asn.registrationId);
          if (reg) reg.lecturerId = newLec.lecturerId;
          pushNotification(draft, {
            userId: newLec.userId,
            title: `Điều chuyển hướng dẫn nhóm (${asn.id})`,
            message: `Theo văn bản ${target.decisionDocRef}, bạn tiếp nhận hướng dẫn SV ${asn.studentId} (${asn.thesisId}).`,
            link: '#/progress',
          });
        }
      }
      asn.decisionNumber = `${asn.decisionNumber} (ĐC: ${target.decisionDocRef})`;
    }

    if (asn) {
      const stu = draft.students.find((s) => s.studentId === asn.studentId);
      const lec = draft.lecturers.find((l) => l.lecturerId === asn.lecturerId);
      if (stu) {
        pushNotification(draft, {
          userId: stu.userId,
          title: `Cập nhật yêu cầu điều chỉnh ${target.id}`,
          message: `Trạng thái: ${statusLabels[nextStatus]}. ${adminNote.trim()}`,
          link: '#/adjustments',
        });
      }
      if (lec) {
        pushNotification(draft, {
          userId: lec.userId,
          title: `Cập nhật yêu cầu điều chỉnh ${target.id}`,
          message: `Trạng thái: ${statusLabels[nextStatus]}. ${adminNote.trim()}`,
          link: '#/adjustments',
        });
      }
    }

    pushAuditLog(draft, {
      actorId: adminUser.id,
      actorName: adminUser.fullName,
      action: `Xử lý điều chỉnh ${target.id}: ${statusLabels[nextStatus]}`,
      targetId: target.assignmentId,
      detail: adminNote.trim(),
    });
  });

  return { ok: true };
}

export function withdrawAdjustment({ adjustmentId, actor }) {
  const db = getState();
  const adj = db.adjustments.find((a) => a.id === adjustmentId);
  if (!adj) return { ok: false, error: 'Không tìm thấy yêu cầu.' };
  if (adj.requesterId !== actor.id) {
    return { ok: false, error: 'Chỉ người gửi yêu cầu mới có thể rút.' };
  }
  if (adj.status !== 'pending_faculty') {
    return { ok: false, error: 'Chỉ có thể rút yêu cầu khi đang ở trạng thái Chờ Khoa xem xét.' };
  }

  mutateState((draft) => {
    const target = draft.adjustments.find((a) => a.id === adjustmentId);
    target.status = 'withdrawn';
    target.history.push({
      timestamp: new Date().toISOString(),
      actorName: actor.fullName,
      action: 'Người gửi rút yêu cầu điều chỉnh',
      detail: 'Yêu cầu đã được hủy trước khi có quyết định chính thức.',
    });
  });
  return { ok: true };
}


import { getState, mutateState, pushNotification, pushAuditLog } from '../core/store.js';
import { generateId, validateUploadFile, validateHttpUrl } from '../core/utils.js';

export function getAccessibleAssignments(user, db = getState()) {
  if (!user) return [];
  if (user.role === 'admin') {
    return db.assignments.filter((a) => a.status === 'official');
  }
  if (user.role === 'student') {
    const stu = db.students.find((s) => s.userId === user.id);
    if (!stu) return [];
    return db.assignments.filter((a) => a.status === 'official' && a.studentId === stu.studentId);
  }
  if (user.role === 'lecturer') {
    const lec = db.lecturers.find((l) => l.userId === user.id);
    if (!lec) return [];
    return db.assignments.filter((a) => a.status === 'official' && a.lecturerId === lec.lecturerId);
  }
  return [];
}

export function canAccessGroup(user, groupId, db = getState()) {
  return getAccessibleAssignments(user, db).some((a) => a.id === groupId);
}

export function computeMilestoneSubmissionStatus(milestone) {
  const subs = milestone.submissions || [];
  if (subs.length === 0) {
    return { key: 'not_submitted', label: 'Chưa nộp', badge: 'badge-neutral' };
  }
  const latest = subs[subs.length - 1];
  const deadline = new Date(`${milestone.dueDate}T${milestone.dueTime || '23:59'}:00`);
  const submittedAt = new Date(latest.submittedAt);
  if (!Number.isNaN(deadline.getTime()) && !Number.isNaN(submittedAt.getTime()) && submittedAt > deadline) {
    return { key: 'late', label: 'Trễ hạn', badge: 'badge-warning' };
  }
  return { key: 'on_time', label: 'Nộp đúng hạn', badge: 'badge-success' };
}

export function saveMilestone({ milestoneId = null, groupId, title, description, dueDate, dueTime, lecturer, actor }) {
  const db = getState();
  const assignment = db.assignments.find((a) => a.id === groupId && a.status === 'official');
  if (!assignment) {
    return { ok: false, error: 'Nhóm chưa được giao đề tài chính thức.' };
  }
  if (!lecturer || assignment.lecturerId !== lecturer.lecturerId) {
    return { ok: false, error: 'Bạn chỉ được thiết lập mốc báo cáo cho nhóm do mình hướng dẫn.' };
  }
  if (!title?.trim() || !description?.trim() || !dueDate) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ Tên mốc, Yêu cầu báo cáo và Ngày hạn nộp.' };
  }

  let savedId = milestoneId;
  mutateState((draft) => {
    if (milestoneId) {
      const target = draft.milestones.find((m) => m.id === milestoneId && m.groupId === groupId);
      if (target) {
        target.title = title.trim();
        target.description = description.trim();
        target.dueDate = dueDate;
        target.dueTime = dueTime || '23:59';
      }
    } else {
      savedId = generateId('MS');
      draft.milestones.push({
        id: savedId,
        groupId,
        title: title.trim(),
        description: description.trim(),
        dueDate,
        dueTime: dueTime || '23:59',
        submissions: [],
        score: null,
        comments: [],
      });
    }

    const stu = draft.students.find((s) => s.studentId === assignment.studentId);
    if (stu) {
      pushNotification(draft, {
        userId: stu.userId,
        title: `Cập nhật mốc báo cáo: ${title.trim()}`,
        message: `Hạn nộp: ${dueDate} ${dueTime || '23:59'}. Vui lòng theo dõi và nộp bài đúng hạn.`,
        link: '#/progress',
      });
    }
    pushAuditLog(draft, {
      actorId: actor.id,
      actorName: actor.fullName,
      action: milestoneId ? 'Cập nhật mốc báo cáo' : 'Tạo mốc báo cáo mới',
      targetId: savedId,
      detail: `Nhóm ${groupId} — ${title.trim()} (Hạn ${dueDate} ${dueTime || '23:59'})`,
    });
  });

  return { ok: true, milestoneId: savedId };
}

export function submitMilestoneReport({
  milestoneId,
  student,
  actor,
  submitType, // 'file' | 'link'
  file = null,
  fileDataUrl = null,
  linkUrl = '',
  note = '',
}) {
  const db = getState();
  const ms = db.milestones.find((m) => m.id === milestoneId);
  if (!ms) return { ok: false, error: 'Không tìm thấy mốc báo cáo.' };

  const assignment = db.assignments.find((a) => a.id === ms.groupId && a.status === 'official');
  if (!assignment || !student || assignment.studentId !== student.studentId) {
    return { ok: false, error: 'Bạn không có quyền nộp tài liệu cho nhóm đề tài khác.' };
  }

  if (submitType === 'file') {
    const check = validateUploadFile(file);
    if (!check.valid) return { ok: false, error: check.message };
  } else if (submitType === 'link') {
    if (!validateHttpUrl(linkUrl)) {
      return { ok: false, error: 'Đường dẫn liên kết không hợp lệ (cần bắt đầu bằng http:// hoặc https://).' };
    }
  } else {
    return { ok: false, error: 'Vui lòng chọn tải tệp hoặc dán liên kết.' };
  }

  let nextVersion = 1;
  mutateState((draft) => {
    const target = draft.milestones.find((m) => m.id === milestoneId);
    nextVersion = (target.submissions?.length || 0) + 1;
    target.submissions.push({
      version: nextVersion,
      submittedAt: new Date().toISOString(),
      submittedBy: student.studentId,
      submittedByName: actor.fullName,
      type: submitType,
      fileName: submitType === 'file' ? file.name : '',
      fileSize: submitType === 'file' ? file.size : 0,
      fileDataUrl: submitType === 'file' ? fileDataUrl : null,
      linkUrl: submitType === 'link' ? linkUrl.trim() : '',
      note: (note || '').trim(),
    });

    const lec = draft.lecturers.find((l) => l.lecturerId === assignment.lecturerId);
    if (lec) {
      pushNotification(draft, {
        userId: lec.userId,
        title: `Sinh viên nộp báo cáo v${nextVersion} (${target.title})`,
        message: `${actor.fullName} đã nộp phiên bản v${nextVersion} cho mốc "${target.title}".`,
        link: '#/progress',
      });
    }
    pushAuditLog(draft, {
      actorId: actor.id,
      actorName: actor.fullName,
      action: `Nộp báo cáo tiến độ phiên bản v${nextVersion}`,
      targetId: target.id,
      detail: submitType === 'file' ? file.name : linkUrl.trim(),
    });
  });

  return { ok: true, version: nextVersion };
}

export function gradeAndCommentMilestone({ milestoneId, score, commentText, lecturer, actor }) {
  const db = getState();
  const ms = db.milestones.find((m) => m.id === milestoneId);
  if (!ms) return { ok: false, error: 'Không tìm thấy mốc báo cáo.' };

  const assignment = db.assignments.find((a) => a.id === ms.groupId && a.status === 'official');
  if (!assignment || !lecturer || assignment.lecturerId !== lecturer.lecturerId) {
    return { ok: false, error: 'Bạn chỉ được chấm điểm và nhận xét nhóm do mình hướng dẫn.' };
  }

  let parsedScore = null;
  if (score !== '' && score !== null && score !== undefined) {
    parsedScore = Number(score);
    if (Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 10) {
      return { ok: false, error: 'Điểm đánh giá quá trình phải nằm trong khoảng từ 0 đến 10.' };
    }
  }
  if (parsedScore === null && !commentText?.trim()) {
    return { ok: false, error: 'Vui lòng nhập điểm hoặc nội dung nhận xét.' };
  }

  mutateState((draft) => {
    const target = draft.milestones.find((m) => m.id === milestoneId);
    if (parsedScore !== null) {
      target.score = Math.round(parsedScore * 100) / 100;
    }
    if (commentText?.trim()) {
      target.comments.push({
        id: generateId('CMT'),
        authorId: actor.id,
        authorName: actor.fullName,
        authorRole: 'lecturer',
        content: commentText.trim(),
        createdAt: new Date().toISOString(),
      });
    }

    const stu = draft.students.find((s) => s.studentId === assignment.studentId);
    if (stu) {
      pushNotification(draft, {
        userId: stu.userId,
        title: `Đánh giá mới tại mốc: ${target.title}`,
        message: `${actor.fullName} đã cập nhật ${parsedScore !== null ? `điểm ${target.score}/10` : ''} ${commentText?.trim() ? 'và nhận xét mới' : ''}.`,
        link: '#/progress',
      });
    }
    pushAuditLog(draft, {
      actorId: actor.id,
      actorName: actor.fullName,
      action: 'Chấm điểm & nhận xét mốc báo cáo',
      targetId: target.id,
      detail: `Điểm: ${target.score ?? 'Chưa chấm'} — ${commentText?.trim() || ''}`,
    });
  });

  return { ok: true };
}

export function replyToMilestoneComment({ milestoneId, content, actor }) {
  if (!content?.trim()) {
    return { ok: false, error: 'Vui lòng nhập nội dung phản hồi.' };
  }
  const db = getState();
  const ms = db.milestones.find((m) => m.id === milestoneId);
  if (!ms) return { ok: false, error: 'Không tìm thấy mốc báo cáo.' };
  if (!canAccessGroup(actor, ms.groupId, db)) {
    return { ok: false, error: 'Bạn không có quyền trao đổi trong nhóm đề tài này.' };
  }

  const assignment = db.assignments.find((a) => a.id === ms.groupId);

  mutateState((draft) => {
    const target = draft.milestones.find((m) => m.id === milestoneId);
    target.comments.push({
      id: generateId('CMT'),
      authorId: actor.id,
      authorName: actor.fullName,
      authorRole: actor.role,
      content: content.trim(),
      createdAt: new Date().toISOString(),
    });

    if (assignment) {
      if (actor.role === 'student') {
        const lec = draft.lecturers.find((l) => l.lecturerId === assignment.lecturerId);
        if (lec) {
          pushNotification(draft, {
            userId: lec.userId,
            title: `Phản hồi mới từ SV (${target.title})`,
            message: `${actor.fullName}: "${content.trim().slice(0, 80)}"`,
            link: '#/progress',
          });
        }
      } else if (actor.role === 'lecturer') {
        const stu = draft.students.find((s) => s.studentId === assignment.studentId);
        if (stu) {
          pushNotification(draft, {
            userId: stu.userId,
            title: `Phản hồi mới từ GVHD (${target.title})`,
            message: `${actor.fullName}: "${content.trim().slice(0, 80)}"`,
            link: '#/progress',
          });
        }
      }
    }
  });

  return { ok: true };
}


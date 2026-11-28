import { getState } from '../core/store.js';
import { downloadCsv } from '../core/utils.js';
import { getActivePeriod, getLecturerActiveTheses } from './thesisService.js';

export function computeAdminStats({ periodId = 'ALL', cohort = 'ALL', major = 'ALL' } = {}, db = getState()) {
  const targetPeriodId = periodId === 'ALL' ? getActivePeriod(db)?.id : periodId;

  const activeStudents = db.students.filter((s) => {
    const u = db.users.find((usr) => usr.id === s.userId);
    if (!u || u.status === 'locked') return false;
    if (cohort !== 'ALL' && s.cohort !== cohort) return false;
    if (major !== 'ALL' && s.major !== major) return false;
    return true;
  });

  const periodTheses = db.theses.filter((t) =>
    periodId === 'ALL' ? t.registrationPeriodId === targetPeriodId : t.registrationPeriodId === periodId
  );

  const periodAssignments = db.assignments.filter(
    (a) => a.status === 'official' && a.registrationPeriodId === targetPeriodId
  );
  const officialStudentIds = new Set(periodAssignments.map((a) => a.studentId));

  const prelimRegs = db.registrations.filter(
    (r) =>
      r.status === 'approved_guidance' &&
      periodTheses.some((t) => t.id === r.thesisId)
  );
  const prelimStudentIds = new Set(prelimRegs.map((r) => r.studentId));

  const assignedCount = activeStudents.filter((s) => officialStudentIds.has(s.studentId)).length;
  const prelimPendingCount = activeStudents.filter(
    (s) => !officialStudentIds.has(s.studentId) && prelimStudentIds.has(s.studentId)
  ).length;
  const unassignedCount = activeStudents.length - assignedCount;

  // Major breakdown
  const majors = [...new Set(db.students.map((s) => s.major))];
  const byMajor = majors
    .filter((m) => major === 'ALL' || m === major)
    .map((m) => {
      const list = activeStudents.filter((s) => s.major === m);
      const assigned = list.filter((s) => officialStudentIds.has(s.studentId)).length;
      return { major: m, assigned, total: list.length };
    });

  // Theses stats
  const approvedTheses = periodTheses.filter((t) => t.status === 'approved');
  const pendingTheses = periodTheses.filter((t) => t.status === 'pending_review');

  const fieldCountsMap = new Map();
  approvedTheses.forEach((t) => {
    fieldCountsMap.set(t.field, (fieldCountsMap.get(t.field) || 0) + 1);
  });
  const thesesByField = Array.from(fieldCountsMap.entries()).map(([field, count]) => ({
    field,
    count,
  }));

  // Lecturer 5-thesis quota stats
  const maxLimit = db.settings.maxActiveThesesPerLecturer || 5;
  const lecturerQuota = db.lecturers.map((l) => {
    const u = db.users.find((usr) => usr.id === l.userId);
    const activeCount = getLecturerActiveTheses(db, l.lecturerId, targetPeriodId).length;
    return {
      lecturerId: l.lecturerId,
      fullName: u?.fullName || l.lecturerId,
      activeCount,
      atLimit: activeCount >= maxLimit,
    };
  });

  // Export preview rows (Student Name, Student ID, Thesis Title, Lecturer Name, Average Process Score)
  const previewRows = activeStudents.map((s) => {
    const u = db.users.find((usr) => usr.id === s.userId);
    const asn = periodAssignments.find((a) => a.studentId === s.studentId);
    const prelim = prelimRegs.find((r) => r.studentId === s.studentId);

    const thesisId = asn?.thesisId || prelim?.thesisId || null;
    const lecId = asn?.lecturerId || prelim?.lecturerId || null;

    const thesis = thesisId ? db.theses.find((t) => t.id === thesisId) : null;
    const lec = lecId ? db.lecturers.find((l) => l.lecturerId === lecId) : null;
    const lecUser = lec ? db.users.find((usr) => usr.id === lec.userId) : null;

    let avgScoreDisplay = 'Chưa có';
    if (asn) {
      const groupMs = db.milestones.filter((m) => m.groupId === asn.id && m.score !== null && m.score !== undefined);
      if (groupMs.length > 0) {
        const avg = groupMs.reduce((sum, m) => sum + Number(m.score), 0) / groupMs.length;
        avgScoreDisplay = avg.toFixed(2);
      }
    }

    return {
      studentName: u?.fullName || s.studentId,
      studentId: s.studentId,
      className: s.className,
      major: s.major,
      thesisTitle: thesis ? thesis.title : 'Chưa có',
      lecturerName: lecUser ? lecUser.fullName : 'Chưa có',
      assignmentStatus: asn ? `Chính thức (${asn.decisionNumber})` : prelim ? 'GV đồng ý sơ bộ' : 'Chưa có',
      processScore: avgScoreDisplay,
    };
  });

  return {
    totalStudents: activeStudents.length,
    assignedCount,
    unassignedCount,
    prelimPendingCount,
    needAssignCount: Math.max(0, unassignedCount - prelimPendingCount),
    byMajor,
    totalLecturers: lecturerQuota.length,
    lecturersAtLimit: lecturerQuota.filter((l) => l.atLimit).length,
    lecturersAvailable: lecturerQuota.filter((l) => !l.atLimit).length,
    lecturerQuota,
    approvedThesesCount: approvedTheses.length,
    pendingThesesCount: pendingTheses.length,
    thesesByField,
    previewRows,
  };
}

export function exportStatsCsv(previewRows, filename = 'QNU_BaoCao_KhoaLuan.csv') {
  const headers = [
    'Tên sinh viên',
    'Mã sinh viên',
    'Tên đề tài',
    'Giảng viên hướng dẫn',
    'Điểm quá trình',
  ];
  const rows = previewRows.map((r) => [
    r.studentName,
    r.studentId,
    r.thesisTitle,
    r.lecturerName,
    r.processScore,
  ]);
  downloadCsv(filename, headers, rows);
}


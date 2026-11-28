import { getState } from '../core/store.js';
import { normalizeVi } from '../core/utils.js';
import { computeEffectiveThesisStatus, getActivePeriod } from './thesisService.js';

/**
 * Simulated rule-based & token-matching recommender in JavaScript.
 * Explicitly transparent: does NOT call an external LLM/AI API and does NOT auto-register.
 */
export function recommendThesesForStudent(student, db = getState()) {
  if (!student) return [];
  const activePeriod = getActivePeriod(db);
  const studentSkillsNorm = (student.skills || []).map(normalizeVi).filter(Boolean);
  const orientationNorm = normalizeVi(student.researchOrientation || '');
  const majorNorm = normalizeVi(student.major || '');

  const approvedTheses = db.theses.filter(
    (t) => t.registrationPeriodId === activePeriod.id && t.status === 'approved'
  );

  const results = approvedTheses.map((thesis) => {
    const lec = db.lecturers.find((l) => l.lecturerId === thesis.lecturerId);
    const lecUser = lec ? db.users.find((u) => u.id === lec.userId) : null;
    const effective = computeEffectiveThesisStatus(thesis, db);

    const reqSkills = thesis.requiredSkills || [];
    const matchedSkills = [];
    const missingSkills = [];

    reqSkills.forEach((skill) => {
      const sNorm = normalizeVi(skill);
      const isMatch = studentSkillsNorm.some(
        (mine) => mine === sNorm || mine.includes(sNorm) || sNorm.includes(mine)
      );
      if (isMatch) matchedSkills.push(skill);
      else missingSkills.push(skill);
    });

    // 1. Skill match (max 55 points)
    const skillRatio = reqSkills.length ? matchedSkills.length / reqSkills.length : 0.5;
    const skillScore = skillRatio * 55;

    // 2. Research orientation & lecturer field alignment (max 25 points)
    const thesisCorpus = normalizeVi(
      `${thesis.title} ${thesis.field} ${(thesis.keywords || []).join(' ')} ${(lec?.researchFields || []).join(' ')}`
    );
    const orientationTokens = orientationNorm.split(' ').filter((w) => w.length > 2);
    let orientationHits = 0;
    orientationTokens.forEach((tok) => {
      if (thesisCorpus.includes(tok)) orientationHits += 1;
    });
    const orientationScore = orientationTokens.length
      ? Math.min(25, (orientationHits / Math.min(orientationTokens.length, 6)) * 25)
      : 10;

    // 3. Major & field affinity (max 10 points)
    const fieldNorm = normalizeVi(thesis.field);
    const majorScore =
      majorNorm && (fieldNorm.includes(majorNorm) || majorNorm.includes(fieldNorm) || fieldNorm.includes('ai') && majorNorm.includes('cong nghe thong tin'))
        ? 10
        : 5;

    // 4. GPA readiness factor (max 10 points)
    let gpaScore = 5;
    let gpaReason = 'GPA chưa có dữ liệu nên hệ thống giữ trọng số trung bình.';
    if (student.gpa !== null && student.gpa !== undefined) {
      if (student.gpa >= 3.2) {
        gpaScore = 10;
        gpaReason = `GPA tích lũy ${student.gpa.toFixed(2)} đáp ứng tốt các đề tài chuyên sâu.`;
      } else if (student.gpa >= 2.5) {
        gpaScore = 7.5;
        gpaReason = `GPA tích lũy ${student.gpa.toFixed(2)} ở mức phù hợp với yêu cầu đề tài.`;
      } else {
        gpaScore = 5;
        gpaReason = `GPA tích lũy ${student.gpa.toFixed(2)} — nên ưu tiên đề tài bám sát kỹ năng thế mạnh.`;
      }
    }

    const totalPercent = Math.max(
      18,
      Math.min(98, Math.round(skillScore + orientationScore + majorScore + gpaScore))
    );

    const reasons = [];
    if (matchedSkills.length > 0) {
      reasons.push(`Trùng khớp ${matchedSkills.length}/${reqSkills.length} kỹ năng yêu cầu (${matchedSkills.join(', ')}).`);
    } else {
      reasons.push('Chưa trùng khớp kỹ năng cốt lõi — có thể cần tự bổ sung thêm công nghệ yêu cầu.');
    }
    if (orientationHits > 0) {
      reasons.push(`Định hướng nghiên cứu của bạn phù hợp với lĩnh vực "${thesis.field}" và hướng nghiên cứu của ${lecUser?.fullName || 'GVHD'}.`);
    }
    reasons.push(gpaReason);

    return {
      thesis,
      lecturer: lec,
      lecturerName: lecUser?.fullName || thesis.lecturerId,
      effective,
      compatibility: totalPercent,
      matchedSkills,
      missingSkills,
      reasons,
    };
  });

  // Sort by open/available first, then compatibility score descending
  results.sort((a, b) => {
    if (a.effective.canRegister !== b.effective.canRegister) {
      return a.effective.canRegister ? -1 : 1;
    }
    return b.compatibility - a.compatibility;
  });

  return results;
}


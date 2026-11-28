import { getCurrentUser, getCurrentStudentProfile } from '../core/auth.js';
import { getState } from '../core/store.js';
import { navigate } from '../core/router.js';
import { escapeHtml } from '../core/utils.js';
import { recommendThesesForStudent } from '../services/aiMatcherService.js';
import { getStudentRegistrationEligibility } from '../services/registrationService.js';

export function renderAiSuggestView(container) {
  const user = getCurrentUser();
  const stu = getCurrentStudentProfile();
  const db = getState();
  if (!user || !stu) return;

  const recommendations = recommendThesesForStudent(stu, db);
  const gpaText = stu.gpa !== null && stu.gpa !== undefined ? stu.gpa.toFixed(2) : 'Chưa có dữ liệu';

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Gợi ý đề tài &amp; Giảng viên phù hợp bằng AI (Mô phỏng thuật toán)</h2>
        <p>Hệ thống đối chiếu hồ sơ cá nhân với ngân hàng đề tài đã được Khoa công nhận và chuyên môn giảng viên.</p>
      </div>
      <button type="button" class="btn btn-secondary" id="ai-goto-bank">Xem toàn bộ Ngân hàng đề tài</button>
    </div>

    <div class="alert alert-info mb-4">
      <div>
        <strong>Lưu ý minh bạch:</strong> Chức năng này sử dụng <strong>thuật toán đối chiếu mô phỏng bằng JavaScript</strong> (tính điểm trùng khớp kỹ năng, định hướng nghiên cứu, chuyên ngành và GPA), không kết nối API AI bên ngoài. Kết quả gợi ý chỉ mang tính tham khảo, không tự động đăng ký và không thay thế quy trình xét duyệt của giảng viên.
      </div>
    </div>

    <div class="grid grid-sidebar-left">
      <div class="flex flex-col gap-4">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Hồ sơ dùng để đối chiếu</h3>
            <button type="button" class="btn btn-soft btn-sm" id="ai-update-skills">Cập nhật kỹ năng</button>
          </div>
          <div class="font-bold">${escapeHtml(user.fullName)}</div>
          <div class="text-xs text-secondary mt-1">MSSV: ${escapeHtml(stu.studentId)} • ${escapeHtml(stu.className)}</div>
          <div class="text-xs text-secondary mt-1">Chuyên ngành: <strong>${escapeHtml(stu.major)}</strong></div>
          <div class="text-xs text-secondary mt-1">GPA hệ thống: <strong>${escapeHtml(gpaText)}</strong></div>

          <div class="mt-3">
            <div class="text-xs font-semibold mb-1">Kỹ năng hiện có:</div>
            <div class="tag-list">
              ${
                (stu.skills || []).length
                  ? stu.skills.map((s) => `<span class="tag">${escapeHtml(s)}</span>`).join('')
                  : '<span class="text-xs text-danger">Chưa khai báo kỹ năng</span>'
              }
            </div>
          </div>

          <div class="mt-3">
            <div class="text-xs font-semibold mb-1">Định hướng nghiên cứu:</div>
            <div class="text-xs text-secondary">${escapeHtml(stu.researchOrientation || 'Chưa cập nhật')}</div>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title mb-2">Vì sao có gợi ý này?</h3>
          <ul class="text-xs text-secondary" style="padding-left:1.1rem;margin:0;">
            <li class="mb-2"><strong>55% Kỹ năng chuyên môn:</strong> Tỷ lệ kỹ năng của bạn trùng khớp với kỹ năng đầu vào của đề tài.</li>
            <li class="mb-2"><strong>25% Định hướng &amp; GVHD:</strong> Mức độ tương đồng giữa định hướng nghiên cứu với tên đề tài, từ khóa và hướng nghiên cứu của giảng viên.</li>
            <li class="mb-2"><strong>10% Chuyên ngành:</strong> Mức độ phù hợp giữa chuyên ngành đào tạo và lĩnh vực đề tài.</li>
            <li class="mb-0"><strong>10% GPA tích lũy:</strong> Tham khảo mức độ sẵn sàng cho các đề tài chuyên sâu.</li>
          </ul>
        </div>
      </div>

      <div class="flex flex-col gap-3">
        ${
          recommendations.length
            ? recommendations
                .map((rec) => {
                  const t = rec.thesis;
                  const elig = getStudentRegistrationEligibility(stu, t, db);
                  const pctBadge =
                    rec.compatibility >= 75
                      ? 'badge-success'
                      : rec.compatibility >= 50
                      ? 'badge-primary'
                      : 'badge-warning';

                  return `
                    <article class="card">
                      <div class="flex justify-between items-start gap-3 flex-wrap">
                        <div>
                          <div class="flex items-center gap-2 flex-wrap">
                            <span class="mono font-bold text-primary">${escapeHtml(t.id)}</span>
                            <span class="badge ${rec.effective.badge}">${escapeHtml(rec.effective.label)}</span>
                            <span class="badge badge-neutral">${escapeHtml(t.field)}</span>
                          </div>
                          <h3 class="mt-2 mb-1">${escapeHtml(t.title)}</h3>
                          <div class="text-sm text-secondary">
                            GVHD: <strong>${escapeHtml(rec.lecturerName)}</strong> •
                            Hướng nghiên cứu GV: ${escapeHtml((rec.lecturer?.researchFields || []).join(', '))}
                          </div>
                        </div>
                        <span class="badge ${pctBadge}" style="font-size:0.92rem;padding:0.4rem 0.8rem;">
                          ${rec.compatibility}% phù hợp
                        </span>
                      </div>

                      <div class="mt-3">
                        <div class="text-xs font-semibold mb-1">Kỹ năng phù hợp của bạn:</div>
                        <div class="tag-list">
                          ${
                            rec.matchedSkills.length
                              ? rec.matchedSkills.map((s) => `<span class="badge badge-success">${escapeHtml(s)}</span>`).join('')
                              : '<span class="text-xs text-muted">Chưa trùng kỹ năng trực tiếp</span>'
                          }
                          ${rec.missingSkills.map((s) => `<span class="tag">Cần bổ sung: ${escapeHtml(s)}</span>`).join('')}
                        </div>
                      </div>

                      <div class="comment-item mt-3 mb-3">
                        <div class="text-xs font-semibold mb-1">Lý do đề xuất:</div>
                        <ul class="text-xs text-secondary mb-0" style="padding-left:1.1rem;">
                          ${rec.reasons.map((rs) => `<li>${escapeHtml(rs)}</li>`).join('')}
                        </ul>
                      </div>

                      <div class="flex justify-between items-center flex-wrap gap-2">
                        <span class="text-xs text-muted">Chỉ tiêu còn trống: ${rec.effective.remainingSlots}/${t.maxStudents}</span>
                        <div class="flex gap-2">
                          <button type="button" class="btn btn-secondary btn-sm" data-ai-detail="${t.id}">Xem chi tiết</button>
                          ${
                            elig.eligible
                              ? `<button type="button" class="btn btn-primary btn-sm" data-ai-register="${t.id}">Đăng ký nguyện vọng</button>`
                              : ''
                          }
                        </div>
                      </div>
                    </article>
                  `;
                })
                .join('')
            : '<div class="empty-state">Chưa có đề tài đã công nhận để gợi ý.</div>'
        }
      </div>
    </div>
  `;

  container.querySelector('#ai-goto-bank').onclick = () => navigate('/theses');
  container.querySelector('#ai-update-skills').onclick = () => navigate('/profile');

  container.querySelectorAll('[data-ai-detail]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('/thesis-detail', { id: btn.getAttribute('data-ai-detail') }));
  });

  container.querySelectorAll('[data-ai-register]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('/registrations', { thesisId: btn.getAttribute('data-ai-register') }));
  });
}


import {
  getCurrentUser,
  getCurrentStudentProfile,
  getCurrentLecturerProfile,
} from '../core/auth.js';
import { getState, mutateState, pushNotification, pushAuditLog } from '../core/store.js';
import { escapeHtml } from '../core/utils.js';
import { getActivePeriod, getLecturerActiveTheses } from '../services/thesisService.js';
import { openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

const SUGGESTED_SKILLS = [
  'Python', 'JavaScript', 'React', 'Node.js', 'C#', '.NET', 'Java', 'Spring Boot',
  'SQL', 'PostgreSQL', 'Machine Learning', 'NLP', 'Computer Vision', 'PyTorch',
  'Docker', 'REST API', 'Power BI', 'Data Warehouse', 'HTML/CSS',
];

function renderStudentProfile(container, user, stu, db) {
  const skills = [...(stu.skills || [])];

  const render = () => {
    const gpaText =
      stu.gpa !== null && stu.gpa !== undefined ? stu.gpa.toFixed(2) : 'Chưa có dữ liệu';

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h2>Hồ sơ cá nhân Sinh viên</h2>
          <p>Thông tin học vụ do nhà trường đồng bộ và thông tin kỹ năng chuyên môn phục vụ xét duyệt đề tài.</p>
        </div>
        <button type="button" class="btn btn-secondary" id="btn-discrepancy-request">Yêu cầu đối soát dữ liệu</button>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Thông tin học vụ (Hệ thống khóa chỉnh sửa)</h3>
            <span class="badge badge-neutral">Đồng bộ Phòng Đào tạo</span>
          </div>
          <div class="form-group">
            <label class="form-label">Họ và tên</label>
            <input type="text" class="form-control" value="${escapeHtml(user.fullName)}" disabled />
          </div>
          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label">Mã sinh viên (MSSV)</label>
              <input type="text" class="form-control mono" value="${escapeHtml(stu.studentId)}" disabled />
            </div>
            <div class="form-group">
              <label class="form-label">Lớp sinh hoạt</label>
              <input type="text" class="form-control" value="${escapeHtml(stu.className)}" disabled />
            </div>
          </div>
          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label">Email trường</label>
              <input type="text" class="form-control" value="${escapeHtml(user.email)}" disabled />
            </div>
            <div class="form-group">
              <label class="form-label">GPA tích lũy</label>
              <input type="text" class="form-control font-bold" value="${escapeHtml(gpaText)}" disabled />
            </div>
          </div>
          <div class="alert alert-info mb-0">
            <div class="text-xs">
              Sinh viên không được tự chỉnh sửa Họ tên, MSSV, Lớp, Email trường và GPA. Nếu có sai sót hoặc GPA đang hiển thị "Chưa có dữ liệu", vui lòng bấm <strong>Yêu cầu đối soát dữ liệu</strong> để gửi Giáo vụ Khoa kiểm tra.
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Thông tin liên hệ &amp; Kỹ năng chuyên môn</h3>
            <span class="badge ${skills.length > 0 ? 'badge-success' : 'badge-danger'}">
              ${skills.length > 0 ? `${skills.length} kỹ năng` : 'Thiếu kỹ năng bắt buộc'}
            </span>
          </div>

          <form id="student-profile-form">
            <div class="form-group">
              <label class="form-label" for="stu-phone">Số điện thoại liên hệ</label>
              <input id="stu-phone" type="tel" class="form-control" value="${escapeHtml(stu.phone || '')}" placeholder="0912345678" />
            </div>

            <div class="form-group">
              <label class="form-label">Kỹ năng chuyên môn <span class="required">*</span></label>
              <div id="skill-tags-container" class="tag-list mb-2">
                ${
                  skills.length
                    ? skills
                        .map(
                          (sk, idx) => `
                        <span class="tag">
                          ${escapeHtml(sk)}
                          <button type="button" class="tag-remove" data-remove-skill="${idx}" aria-label="Xóa ${escapeHtml(sk)}">&times;</button>
                        </span>
                      `
                        )
                        .join('')
                    : '<span class="text-xs text-danger">Chưa có kỹ năng nào. Vui lòng thêm ít nhất 1 kỹ năng.</span>'
                }
              </div>
              <div class="flex gap-2">
                <input id="new-skill-input" type="text" class="form-control" placeholder="Nhập kỹ năng (VD: Python, React, C#)..." list="suggested-skills-list" />
                <datalist id="suggested-skills-list">
                  ${SUGGESTED_SKILLS.map((s) => `<option value="${escapeHtml(s)}"></option>`).join('')}
                </datalist>
                <button type="button" class="btn btn-soft" id="btn-add-skill">Thêm</button>
              </div>
              <div class="tag-list mt-2">
                ${SUGGESTED_SKILLS.filter((s) => !skills.includes(s))
                  .slice(0, 8)
                  .map(
                    (s) => `<button type="button" class="btn btn-ghost btn-sm" style="border:1px dashed var(--color-border-strong);" data-quick-skill="${escapeHtml(s)}">+ ${escapeHtml(s)}</button>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" for="stu-orientation">Định hướng nghiên cứu</label>
              <textarea id="stu-orientation" class="form-control" placeholder="VD: Ứng dụng AI, phát triển hệ thống Web quy mô lớn...">${escapeHtml(stu.researchOrientation || '')}</textarea>
            </div>

            <div class="flex justify-end">
              <button type="submit" class="btn btn-primary">Lưu thông tin hồ sơ</button>
            </div>
          </form>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-remove-skill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-remove-skill'));
        skills.splice(idx, 1);
        render();
      });
    });

    const addSkill = (rawVal) => {
      const val = (rawVal || '').trim();
      if (!val) return;
      if (skills.some((s) => s.toLowerCase() === val.toLowerCase())) {
        showToast('Kỹ năng này đã có trong danh sách.', 'warning');
        return;
      }
      skills.push(val);
      render();
    };

    container.querySelector('#btn-add-skill').addEventListener('click', () => {
      addSkill(container.querySelector('#new-skill-input').value);
    });

    container.querySelector('#new-skill-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addSkill(e.target.value);
      }
    });

    container.querySelectorAll('[data-quick-skill]').forEach((btn) => {
      btn.addEventListener('click', () => addSkill(btn.getAttribute('data-quick-skill')));
    });

    container.querySelector('#student-profile-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (skills.length === 0) {
        showToast('Kỹ năng chuyên môn là dữ liệu bắt buộc. Vui lòng thêm ít nhất 1 kỹ năng.', 'danger');
        return;
      }
      const phone = container.querySelector('#stu-phone').value.trim();
      const orientation = container.querySelector('#stu-orientation').value.trim();

      mutateState((draft) => {
        const target = draft.students.find((s) => s.studentId === stu.studentId);
        if (target) {
          target.phone = phone;
          target.skills = [...skills];
          target.researchOrientation = orientation;
        }
        pushAuditLog(draft, {
          actorId: user.id,
          actorName: user.fullName,
          action: 'Cập nhật hồ sơ kỹ năng sinh viên',
          targetId: stu.studentId,
          detail: `Kỹ năng: ${skills.join(', ')}`,
        });
      });

      stu.phone = phone;
      stu.skills = [...skills];
      stu.researchOrientation = orientation;
      showToast('Đã lưu hồ sơ cá nhân thành công.', 'success');
      render();
    });

    container.querySelector('#btn-discrepancy-request').addEventListener('click', () => {
      openModal({
        title: 'Gửi yêu cầu đối soát thông tin học vụ',
        bodyHtml: `
          <form id="discrepancy-form">
            <div class="form-group">
              <label class="form-label">Nội dung cần đối soát (Họ tên, Lớp, GPA...)</label>
              <textarea class="form-control" name="note" required placeholder="VD: GPA học kỳ gần nhất của em là 3.45 nhưng hệ thống đang hiển thị Chưa có dữ liệu."></textarea>
            </div>
            <div class="text-xs text-muted">Yêu cầu sẽ được gửi tới Giáo vụ Khoa (${escapeHtml(db.settings.supportEmail)}) để đối chiếu file từ Phòng Đào tạo.</div>
          </form>
        `,
        footerHtml: `
          <button type="button" class="btn btn-secondary" data-modal-close>Hủy</button>
          <button type="submit" form="discrepancy-form" class="btn btn-primary">Gửi yêu cầu đối soát</button>
        `,
        onMount: (root, close) => {
          root.querySelector('#discrepancy-form').addEventListener('submit', (e) => {
            e.preventDefault();
            const note = new FormData(e.target).get('note');
            mutateState((draft) => {
              draft.users
                .filter((u) => u.role === 'admin')
                .forEach((adminUser) => {
                  pushNotification(draft, {
                    userId: adminUser.id,
                    title: `Yêu cầu đối soát hồ sơ SV ${stu.studentId}`,
                    message: `${user.fullName}: ${note}`,
                    link: '#/login',
                  });
                });
            });
            close();
            showToast('Đã gửi yêu cầu đối soát dữ liệu tới Giáo vụ Khoa.', 'success');
          });
        },
      });
    });
  };

  render();
}

function renderLecturerProfile(container, user, lec, db) {
  const activePeriod = getActivePeriod(db);
  const activeCount = getLecturerActiveTheses(db, lec.lecturerId, activePeriod?.id).length;
  const maxLimit = db.settings.maxActiveThesesPerLecturer || 5;
  const fields = [...(lec.researchFields || [])];

  const render = () => {
    container.innerHTML = `
      <div class="page-header">
        <div>
          <h2>Hồ sơ Giảng viên</h2>
          <p>Quản lý học hàm, học vị, hướng nghiên cứu chuyên sâu và thông tin liên hệ.</p>
        </div>
        <span class="badge ${activeCount >= maxLimit ? 'badge-danger' : 'badge-primary'}">
          Số đề tài hiệu lực đợt này: ${activeCount} / ${maxLimit}
        </span>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Thông tin định danh cán bộ</h3>
          </div>
          <div class="form-group">
            <label class="form-label">Họ và tên</label>
            <input type="text" class="form-control" value="${escapeHtml(user.fullName)}" disabled />
          </div>
          <div class="grid grid-2">
            <div class="form-group">
              <label class="form-label">Mã giảng viên</label>
              <input type="text" class="form-control mono" value="${escapeHtml(lec.lecturerId)}" disabled />
            </div>
            <div class="form-group">
              <label class="form-label">Bộ môn / Đơn vị</label>
              <input type="text" class="form-control" value="${escapeHtml(lec.department)}" disabled />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Email công vụ</label>
            <input type="text" class="form-control" value="${escapeHtml(user.email)}" disabled />
          </div>
          <div class="alert alert-primary mb-0">
            <div class="text-xs">
              Theo quy định Khoa, mỗi giảng viên chỉ có tối đa <strong>${maxLimit} đề tài còn hiệu lực</strong> trong một đợt (gồm đề tài Chờ Khoa duyệt và Đã công nhận). Hiện tại: <strong>${activeCount}/${maxLimit}</strong>.
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Chuyên môn &amp; Liên hệ</h3>
          </div>
          <form id="lecturer-profile-form">
            <div class="grid grid-2">
              <div class="form-group">
                <label class="form-label" for="lec-degree">Học vị</label>
                <select id="lec-degree" class="form-control">
                  ${['Thạc sĩ', 'Tiến sĩ', 'Tiến sĩ khoa học']
                    .map((d) => `<option value="${d}" ${lec.degree === d ? 'selected' : ''}>${d}</option>`)
                    .join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label" for="lec-title">Học hàm / Chức danh</label>
                <select id="lec-title" class="form-control">
                  ${['Giảng viên', 'Giảng viên chính', 'Phó Giáo sư', 'Giáo sư']
                    .map((t) => `<option value="${t}" ${lec.academicTitle === t ? 'selected' : ''}>${t}</option>`)
                    .join('')}
                </select>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" for="lec-phone">Số điện thoại liên hệ</label>
              <input id="lec-phone" type="tel" class="form-control" value="${escapeHtml(lec.phone || '')}" placeholder="0988xxxxxx" />
            </div>

            <div class="form-group">
              <label class="form-label">Hướng nghiên cứu chuyên sâu</label>
              <div class="tag-list mb-2">
                ${fields
                  .map(
                    (f, idx) => `
                  <span class="tag">
                    ${escapeHtml(f)}
                    <button type="button" class="tag-remove" data-remove-field="${idx}">&times;</button>
                  </span>
                `
                  )
                  .join('')}
              </div>
              <div class="flex gap-2">
                <input id="new-field-input" type="text" class="form-control" placeholder="Thêm hướng nghiên cứu (VD: Computer Vision, Cloud)..." />
                <button type="button" class="btn btn-soft" id="btn-add-field">Thêm</button>
              </div>
            </div>

            <div class="flex justify-end">
              <button type="submit" class="btn btn-primary">Lưu thông tin giảng viên</button>
            </div>
          </form>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-remove-field]').forEach((btn) => {
      btn.addEventListener('click', () => {
        fields.splice(Number(btn.getAttribute('data-remove-field')), 1);
        render();
      });
    });

    container.querySelector('#btn-add-field').addEventListener('click', () => {
      const val = container.querySelector('#new-field-input').value.trim();
      if (!val) return;
      if (!fields.includes(val)) fields.push(val);
      render();
    });

    container.querySelector('#lecturer-profile-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const degree = container.querySelector('#lec-degree').value;
      const academicTitle = container.querySelector('#lec-title').value;
      const phone = container.querySelector('#lec-phone').value.trim();

      mutateState((draft) => {
        const target = draft.lecturers.find((l) => l.lecturerId === lec.lecturerId);
        if (target) {
          target.degree = degree;
          target.academicTitle = academicTitle;
          target.phone = phone;
          target.researchFields = [...fields];
        }
      });
      lec.degree = degree;
      lec.academicTitle = academicTitle;
      lec.phone = phone;
      lec.researchFields = [...fields];
      showToast('Đã cập nhật hồ sơ giảng viên.', 'success');
      render();
    });
  };

  render();
}

export function renderProfileView(container) {
  const user = getCurrentUser();
  const db = getState();
  if (!user) return;

  if (user.role === 'student') {
    const stu = getCurrentStudentProfile();
    if (stu) renderStudentProfile(container, user, stu, db);
    return;
  }

  if (user.role === 'lecturer') {
    const lec = getCurrentLecturerProfile();
    if (lec) renderLecturerProfile(container, user, lec, db);
    return;
  }

  container.innerHTML = `
    <div class="card">
      <h2 class="mb-2">Hồ sơ Admin — Giáo vụ Khoa</h2>
      <p class="text-secondary">Họ tên: <strong>${escapeHtml(user.fullName)}</strong> • Email: <code>${escapeHtml(user.email)}</code></p>
    </div>
  `;
}


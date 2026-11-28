import {
  getCurrentUser,
  loginWithCredentials,
  isValidQnuEmail,
  getRoleLabel,
} from '../core/auth.js';
import { getState, mutateState, pushAuditLog } from '../core/store.js';
import { navigate } from '../core/router.js';
import { escapeHtml, generateId } from '../core/utils.js';
import { showToast } from '../components/toast.js';

function renderAdminAccountManagement(container, db, adminUser) {
  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2>Quản lý Tài khoản &amp; Phân quyền</h2>
        <p>Chỉ Admin (Giáo vụ Khoa) có quyền cấp tài khoản, gán vai trò, khóa/mở khóa và nhập GPA học vụ từ Phòng Đào tạo.</p>
      </div>
      <button type="button" class="btn btn-primary" id="btn-open-create-acc">+ Thêm tài khoản mới</button>
    </div>

    <div class="alert alert-info mb-4">
      <div>
        <strong>Quy tắc phân quyền:</strong> Đuôi email (<code>@student.qnu.edu.vn</code> / <code>@qnu.edu.vn</code>) chỉ dùng để kiểm tra định dạng hợp lệ. Vai trò thực tế do Admin gán trong danh sách tài khoản; người dùng không tự chọn hoặc nâng quyền.
      </div>
    </div>

    <div id="create-acc-box" class="card mb-4" style="display:none;">
      <h3 class="card-title mb-3">Tạo tài khoản mới</h3>
      <form id="create-acc-form" class="grid grid-3">
        <div class="form-group">
          <label class="form-label">Họ và tên <span class="required">*</span></label>
          <input type="text" class="form-control" name="fullName" required placeholder="Nguyễn Văn B" />
        </div>
        <div class="form-group">
          <label class="form-label">Email trường QNU <span class="required">*</span></label>
          <input type="email" class="form-control" name="email" required placeholder="4651050010@student.qnu.edu.vn" />
        </div>
        <div class="form-group">
          <label class="form-label">Vai trò được cấp <span class="required">*</span></label>
          <select class="form-control" name="role" id="new-acc-role">
            <option value="student">Sinh viên</option>
            <option value="lecturer">Giảng viên</option>
            <option value="admin">Admin (Giáo vụ Khoa)</option>
          </select>
        </div>
        <div class="form-group student-only-field">
          <label class="form-label">Mã SV</label>
          <input type="text" class="form-control" name="studentId" placeholder="4651050010" />
        </div>
        <div class="form-group student-only-field">
          <label class="form-label">Lớp</label>
          <input type="text" class="form-control" name="className" placeholder="CNTT K45A" />
        </div>
        <div class="form-group student-only-field">
          <label class="form-label">GPA (để trống nếu chưa có dữ liệu)</label>
          <input type="number" step="0.01" min="0" max="4" class="form-control" name="gpa" placeholder="3.20" />
        </div>
        <div class="form-group" style="grid-column:1 / -1;">
          <div class="flex gap-2 justify-end">
            <button type="button" class="btn btn-secondary" id="btn-cancel-create-acc">Hủy</button>
            <button type="submit" class="btn btn-primary">Lưu tài khoản</button>
          </div>
        </div>
      </form>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Danh sách tài khoản hệ thống (${db.users.length})</h3>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Họ và tên</th>
              <th>Email QNU</th>
              <th>Vai trò</th>
              <th>Thông tin học vụ / GPA</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${db.users
              .map((u) => {
                const stu = db.students.find((s) => s.userId === u.id);
                const lec = db.lecturers.find((l) => l.userId === u.id);
                const infoText = stu
                  ? `MSSV: ${stu.studentId} • ${stu.className} • GPA: ${stu.gpa !== null && stu.gpa !== undefined ? stu.gpa.toFixed(2) : 'Chưa có dữ liệu'}`
                  : lec
                  ? `${lec.lecturerId} • ${lec.degree} • ${lec.department}`
                  : 'Tài khoản quản trị Khoa';

                return `
                  <tr>
                    <td class="font-semibold">${escapeHtml(u.fullName)}</td>
                    <td class="mono text-xs">${escapeHtml(u.email)}</td>
                    <td>
                      <select class="form-control" style="padding:0.3rem 0.5rem;min-width:145px;" data-role-select="${u.id}" ${u.id === adminUser.id ? 'disabled' : ''}>
                        <option value="student" ${u.role === 'student' ? 'selected' : ''}>Sinh viên</option>
                        <option value="lecturer" ${u.role === 'lecturer' ? 'selected' : ''}>Giảng viên</option>
                        <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin (Giáo vụ)</option>
                      </select>
                    </td>
                    <td class="text-xs text-secondary">
                      ${escapeHtml(infoText)}
                      ${
                        stu
                          ? `<div class="mt-1"><button type="button" class="btn btn-ghost btn-sm" data-edit-gpa="${stu.studentId}" style="padding:0.15rem 0.4rem;">Cập nhật GPA</button></div>`
                          : ''
                      }
                    </td>
                    <td>
                      <span class="badge ${u.status === 'active' ? 'badge-success' : 'badge-danger'}">
                        ${u.status === 'active' ? 'Hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                    <td>
                      ${
                        u.id !== adminUser.id
                          ? `<button type="button" class="btn btn-sm ${u.status === 'active' ? 'btn-danger' : 'btn-success'}" data-toggle-lock="${u.id}">
                               ${u.status === 'active' ? 'Khóa TK' : 'Mở khóa'}
                             </button>`
                          : '<span class="text-xs text-muted">Đang đăng nhập</span>'
                      }
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const createBox = container.querySelector('#create-acc-box');
  container.querySelector('#btn-open-create-acc').onclick = () => {
    createBox.style.display = createBox.style.display === 'none' ? 'block' : 'none';
  };
  container.querySelector('#btn-cancel-create-acc').onclick = () => {
    createBox.style.display = 'none';
  };

  const roleSelect = container.querySelector('#new-acc-role');
  const toggleStuFields = () => {
    const show = roleSelect.value === 'student';
    container.querySelectorAll('.student-only-field').forEach((el) => {
      el.style.display = show ? 'flex' : 'none';
    });
  };
  roleSelect.addEventListener('change', toggleStuFields);
  toggleStuFields();

  container.querySelector('#create-acc-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const fullName = String(fd.get('fullName') || '').trim();
    const email = String(fd.get('email') || '').trim().toLowerCase();
    const role = String(fd.get('role'));
    if (!isValidQnuEmail(email)) {
      showToast('Email phải thuộc tên miền @student.qnu.edu.vn hoặc @qnu.edu.vn.', 'danger');
      return;
    }
    if (getState().users.some((u) => u.email.toLowerCase() === email)) {
      showToast('Email này đã tồn tại trong hệ thống.', 'danger');
      return;
    }
    const newUserId = generateId('usr');
    mutateState((draft) => {
      draft.users.push({
        id: newUserId,
        fullName,
        email,
        passwordDemo: '123456',
        role,
        status: 'active',
      });
      if (role === 'student') {
        const gpaRaw = String(fd.get('gpa') || '').trim();
        draft.students.push({
          studentId: String(fd.get('studentId') || '').trim() || String(Math.floor(4651050100 + Math.random() * 800)),
          userId: newUserId,
          className: String(fd.get('className') || '').trim() || 'CNTT K45A',
          cohort: 'K45',
          major: 'Công nghệ thông tin',
          gpa: gpaRaw === '' ? null : Number(gpaRaw),
          phone: '',
          skills: [],
          researchOrientation: '',
        });
      } else if (role === 'lecturer') {
        draft.lecturers.push({
          lecturerId: `GV${String(draft.lecturers.length + 1).padStart(3, '0')}`,
          userId: newUserId,
          degree: 'Thạc sĩ',
          academicTitle: 'Giảng viên',
          department: 'Khoa CNTT',
          researchFields: ['Công nghệ thông tin'],
          phone: '',
          activeThesisCount: 0,
        });
      }
      pushAuditLog(draft, {
        actorId: adminUser.id,
        actorName: adminUser.fullName,
        action: 'Tạo tài khoản mới',
        targetId: email,
        detail: `Cấp vai trò ${getRoleLabel(role)} (Mật khẩu demo mặc định: 123456).`,
      });
    });
    showToast(`Đã tạo tài khoản ${email} (mật khẩu demo: 123456).`, 'success');
    renderLoginView(container);
  });

  container.querySelectorAll('[data-role-select]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const uid = sel.getAttribute('data-role-select');
      const nextRole = sel.value;
      mutateState((draft) => {
        const target = draft.users.find((u) => u.id === uid);
        if (target) {
          target.role = nextRole;
          if (nextRole === 'student' && !draft.students.some((s) => s.userId === uid)) {
            draft.students.push({
              studentId: String(Math.floor(4651050200 + Math.random() * 700)),
              userId: uid,
              className: 'CNTT K45A',
              cohort: 'K45',
              major: 'Công nghệ thông tin',
              gpa: null,
              phone: '',
              skills: [],
              researchOrientation: '',
            });
          } else if (nextRole === 'lecturer' && !draft.lecturers.some((l) => l.userId === uid)) {
            draft.lecturers.push({
              lecturerId: `GV${String(draft.lecturers.length + 1).padStart(3, '0')}`,
              userId: uid,
              degree: 'Thạc sĩ',
              academicTitle: 'Giảng viên',
              department: 'Khoa CNTT',
              researchFields: ['Công nghệ phần mềm'],
              phone: '',
              activeThesisCount: 0,
            });
          }
          pushAuditLog(draft, {
            actorId: adminUser.id,
            actorName: adminUser.fullName,
            action: 'Cập nhật phân quyền tài khoản',
            targetId: target.email,
            detail: `Đổi vai trò sang ${getRoleLabel(nextRole)}.`,
          });
        }
      });
      showToast('Đã cập nhật vai trò tài khoản.', 'success');
      renderLoginView(container);
    });
  });

  container.querySelectorAll('[data-toggle-lock]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const uid = btn.getAttribute('data-toggle-lock');
      mutateState((draft) => {
        const target = draft.users.find((u) => u.id === uid);
        if (target) {
          target.status = target.status === 'active' ? 'locked' : 'active';
          pushAuditLog(draft, {
            actorId: adminUser.id,
            actorName: adminUser.fullName,
            action: target.status === 'locked' ? 'Khóa tài khoản' : 'Mở khóa tài khoản',
            targetId: target.email,
          });
        }
      });
      showToast('Đã cập nhật trạng thái tài khoản.', 'success');
      renderLoginView(container);
    });
  });

  container.querySelectorAll('[data-edit-gpa]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sid = btn.getAttribute('data-edit-gpa');
      const stu = getState().students.find((s) => s.studentId === sid);
      const val = window.prompt(
        `Nhập GPA tích lũy từ Phòng Đào tạo cho MSSV ${sid} (để trống để đặt "Chưa có dữ liệu"):`,
        stu?.gpa ?? ''
      );
      if (val === null) return;
      const trimmed = val.trim();
      const parsed = trimmed === '' ? null : Number(trimmed);
      if (parsed !== null && (Number.isNaN(parsed) || parsed < 0 || parsed > 4)) {
        showToast('GPA phải nằm trong khoảng 0.00 đến 4.00.', 'danger');
        return;
      }
      mutateState((draft) => {
        const s = draft.students.find((item) => item.studentId === sid);
        if (s) s.gpa = parsed;
      });
      showToast('Đã cập nhật GPA từ dữ liệu Phòng Đào tạo.', 'success');
      renderLoginView(container);
    });
  });
}

export function renderLoginView(container, { params = new URLSearchParams(), accessMessage = '' } = {}) {
  const currentUser = getCurrentUser();
  const db = getState();

  if (currentUser?.role === 'admin') {
    renderAdminAccountManagement(container, db, currentUser);
    return;
  }

  const redirectPath = params.get('redirect') || '/home';

  container.innerHTML = `
    <div class="grid grid-sidebar-left" style="align-items:start;">
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="mb-1">Đăng nhập hệ thống QNU</h2>
            <p class="text-sm text-secondary mb-0">Sử dụng tài khoản email Trường Đại học Quy Nhơn cấp.</p>
          </div>
        </div>

        ${accessMessage ? `<div class="alert alert-warning mb-3">${escapeHtml(accessMessage)}</div>` : ''}

        <form id="login-form" novalidate>
          <div class="form-group">
            <label class="form-label" for="login-email">Email trường <span class="required">*</span></label>
            <input
              id="login-email"
              type="email"
              class="form-control"
              placeholder="vd: 4651050001@student.qnu.edu.vn hoặc nguyenvanan@qnu.edu.vn"
              required
            />
            <div id="email-live-feedback" class="form-hint">Chấp nhận tên miền @student.qnu.edu.vn hoặc @qnu.edu.vn.</div>
          </div>

          <div class="form-group">
            <label class="form-label" for="login-password">Mật khẩu <span class="required">*</span></label>
            <input id="login-password" type="password" class="form-control" placeholder="Nhập mật khẩu (demo: 123456)" required />
          </div>

          <div id="login-error-box" class="alert alert-danger mb-3" style="display:none;"></div>

          <button type="submit" class="btn btn-primary w-full">Đăng nhập hệ thống</button>
        </form>

        <div class="mt-4 pt-3" style="border-top:1px solid var(--color-border);">
          <div class="text-xs text-muted">
            <strong>Hỗ trợ sự cố tài khoản:</strong> Nếu quên mật khẩu, sai thông tin học vụ hoặc tài khoản chưa được cấp quyền, vui lòng liên hệ Giáo vụ Khoa CNTT qua email
            <a href="mailto:${escapeHtml(db.settings.supportEmail)}">${escapeHtml(db.settings.supportEmail)}</a>.
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Tài khoản Demo kiểm thử theo vai trò</h3>
          <span class="badge badge-primary">Mật khẩu chung: 123456</span>
        </div>
        <p class="text-sm text-secondary">
          Nhấn vào một tài khoản bên dưới để điền nhanh thông tin đăng nhập kiểm thử. Vai trò được gán cố định trong danh sách tài khoản do Admin quản lý (người dùng không tự chọn vai trò).
        </p>

        <div class="flex flex-col gap-2">
          ${[
            {
              label: 'Sinh viên (Phạm Gia Kiệt — 4651050001, chưa có đề tài, GPA 3.48)',
              email: '4651050001@student.qnu.edu.vn',
              badge: 'Sinh viên',
              cls: 'badge-info',
            },
            {
              label: 'Sinh viên (Nguyễn Thị Minh Anh — 4651050002, đã giao chính thức QĐ-128)',
              email: '4651050002@student.qnu.edu.vn',
              badge: 'Sinh viên',
              cls: 'badge-info',
            },
            {
              label: 'Sinh viên (Trần Quốc Bảo — 4651050003, GPA "Chưa có dữ liệu", thiếu kỹ năng)',
              email: '4651050003@student.qnu.edu.vn',
              badge: 'Sinh viên',
              cls: 'badge-info',
            },
            {
              label: 'Giảng viên (TS. Nguyễn Văn An — đang có 4/5 đề tài)',
              email: 'nguyenvanan@qnu.edu.vn',
              badge: 'Giảng viên',
              cls: 'badge-primary',
            },
            {
              label: 'Giảng viên (ThS. Trần Thị Bình — đã đủ hạn mức 5/5 đề tài)',
              email: 'tranthibinh@qnu.edu.vn',
              badge: 'Giảng viên',
              cls: 'badge-primary',
            },
            {
              label: 'Admin — Giáo vụ Khoa (Nguyễn Văn Khá)',
              email: 'giaovu.cntt@qnu.edu.vn',
              badge: 'Admin',
              cls: 'badge-success',
            },
            {
              label: 'Tài khoản bị khóa (4651050099 — kiểm thử chặn đăng nhập)',
              email: '4651050099@student.qnu.edu.vn',
              badge: 'Đã khóa',
              cls: 'badge-danger',
            },
          ]
            .map(
              (acc) => `
            <button type="button" class="btn btn-secondary justify-between" style="text-align:left;white-space:normal;" data-demo-email="${acc.email}">
              <span class="text-xs">
                <strong class="mono">${escapeHtml(acc.email)}</strong><br/>
                <span class="text-secondary">${escapeHtml(acc.label)}</span>
              </span>
              <span class="badge ${acc.cls}">${escapeHtml(acc.badge)}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    </div>
  `;

  const emailInput = container.querySelector('#login-email');
  const passInput = container.querySelector('#login-password');
  const liveHint = container.querySelector('#email-live-feedback');
  const errBox = container.querySelector('#login-error-box');

  emailInput.addEventListener('input', () => {
    const val = emailInput.value.trim();
    if (!val) {
      liveHint.textContent = 'Chấp nhận tên miền @student.qnu.edu.vn hoặc @qnu.edu.vn.';
      liveHint.className = 'form-hint';
      return;
    }
    if (isValidQnuEmail(val)) {
      liveHint.textContent = 'Định dạng email trường hợp lệ.';
      liveHint.className = 'form-hint text-success';
    } else {
      liveHint.textContent = 'Email chưa đúng tên miền trường (@student.qnu.edu.vn hoặc @qnu.edu.vn).';
      liveHint.className = 'form-error';
    }
  });

  container.querySelectorAll('[data-demo-email]').forEach((btn) => {
    btn.addEventListener('click', () => {
      emailInput.value = btn.getAttribute('data-demo-email');
      passInput.value = '123456';
      emailInput.dispatchEvent(new Event('input'));
      errBox.style.display = 'none';
    });
  });

  container.querySelector('#login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const res = loginWithCredentials(emailInput.value, passInput.value);
    if (!res.ok) {
      errBox.textContent = res.error;
      errBox.style.display = 'flex';
      return;
    }
    showToast(`Đăng nhập thành công (${getRoleLabel(res.user.role)}).`, 'success');
    navigate(redirectPath === '/login' ? '/home' : redirectPath);
  });
}


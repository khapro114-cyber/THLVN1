import { getCurrentUser, getRoleLabel, logout } from '../core/auth.js';
import { getState, mutateState, resetDemoData } from '../core/store.js';
import { navigate } from '../core/router.js';
import { escapeHtml, formatDateTime } from '../core/utils.js';
import { confirmModal } from './modal.js';
import { showToast } from './toast.js';

function getNavItemsForRole(role) {
  const commonPublic = [
    { path: '/home', label: role ? 'Tổng quan & Dashboard' : 'Trang chủ', section: 'Chung' },
    { path: '/theses', label: 'Ngân hàng đề tài', section: 'Chung' },
  ];

  if (!role) {
    return [
      ...commonPublic,
      { path: '/login', label: 'Đăng nhập hệ thống', section: 'Tài khoản' },
    ];
  }

  if (role === 'student') {
    return [
      ...commonPublic,
      { path: '/ai-suggest', label: 'AI Gợi ý đề tài', section: 'Sinh viên' },
      { path: '/registrations', label: 'Nguyện vọng của tôi', section: 'Sinh viên' },
      { path: '/progress', label: 'Theo dõi tiến độ', section: 'Sinh viên' },
      { path: '/adjustments', label: 'Điều chỉnh sau phân công', section: 'Sinh viên' },
      { path: '/profile', label: 'Hồ sơ cá nhân', section: 'Tài khoản' },
    ];
  }

  if (role === 'lecturer') {
    return [
      ...commonPublic,
      { path: '/lecturer-theses', label: 'Đề xuất & Đề tài của tôi', section: 'Giảng viên' },
      { path: '/registrations', label: 'Xét duyệt sinh viên', section: 'Giảng viên' },
      { path: '/progress', label: 'Tiến độ & Chấm điểm', section: 'Giảng viên' },
      { path: '/adjustments', label: 'Yêu cầu điều chỉnh', section: 'Giảng viên' },
      { path: '/profile', label: 'Hồ sơ giảng viên', section: 'Tài khoản' },
    ];
  }

  // Admin (Giáo vụ Khoa)
  return [
    ...commonPublic,
    { path: '/admin-review', label: 'Duyệt đề tài & Trùng lặp', section: 'Giáo vụ Khoa' },
    { path: '/admin-periods', label: 'Cấu hình đợt đăng ký', section: 'Giáo vụ Khoa' },
    { path: '/admin-assignments', label: 'Giao đề tài chính thức', section: 'Giáo vụ Khoa' },
    { path: '/adjustments', label: 'Điều chỉnh sau phân công', section: 'Giáo vụ Khoa' },
    { path: '/progress', label: 'Giám sát tiến độ nhóm', section: 'Giáo vụ Khoa' },
    { path: '/admin-stats', label: 'Thống kê & Xuất dữ liệu', section: 'Báo cáo & Hệ thống' },
    { path: '/login', label: 'Tài khoản & Phân quyền', section: 'Báo cáo & Hệ thống' },
  ];
}

export function renderShell({ currentPath, pageTitle }) {
  const user = getCurrentUser();
  const db = getState();

  const sidebar = document.getElementById('app-sidebar');
  const header = document.getElementById('app-header');
  const footer = document.getElementById('app-footer');

  const navItems = getNavItemsForRole(user?.role || null);
  const sections = [];
  navItems.forEach((item) => {
    if (!sections.includes(item.section)) sections.push(item.section);
  });

  // Compute small contextual badges
  const pendingThesesCount = user?.role === 'admin'
    ? db.theses.filter((t) => t.status === 'pending_review').length
    : 0;
  const pendingRegsCount = user?.role === 'lecturer'
    ? db.registrations.filter((r) => {
        const lec = db.lecturers.find((l) => l.userId === user.id);
        return lec && r.lecturerId === lec.lecturerId && r.status === 'pending_lecturer';
      }).length
    : 0;

  sidebar.innerHTML = `
    <div class="sidebar-brand">
      <img class="brand-logo-img" src="https://qnu.edu.vn/Resources/Images/0logoDHQNnew.jpg" onerror="this.onerror=null;this.src='./assets/images/qnu-mark.svg'" alt="Logo Trường Đại học Quy Nhơn" />
      <div class="brand-text">
        <strong>QNU Thesis</strong>
        <span>ĐẠI HỌC QUY NHƠN</span>
      </div>
    </div>
    <nav class="sidebar-nav">
      ${sections
        .map((sec) => {
          const items = navItems.filter((i) => i.section === sec);
          return `
            <div class="nav-section-label">${escapeHtml(sec)}</div>
            ${items
              .map((item) => {
                const isActive = currentPath === item.path || (currentPath === '/thesis-detail' && item.path === '/theses');
                let badgeHtml = '';
                if (item.path === '/admin-review' && pendingThesesCount > 0) {
                  badgeHtml = `<span class="nav-badge">${pendingThesesCount}</span>`;
                } else if (item.path === '/registrations' && pendingRegsCount > 0) {
                  badgeHtml = `<span class="nav-badge">${pendingRegsCount}</span>`;
                }
                return `
                  <button type="button" class="nav-item ${isActive ? 'active' : ''}" data-nav-path="${item.path}">
                    <span class="nav-item-left">${escapeHtml(item.label)}</span>
                    ${badgeHtml}
                  </button>
                `;
              })
              .join('')}
          `;
        })
        .join('')}
    </nav>
    <div class="sidebar-footer">
      ${
        user
          ? `
        <div class="text-sm font-semibold">${escapeHtml(user.fullName)}</div>
        <div class="text-xs text-muted">${escapeHtml(getRoleLabel(user.role))}</div>
        <div class="flex gap-2 mt-2">
          <button type="button" class="btn btn-secondary btn-sm w-full" id="sidebar-logout-btn">Đăng xuất</button>
        </div>
      `
          : `
        <div class="text-xs text-muted mb-2">Chế độ khách — Tra cứu công khai</div>
        <button type="button" class="btn btn-primary btn-sm w-full" data-nav-path="/login">Đăng nhập QNU</button>
      `
      }
    </div>
  `;

  const userNotifs = user
    ? db.notifications.filter((n) => n.userId === user.id)
    : [];
  const unreadCount = userNotifs.filter((n) => !n.read).length;

  header.innerHTML = `
    <div class="topbar-left">
      <button type="button" class="menu-toggle-btn" id="mobile-menu-btn" aria-label="Mở menu">☰</button>
      <h1 class="topbar-title">${escapeHtml(pageTitle || 'QNU Thesis Management')}</h1>
    </div>
    <div class="topbar-actions">
      <button type="button" class="btn btn-ghost btn-sm" id="reset-demo-btn" title="Khôi phục toàn bộ dữ liệu demo ban đầu">
        Khôi phục Demo
      </button>
      ${
        user
          ? `
        <div class="notif-wrapper">
          <button type="button" class="btn btn-secondary btn-sm" id="notif-toggle-btn">
            Thông báo ${unreadCount > 0 ? `<span class="nav-badge">${unreadCount}</span>` : ''}
          </button>
          <div id="notif-popover" class="notif-popover" style="display:none;">
            <div class="card-header" style="padding:0.75rem 1rem;margin:0;">
              <strong class="text-sm">Thông báo (${unreadCount} chưa đọc)</strong>
              ${unreadCount > 0 ? '<button type="button" class="btn btn-ghost btn-sm" id="mark-all-read-btn">Đọc hết</button>' : ''}
            </div>
            <div style="padding:0.5rem;">
              ${
                userNotifs.length
                  ? userNotifs
                      .slice(0, 12)
                      .map(
                        (n) => `
                    <div class="comment-item ${n.read ? '' : 'lecturer'}" style="cursor:pointer;" data-notif-id="${n.id}" data-notif-link="${escapeHtml(n.link)}">
                      <div class="flex justify-between gap-2">
                        <strong class="text-xs">${escapeHtml(n.title)}</strong>
                        ${n.read ? '' : '<span class="badge badge-primary" style="font-size:0.65rem;">Mới</span>'}
                      </div>
                      <div class="text-xs text-secondary mt-1">${escapeHtml(n.message)}</div>
                      <div class="text-xs text-muted mt-1">${formatDateTime(n.createdAt)}</div>
                    </div>
                  `
                      )
                      .join('')
                  : '<p class="text-xs text-muted text-center" style="padding:1rem;">Chưa có thông báo mới.</p>'
              }
            </div>
          </div>
        </div>
        <span class="badge badge-primary">${escapeHtml(getRoleLabel(user.role))}</span>
      `
          : `
        <button type="button" class="btn btn-primary btn-sm" data-nav-path="/login">Đăng nhập</button>
      `
      }
    </div>
  `;

  footer.innerHTML = `
    <span><strong>QNU Thesis Management</strong> — Khoa Công nghệ thông tin, Trường Đại học Quy Nhơn</span>
    <span>Phiên bản Demo Frontend (ES6 Modules + LocalStorage — không thay thế xác thực máy chủ)</span>
  `;

  // Bind sidebar & header interactions
  const closeDrawer = () => {
    sidebar.classList.remove('open');
    document.getElementById('sidebar-backdrop')?.classList.remove('open');
  };

  document.querySelectorAll('[data-nav-path]').forEach((el) => {
    el.addEventListener('click', () => {
      closeDrawer();
      navigate(el.getAttribute('data-nav-path'));
    });
  });

  const mobileBtn = document.getElementById('mobile-menu-btn');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (mobileBtn) {
    mobileBtn.addEventListener('click', () => {
      sidebar.classList.toggle('open');
      backdrop?.classList.toggle('open');
    });
  }
  if (backdrop) {
    backdrop.onclick = closeDrawer;
  }

  const logoutBtn = document.getElementById('sidebar-logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      logout();
      showToast('Đã đăng xuất khỏi hệ thống.', 'info');
      navigate('/home');
    });
  }

  const resetBtn = document.getElementById('reset-demo-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      confirmModal({
        title: 'Khôi phục dữ liệu demo ban đầu',
        message: 'Mọi thay đổi hiện tại trong trình duyệt (đề tài, đăng ký, bài nộp, điểm) sẽ được đặt lại về dữ liệu mẫu ban đầu. Tiếp tục?',
        confirmText: 'Khôi phục dữ liệu',
        confirmVariant: 'btn-danger',
        onConfirm: () => {
          resetDemoData();
          showToast('Đã khôi phục dữ liệu demo ban đầu.', 'success');
          navigate('/home');
        },
      });
    });
  }

  const notifBtn = document.getElementById('notif-toggle-btn');
  const notifPop = document.getElementById('notif-popover');
  if (notifBtn && notifPop) {
    notifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      notifPop.style.display = notifPop.style.display === 'none' ? 'block' : 'none';
    });
    document.addEventListener(
      'click',
      (e) => {
        if (!notifPop.contains(e.target) && e.target !== notifBtn) {
          notifPop.style.display = 'none';
        }
      },
      { once: true }
    );
  }

  const markReadBtn = document.getElementById('mark-all-read-btn');
  if (markReadBtn && user) {
    markReadBtn.addEventListener('click', () => {
      mutateState((draft) => {
        draft.notifications.forEach((n) => {
          if (n.userId === user.id) n.read = true;
        });
      });
      renderShell({ currentPath, pageTitle });
    });
  }

  document.querySelectorAll('[data-notif-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-notif-id');
      const link = el.getAttribute('data-notif-link') || '#/home';
      mutateState((draft) => {
        const target = draft.notifications.find((n) => n.id === id);
        if (target) target.read = true;
      });
      const cleanPath = link.startsWith('#') ? link.slice(1) : link;
      navigate(cleanPath);
    });
  });
}


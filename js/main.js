import { registerRoute, setRenderHandler, startRouter, navigate } from './core/router.js';
import { getState } from './core/store.js';
import { getRoleLabel } from './core/auth.js';
import { escapeHtml } from './core/utils.js';
import { renderShell } from './components/layout.js';

import { renderHomeView } from './views/homeView.js';
import { renderLoginView } from './views/loginView.js';
import { renderProfileView } from './views/profileView.js';
import { renderThesisBankView } from './views/thesisBankView.js';
import { renderThesisDetailView } from './views/thesisDetailView.js';
import { renderRegistrationView } from './views/registrationView.js';
import { renderProgressView } from './views/progressView.js';
import { renderAdminStatsView } from './views/adminStatsView.js';
import { renderLecturerThesesView } from './views/lecturerThesesView.js';
import { renderAdminReviewView } from './views/adminReviewView.js';
import { renderAdminPeriodsView } from './views/adminPeriodsView.js';
import { renderAiSuggestView } from './views/aiSuggestView.js';
import { renderAdminAssignView } from './views/adminAssignView.js';
import { renderAdjustmentView } from './views/adjustmentView.js';

// Register all 14 screen groups with explicit RBAC rules
registerRoute('/home', {
  title: 'Trang chủ & Tổng quan',
  authRequired: false,
  roles: [],
  render: renderHomeView,
});

registerRoute('/login', {
  title: 'Đăng nhập & Phân quyền',
  authRequired: false,
  roles: [],
  render: renderLoginView,
});

registerRoute('/profile', {
  title: 'Hồ sơ cá nhân',
  authRequired: true,
  roles: ['student', 'lecturer', 'admin'],
  render: renderProfileView,
});

registerRoute('/theses', {
  title: 'Ngân hàng đề tài',
  authRequired: false,
  roles: [],
  render: renderThesisBankView,
});

registerRoute('/thesis-detail', {
  title: 'Chi tiết đề tài',
  authRequired: false,
  roles: [],
  render: renderThesisDetailView,
});

registerRoute('/registrations', {
  title: 'Đăng ký & Xét duyệt đề tài',
  authRequired: true,
  roles: ['student', 'lecturer', 'admin'],
  render: renderRegistrationView,
});

registerRoute('/progress', {
  title: 'Theo dõi tiến độ & Phản hồi',
  authRequired: true,
  roles: ['student', 'lecturer', 'admin'],
  render: renderProgressView,
});

registerRoute('/admin-stats', {
  title: 'Thống kê & Xuất dữ liệu',
  authRequired: true,
  roles: ['admin'],
  render: renderAdminStatsView,
});

registerRoute('/lecturer-theses', {
  title: 'Đề xuất & Khởi tạo đề tài',
  authRequired: true,
  roles: ['lecturer'],
  render: renderLecturerThesesView,
});

registerRoute('/admin-review', {
  title: 'Duyệt đề tài & Rà soát trùng lặp',
  authRequired: true,
  roles: ['admin'],
  render: renderAdminReviewView,
});

registerRoute('/admin-periods', {
  title: 'Cấu hình đợt đăng ký & Trạng thái',
  authRequired: true,
  roles: ['admin'],
  render: renderAdminPeriodsView,
});

registerRoute('/ai-suggest', {
  title: 'AI Gợi ý đề tài & Giảng viên',
  authRequired: true,
  roles: ['student'],
  render: renderAiSuggestView,
});

registerRoute('/admin-assignments', {
  title: 'Tổng hợp & Giao đề tài chính thức',
  authRequired: true,
  roles: ['admin'],
  render: renderAdminAssignView,
});

registerRoute('/adjustments', {
  title: 'Điều chỉnh sau phân công',
  authRequired: true,
  roles: ['student', 'lecturer', 'admin'],
  render: renderAdjustmentView,
});

setRenderHandler(({ route, path, params, forbidden, requiredRoles, accessMessage }) => {
  const mainEl = document.getElementById('app-content');
  const pageTitle = forbidden ? 'Không có quyền truy cập' : route?.title || 'QNU Thesis Management';

  renderShell({ currentPath: path, pageTitle });

  if (forbidden) {
    const allowedText = (requiredRoles || []).map(getRoleLabel).join(', ');
    mainEl.innerHTML = `
      <div class="empty-state">
        <span class="badge badge-danger mb-2">403 — Phân quyền truy cập</span>
        <h3>Bạn không có quyền truy cập chức năng này</h3>
        <p>Chức năng này chỉ dành cho vai trò: <strong>${escapeHtml(allowedText)}</strong>.</p>
        <button type="button" class="btn btn-primary" id="btn-back-home-403">Quay về Trang chủ</button>
      </div>
    `;
    mainEl.querySelector('#btn-back-home-403').onclick = () => navigate('/home');
    return;
  }

  if (route && typeof route.render === 'function') {
    route.render(mainEl, { params, accessMessage });
  }
});

// Initialize store & start SPA router
getState();
startRouter();


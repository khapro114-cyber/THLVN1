import { getCurrentUser } from './auth.js';

const routes = new Map();
let onRenderHandler = null;

export function registerRoute(path, config) {
  routes.set(path, config);
}

export function setRenderHandler(fn) {
  onRenderHandler = fn;
}

export function parseHash() {
  const raw = window.location.hash || '#/home';
  const cleaned = raw.startsWith('#') ? raw.slice(1) : raw;
  const [pathPart, queryPart] = cleaned.split('?');
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
  const params = new URLSearchParams(queryPart || '');
  return { path, params };
}

export function navigate(path, query = {}) {
  const qs = new URLSearchParams(query).toString();
  const target = qs ? `#${path}?${qs}` : `#${path}`;
  if (window.location.hash === target) {
    renderCurrentRoute();
  } else {
    window.location.hash = target;
  }
}

export function renderCurrentRoute() {
  const { path, params } = parseHash();
  const route = routes.get(path) || routes.get('/home');
  if (!route) return;

  const user = getCurrentUser();
  if (route.authRequired && !user) {
    if (onRenderHandler) {
      onRenderHandler({
        route: routes.get('/login'),
        path: '/login',
        params: new URLSearchParams({ redirect: path }),
        accessMessage: 'Vui lòng đăng nhập bằng tài khoản QNU để truy cập chức năng này.',
      });
    }
    return;
  }

  if (route.roles && route.roles.length > 0) {
    if (!user || !route.roles.includes(user.role)) {
      if (onRenderHandler) {
        onRenderHandler({
          route: null,
          path,
          params,
          forbidden: true,
          requiredRoles: route.roles,
        });
      }
      return;
    }
  }

  if (onRenderHandler) {
    onRenderHandler({ route, path, params, forbidden: false });
  }
}

export function startRouter() {
  window.addEventListener('hashchange', renderCurrentRoute);
  renderCurrentRoute();
}


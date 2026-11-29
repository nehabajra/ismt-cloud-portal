/* ISMT Cloud Management Portal - client application.
 * Authentication state lives in an HttpOnly session cookie set by the server.
 * The CSRF token is held in memory for the current page only.
 * Only non-sensitive UI preferences (sidebar state, remembered email) are stored in the browser. */
(function () {
  'use strict';

  const LOGO_URL = 'https://ismt.edu.np/Frontend/assets/images/logos/logo-ismt.png';
  const TICKET_CATEGORIES = ['Account Access', 'Email', 'Network and Wi-Fi', 'Software', 'Hardware', 'Learning Platform', 'Other'];
  const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
  const TICKET_PRIORITIES = ['low', 'normal', 'high'];
  const STATUS_LABELS = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' };
  const ANNOUNCEMENT_CATEGORIES = ['General', 'Academic', 'Examinations', 'Student Services', 'IT Services', 'Campus'];
  const ANNOUNCEMENT_PRIORITIES = ['normal', 'high', 'urgent'];
  const PORTAL_HINTS = {
    student: 'Use your student email address and portal password.',
    staff: 'Use your staff email address and portal password.',
    admin: 'Administrator access is restricted to authorised ISMT staff.',
  };
  const REMEMBER_KEY = 'ismt-portal-remembered-email';
  const SIDEBAR_KEY = 'ismt-portal-sidebar';

  const NAV = {
    learner: [
      { key: 'dashboard', label: 'Dashboard', icon: 'bi-speedometer2', href: 'dashboard.html' },
      { key: 'courses', label: 'Courses', icon: 'bi-journal-bookmark', href: 'courses.html' },
      { key: 'resources', label: 'Learning Resources', icon: 'bi-folder2-open', href: 'resources.html' },
      { key: 'announcements', label: 'Announcements', icon: 'bi-megaphone', href: 'announcements.html' },
      { key: 'services', label: 'Student Services', icon: 'bi-building', href: 'services.html' },
      { key: 'support', label: 'IT Support Centre', icon: 'bi-tools', href: 'support.html' },
      { key: 'cloud-status', label: 'Cloud Services', icon: 'bi-cloud-check', href: 'cloud-status.html' },
    ],
    admin: [
      { key: 'admin', label: 'Admin Dashboard', icon: 'bi-shield-lock', href: 'admin.html' },
      { key: 'courses', label: 'Courses', icon: 'bi-journal-bookmark', href: 'courses.html' },
      { key: 'resources', label: 'Learning Resources', icon: 'bi-folder2-open', href: 'resources.html' },
      { key: 'announcements', label: 'Announcements', icon: 'bi-megaphone', href: 'announcements.html' },
      { key: 'services', label: 'Student Services', icon: 'bi-building', href: 'services.html' },
      { key: 'cloud-status', label: 'Cloud Services', icon: 'bi-cloud-check', href: 'cloud-status.html' },
    ],
  };

  /* ---------- Helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
  const titleCase = (s) => String(s || '').replace(/\b\w/g, (c) => c.toUpperCase());
  const initials = (name) => String(name || '?').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const spinner = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>';
  const skeletonBlock = () => '<div class="skeleton-block" aria-hidden="true"><span class="skeleton"></span><span class="skeleton"></span><span class="skeleton"></span></div>';
  const loadingBlock = () => `<div class="p-3" role="status" aria-label="Loading">${skeletonBlock()}</div>`;
  const skeletonRows = (cols, rows = 4) => Array.from({ length: rows }, () =>
    `<tr>${Array.from({ length: cols }, () => '<td><span class="skeleton"></span></td>').join('')}</tr>`).join('');
  const emptyState = (icon, message) => `<div class="empty-state"><i class="bi bi-${icon}"></i>${esc(message)}</div>`;
  const statusBadge = (s) => `<span class="badge-status badge-status-${esc(s)}">${esc(STATUS_LABELS[s] || s)}</span>`;
  const priorityBadge = (p) => `<span class="badge-priority badge-priority-${esc(p)}">${esc(titleCase(p))}</span>`;
  const optionList = (values, selected, label = (v) => titleCase(v)) =>
    values.map((v) => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(label(v))}</option>`).join('');

  function debounce(fn, wait) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  }

  function toast(message, variant = 'success') {
    const container = $('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast align-items-center text-bg-${variant} border-0`;
    el.setAttribute('role', 'status');
    el.innerHTML = `<div class="d-flex"><div class="toast-body">${esc(message)}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button></div>`;
    container.appendChild(el);
    el.addEventListener('hidden.bs.toast', () => el.remove());
    new bootstrap.Toast(el, { delay: 4000 }).show();
  }

  function showAlert(message, variant = 'danger') {
    const target = $('page-alert');
    if (!target) return toast(message, variant === 'danger' ? 'warning' : variant);
    target.innerHTML = `<div class="alert alert-${variant === 'danger' ? 'warning' : variant} alert-dismissible fade show border-0 shadow-sm" role="alert" style="border-left:4px solid var(--orange)!important;">
      ${esc(message)}<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button></div>`;
  }

  function setFormErrors(form, errors = {}) {
    form.querySelectorAll('[name]').forEach((el) => {
      const message = errors[el.name] || '';
      el.classList.toggle('is-invalid', Boolean(message));
      const feedback = el.parentElement && el.parentElement.querySelector('.invalid-feedback');
      if (feedback) feedback.textContent = message;
    });
  }

  function openModal(id) { bootstrap.Modal.getOrCreateInstance($(id)).show(); }
  function closeModal(id) { bootstrap.Modal.getOrCreateInstance($(id)).hide(); }

  function setBusy(button, busy, idleLabel) {
    button.disabled = busy;
    button.innerHTML = busy ? `${spinner}Please wait…` : idleLabel;
  }

  /* Client-side pagination for tables. The server returns full lists for this demonstration. */
  function createPager(tableWrapper, pageSize, renderRows) {
    let items = [];
    let page = 1;
    const bar = document.createElement('div');
    bar.className = 'pager d-flex justify-content-between align-items-center flex-wrap gap-2 px-3 py-2';
    tableWrapper.insertAdjacentElement('afterend', bar);

    const draw = () => {
      const pages = Math.max(1, Math.ceil(items.length / pageSize));
      page = Math.min(Math.max(1, page), pages);
      const start = (page - 1) * pageSize;
      renderRows(items.slice(start, start + pageSize), items.length);
      if (items.length <= pageSize) {
        bar.innerHTML = `<span class="small text-muted">${items.length} item${items.length === 1 ? '' : 's'}</span>`;
        return;
      }
      const links = [];
      links.push(`<li class="page-item ${page === 1 ? 'disabled' : ''}"><button class="page-link" data-page="${page - 1}" aria-label="Previous page">&lsaquo;</button></li>`);
      for (let p = 1; p <= pages; p += 1) {
        links.push(`<li class="page-item ${p === page ? 'active' : ''}"><button class="page-link" data-page="${p}" ${p === page ? 'aria-current="page"' : ''}>${p}</button></li>`);
      }
      links.push(`<li class="page-item ${page === pages ? 'disabled' : ''}"><button class="page-link" data-page="${page + 1}" aria-label="Next page">&rsaquo;</button></li>`);
      bar.innerHTML = `<span class="small text-muted">Showing ${start + 1}–${Math.min(start + pageSize, items.length)} of ${items.length}</span>
        <nav aria-label="Table pages"><ul class="pagination pagination-sm mb-0">${links.join('')}</ul></nav>`;
    };

    bar.addEventListener('click', (event) => {
      const button = event.target.closest('[data-page]');
      if (!button || button.closest('.disabled')) return;
      page = Number(button.dataset.page);
      draw();
    });

    return {
      set(newItems) { items = newItems; page = 1; draw(); },
      showLoading(cols) { tableWrapper.querySelector('tbody').innerHTML = skeletonRows(cols); },
    };
  }

  /* ---------- API client ---------- */
  const api = {
    csrf: null,
    async ensureCsrf() {
      if (!this.csrf) {
        const res = await fetch('/api/auth/csrf', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
        this.csrf = (await res.json()).csrf_token;
      }
      return this.csrf;
    },
    async request(method, path, body) {
      const headers = { Accept: 'application/json' };
      const options = { method, credentials: 'same-origin', headers };
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
      }
      if (method !== 'GET') headers['X-CSRF-Token'] = await this.ensureCsrf();
      const res = await fetch(path, options);
      let data = null;
      try { data = await res.json(); } catch (_) { data = null; }
      if (!res.ok) {
        const error = new Error((data && data.error) || `Request failed (HTTP ${res.status}).`);
        error.status = res.status;
        error.details = (data && data.errors) || {};
        throw error;
      }
      return data;
    },
    get(path) { return this.request('GET', path); },
    post(path, body) { return this.request('POST', path, body); },
    put(path, body) { return this.request('PUT', path, body); },
    patch(path, body) { return this.request('PATCH', path, body); },
    del(path) { return this.request('DELETE', path); },
  };

  async function fetchCurrentUser() {
    try {
      return (await api.get('/api/auth/me')).user;
    } catch (_) {
      return null;
    }
  }

  /* ---------- Application shell ---------- */
  function renderShell(user, page) {
    const items = user.role === 'admin' ? NAV.admin : NAV.learner;
    const pageItem = items.find((i) => i.key === page);
    const pageLabel = pageItem ? pageItem.label : 'Portal';

    $('sidebar').innerHTML = `
      <div class="sidebar-brand">
        <img class="sidebar-logo" src="${LOGO_URL}" alt="ISMT College logo">
        <div class="sidebar-brand-text"><div class="brand-title">Cloud Management</div><div class="brand-sub">ISMT College</div></div>
      </div>
      <nav class="sidebar-nav" aria-label="Main navigation">
        <div class="nav-section-label">Workspace</div>
        ${items.map((i) => `<a href="${i.href}" class="${i.key === page ? 'active' : ''}" title="${esc(i.label)}"
          ${i.key === page ? 'aria-current="page"' : ''}><i class="bi ${i.icon}" aria-hidden="true"></i><span class="nav-label">${esc(i.label)}</span></a>`).join('')}
      </nav>
      <div class="sidebar-footer">Demonstration environment<br>Fictional data only</div>`;

    $('topbar').innerHTML = `
      <div class="topbar-left">
        <button class="icon-btn menu-toggle" id="menu-toggle" aria-label="Toggle navigation"><i class="bi bi-list"></i></button>
        <span class="brand-name">ISMT Cloud Management Portal</span>
        <span class="breadcrumb-divider-line d-none d-lg-block" aria-hidden="true"></span>
        <nav aria-label="Breadcrumb" class="breadcrumb-nav d-none d-lg-block">
          <ol class="breadcrumb mb-0"><li class="breadcrumb-item">Portal</li><li class="breadcrumb-item active" aria-current="page">${esc(pageLabel)}</li></ol>
        </nav>
      </div>
      <div class="topbar-right">
        <span class="env-badge" title="Environment"><span class="env-dot"></span>Production</span>
        <div class="global-search">
          <i class="bi bi-search" aria-hidden="true"></i>
          <input id="global-search" type="search" class="form-control" placeholder="Search courses and resources" aria-label="Search courses and resources" autocomplete="off">
          <div id="search-results" class="search-results d-none" role="listbox"></div>
        </div>
        <a class="icon-btn" href="services.html" aria-label="Help and student services" title="Help"><i class="bi bi-question-circle"></i></a>
        <div class="dropdown">
          <button class="icon-btn" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Notifications" title="Notifications">
            <i class="bi bi-bell"></i><span class="notif-dot d-none" id="notif-dot"></span>
          </button>
          <div class="dropdown-menu dropdown-menu-end p-0" style="width:340px">
            <div class="px-3 py-2 fw-semibold border-bottom">Latest announcements</div>
            <div id="notification-list" class="p-2 small">${skeletonBlock()}</div>
          </div>
        </div>
        <div class="dropdown">
          <button class="profile-trigger d-flex align-items-center gap-2" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Account menu">
            <span class="avatar" aria-hidden="true">${esc(initials(user.full_name))}</span>
            <span class="d-none d-md-inline small fw-semibold">${esc(user.full_name)}</span>
            <i class="bi bi-chevron-down small text-muted" aria-hidden="true"></i>
          </button>
          <ul class="dropdown-menu dropdown-menu-end">
            <li class="dropdown-header">${esc(titleCase(user.role))} · ${esc(user.email)}</li>
            <li><a class="dropdown-item" href="${user.role === 'admin' ? 'admin.html' : 'dashboard.html'}"><i class="bi bi-house me-2"></i>Home</a></li>
            <li><hr class="dropdown-divider"></li>
            <li><button class="dropdown-item logout-item" id="logout-btn"><i class="bi bi-box-arrow-right me-2"></i>Log out</button></li>
          </ul>
        </div>
      </div>`;

    const backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';
    backdrop.id = 'sidebar-backdrop';
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', () => document.body.classList.remove('sidebar-open'));

    const mobile = () => window.matchMedia('(max-width: 991.98px)').matches;
    $('menu-toggle').addEventListener('click', () => {
      if (mobile()) {
        document.body.classList.toggle('sidebar-open');
        return;
      }
      const collapsed = document.body.classList.toggle('sidebar-collapsed');
      try { localStorage.setItem(SIDEBAR_KEY, collapsed ? 'collapsed' : 'expanded'); } catch (_) { /* preference only */ }
    });
    try {
      if (!mobile() && localStorage.getItem(SIDEBAR_KEY) === 'collapsed') document.body.classList.add('sidebar-collapsed');
    } catch (_) { /* ignore */ }

    $('logout-btn').addEventListener('click', async () => {
      try { await api.post('/api/auth/logout'); } catch (_) { /* session is cleared client-side regardless */ }
      api.csrf = null;
      location.replace('index.html');
    });

    loadNotifications();
    bindGlobalSearch();
  }

  async function loadNotifications() {
    const list = $('notification-list');
    const dot = $('notif-dot');
    try {
      const data = await api.get('/api/announcements');
      const latest = data.items.slice(0, 4);
      if (dot && latest.length) dot.classList.remove('d-none');
      list.innerHTML = latest.length
        ? latest.map((a) => `<div class="p-2 rounded"><div class="fw-semibold">${esc(a.title)}</div>
            <div class="text-muted">${fmtDate(a.published_at)} · ${esc(a.category)}</div></div>`).join('')
        : '<div class="text-muted p-2">No announcements.</div>';
    } catch (_) {
      list.innerHTML = '<div class="text-muted p-2">Notifications are unavailable.</div>';
    }
  }

  function bindGlobalSearch() {
    const input = $('global-search');
    const panel = $('search-results');
    if (!input) return;
    const run = debounce(async () => {
      const term = input.value.trim();
      if (term.length < 2) { panel.classList.add('d-none'); return; }
      panel.classList.remove('d-none');
      panel.innerHTML = `<div class="p-3">${skeletonBlock()}</div>`;
      const q = encodeURIComponent(term);
      try {
        const [courses, resources] = await Promise.all([api.get(`/api/courses?q=${q}`), api.get(`/api/resources?q=${q}`)]);
        const rows = [
          ...courses.items.slice(0, 5).map((c) => `<a class="search-result" href="courses.html" role="option"><span class="badge-soft-blue badge">Course</span><span>${esc(c.code)} · ${esc(c.title)}</span></a>`),
          ...resources.items.slice(0, 5).map((r) => `<a class="search-result" href="resources.html" role="option"><span class="badge-neutral badge">Resource</span><span>${esc(r.title)}</span></a>`),
        ];
        panel.innerHTML = rows.length ? rows.join('') : '<div class="p-3 small text-muted">No matching courses or resources.</div>';
      } catch (_) {
        panel.innerHTML = '<div class="p-3 small text-muted">Search is unavailable right now.</div>';
      }
    }, 250);
    input.addEventListener('input', run);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { panel.classList.add('d-none'); input.blur(); }
    });
    document.addEventListener('click', (event) => {
      if (!event.target.closest('.global-search')) panel.classList.add('d-none');
    });
  }

  /* ---------- Shared components ---------- */
  function announcementCard(a, isAdmin) {
    return `<div class="card card-interactive mb-3"><div class="card-body">
      <div class="d-flex flex-wrap justify-content-between gap-2 mb-2">
        <div class="d-flex flex-wrap gap-2 align-items-center">
          <span class="badge badge-neutral">${esc(a.category)}</span>
          ${priorityBadge(a.priority)}
          ${a.is_published ? '' : '<span class="badge badge-soft-orange">Draft</span>'}
        </div>
        <span class="small text-muted"><i class="bi bi-calendar3 me-1"></i>${fmtDate(a.published_at || a.created_at)}</span>
      </div>
      <h3 class="h5 mb-2">${esc(a.title)}</h3>
      <p class="mb-3" style="white-space:pre-wrap">${esc(a.body)}</p>
      <div class="d-flex justify-content-between align-items-center small text-muted flex-wrap gap-2">
        <span>Posted by ${esc(a.author)}</span>
        ${isAdmin ? `<span class="d-flex gap-2">
          <button class="btn btn-sm btn-outline-primary" data-action="edit" data-id="${a.id}"><i class="bi bi-pencil me-1"></i>Edit</button>
          <button class="btn btn-sm btn-neutral" data-action="delete" data-id="${a.id}"><i class="bi bi-trash me-1"></i>Delete</button>
        </span>` : ''}
      </div></div></div>`;
  }

  function ticketDetailHtml(t) {
    const responses = (t.responses || []).map((r) => `
      <div class="timeline-item">
        <div class="fw-semibold small">${esc(r.author_name)} <span class="badge badge-neutral ms-1">${esc(titleCase(r.author_role || ''))}</span></div>
        <div class="timeline-meta mb-1">${fmtDateTime(r.created_at)}</div>
        <div style="white-space:pre-wrap">${esc(r.message)}</div>
      </div>`).join('');
    return `
      <div class="d-flex flex-wrap gap-2 mb-3">${statusBadge(t.status)} ${priorityBadge(t.priority)}
        <span class="badge badge-neutral">${esc(t.category)}</span></div>
      <dl class="row small mb-3">
        <dt class="col-4 text-muted">Reference</dt><dd class="col-8">${esc(t.reference)}</dd>
        <dt class="col-4 text-muted">Requester</dt><dd class="col-8">${esc(t.requester ? t.requester.full_name : '')}</dd>
        <dt class="col-4 text-muted">Submitted</dt><dd class="col-8">${fmtDateTime(t.created_at)}</dd>
        <dt class="col-4 text-muted">Last updated</dt><dd class="col-8">${fmtDateTime(t.updated_at)}</dd>
      </dl>
      <h3 class="h6">${esc(t.subject)}</h3>
      <p style="white-space:pre-wrap">${esc(t.description)}</p>
      <h3 class="h6 mt-4">Responses</h3>
      ${responses || '<p class="text-muted small mb-0">No responses yet. The IT Support team will reply here.</p>'}`;
  }

  /* ---------- Page controllers ---------- */
  async function initIndex(user) {
    const cta = $('portal-cta');
    if (cta && user) {
      cta.href = user.role === 'admin' ? 'admin.html' : 'dashboard.html';
      cta.innerHTML = '<i class="bi bi-grid me-1"></i>Open my portal';
    }
    const box = $('landing-announcements');
    if (!box) return;
    try {
      const { items } = await api.get('/api/announcements');
      if (items && items.length) {
        box.innerHTML = items.slice(0, 3).map((a) => `<div class="col-md-4"><div class="card card-interactive h-100"><div class="card-body">
            <div class="mb-2 d-flex flex-wrap gap-1">${priorityBadge(a.priority)} <span class="badge badge-neutral">${esc(a.category)}</span></div>
            <h3 class="h6">${esc(a.title)}</h3>
            <p class="small text-muted mb-2">${esc(a.body.slice(0, 140))}${a.body.length > 140 ? '…' : ''}</p>
            <div class="small text-muted">${fmtDate(a.published_at)}</div></div></div></div>`).join('');
      }
    } catch (_) {
      // Keep the static announcements from HTML if API fails
    }
  }

  function initLogin(user) {
    if (user) {
      location.replace(user.role === 'admin' ? 'admin.html' : 'dashboard.html');
      return;
    }
    const form = $('login-form');
    const portalInput = $('portal-input');
    const tabs = document.querySelectorAll('[data-portal]');
    const alertBox = $('login-alert');
    const emailInput = $('email');
    const passwordInput = $('password');
    const remember = $('remember-me');

    // Only the email address is remembered, never the password.
    try {
      const saved = localStorage.getItem(REMEMBER_KEY);
      if (saved) { emailInput.value = saved; remember.checked = true; }
    } catch (_) { /* storage unavailable */ }

    tabs.forEach((tab) => tab.addEventListener('click', () => {
      tabs.forEach((t) => {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', String(t === tab));
      });
      portalInput.value = tab.dataset.portal;
      $('portal-hint').textContent = PORTAL_HINTS[tab.dataset.portal];
    }));

    const toggle = $('password-toggle');
    toggle.addEventListener('click', () => {
      const show = passwordInput.type === 'password';
      passwordInput.type = show ? 'text' : 'password';
      toggle.innerHTML = show ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      toggle.setAttribute('aria-pressed', String(show));
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      alertBox.classList.add('d-none');
      setFormErrors(form, {});
      const button = form.querySelector('button[type="submit"]');
      setBusy(button, true, 'Sign in');
      try {
        const data = await api.post('/api/auth/login', {
          email: emailInput.value.trim(),
          password: passwordInput.value,
          portal: portalInput.value,
        });
        api.csrf = data.csrf_token;
        try {
          if (remember.checked) localStorage.setItem(REMEMBER_KEY, emailInput.value.trim());
          else localStorage.removeItem(REMEMBER_KEY);
        } catch (_) { /* storage unavailable */ }
        location.replace(data.user.role === 'admin' ? 'admin.html' : 'dashboard.html');
      } catch (err) {
        alertBox.textContent = err.message;
        alertBox.classList.remove('d-none');
        setFormErrors(form, err.details);
        setBusy(button, false, 'Sign in');
      }
    });
  }

  async function initDashboard(user) {
    const data = await api.get('/api/dashboard');
    const profile = data.profile || {};
    $('welcome-title').textContent = `Welcome back, ${user.full_name.split(' ')[0]}`;

    const row = (label, value) => `<dt class="col-5 text-muted">${esc(label)}</dt><dd class="col-7 mb-2">${esc(value)}</dd>`;
    $('profile-card').innerHTML = `
      <div class="d-flex align-items-center gap-3 mb-3">
        <span class="avatar" style="width:52px;height:52px;font-size:1.05rem">${esc(initials(user.full_name))}</span>
        <div><div class="fw-semibold fs-5">${esc(user.full_name)}</div><div class="text-muted small">${esc(user.email)}</div></div>
      </div>
      <dl class="row small mb-0">
        ${row('Role', titleCase(user.role))}
        ${profile.student_number ? row('Student number', profile.student_number) : ''}
        ${profile.programme ? row('Programme', profile.programme) : ''}
        ${profile.year_of_study ? row('Year of study', profile.year_of_study) : ''}
        ${profile.staff_number ? row('Staff number', profile.staff_number) : ''}
        ${profile.department ? row('Department', profile.department) : ''}
        ${profile.job_title ? row('Job title', profile.job_title) : ''}
      </dl>`;

    $('stat-courses').textContent = data.courses.length;
    $('stat-open').textContent = data.ticket_counts.open;
    $('stat-tickets').textContent = data.ticket_counts.total;
    $('stat-announcements').textContent = data.announcements.length;

    $('course-list').innerHTML = data.courses.length
      ? data.courses.map((c) => `<div class="list-item d-flex justify-content-between align-items-center gap-2">
          <div><span class="course-code">${esc(c.code)}</span><div class="fw-semibold mt-1">${esc(c.title)}</div>
          <div class="small text-muted">${esc(c.lecturer || 'Lecturer to be confirmed')}</div></div>
          <a class="btn btn-sm btn-outline-primary" href="courses.html">View</a></div>`).join('')
      : emptyState('journal-x', 'You are not enrolled in any courses yet.');

    $('announcement-list').innerHTML = data.announcements.length
      ? data.announcements.map((a) => `<div class="list-item">
          <div class="d-flex justify-content-between gap-2"><span class="fw-semibold">${esc(a.title)}</span>${priorityBadge(a.priority)}</div>
          <div class="small text-muted">${esc(a.category)} · ${fmtDate(a.published_at)}</div></div>`).join('')
      : emptyState('megaphone', 'No announcements right now.');

    $('activity-list').innerHTML = data.tickets.length
      ? data.tickets.map((t) => `<div class="timeline-item">
          <div class="d-flex justify-content-between gap-2"><span class="fw-semibold">${esc(t.subject)}</span>${statusBadge(t.status)}</div>
          <div class="timeline-meta">${esc(t.reference)} · updated ${fmtDateTime(t.updated_at)}</div></div>`).join('')
      : emptyState('clock-history', 'No recent support activity.');

    $('resource-list').innerHTML = data.resources.length
      ? data.resources.map((r) => `<div class="list-item d-flex justify-content-between align-items-center gap-2">
          <div><div class="fw-semibold">${esc(r.title)}</div><div class="small text-muted">${esc(r.category)}${r.course_code ? ' · ' + esc(r.course_code) : ''}</div></div>
          ${r.download_url ? `<a class="btn btn-sm btn-outline-primary" href="${esc(r.download_url)}" download aria-label="Download ${esc(r.title)}"><i class="bi bi-download"></i></a>`
            : '<a class="btn btn-sm btn-outline-secondary" href="resources.html">Details</a>'}</div>`).join('')
      : emptyState('folder2-open', 'No learning resources yet.');
  }

  async function initCourses() {
    const search = $('course-search');
    const level = $('course-level');
    const grid = $('course-grid');
    const count = $('course-count');

    const courseCard = (c) => `
      <div class="col-md-6 col-xl-4"><div class="card card-interactive h-100 course-card"><div class="card-body d-flex flex-column">
        <div class="d-flex justify-content-between align-items-start mb-2">
          <span class="course-code">${esc(c.code)}</span>
          ${c.enrolled ? '<span class="badge badge-solid-blue">Enrolled</span>' : `<span class="badge badge-neutral">Level ${esc(c.level)}</span>`}
        </div>
        <h3 class="h6 mb-1">${esc(c.title)}</h3>
        <p class="small text-muted flex-grow-1 mb-3">${esc(c.description)}</p>
        <div class="d-flex justify-content-between small text-muted mb-3 flex-wrap gap-1">
          <span><i class="bi bi-person-badge me-1"></i>${esc(c.lecturer || 'To be confirmed')}</span>
          <span>${esc(c.credits)} credits · ${esc(c.module_count)} modules</span></div>
        <button class="btn btn-outline-primary btn-sm align-self-start" data-course-id="${c.id}"><i class="bi bi-eye me-1"></i>View course</button>
      </div></div></div>`;

    const load = debounce(async () => {
      grid.innerHTML = `<div class="col-12">${loadingBlock()}</div>`;
      const params = new URLSearchParams();
      if (search.value.trim()) params.set('q', search.value.trim());
      if (level.value) params.set('level', level.value);
      try {
        const { items } = await api.get(`/api/courses?${params}`);
        count.textContent = `${items.length} course${items.length === 1 ? '' : 's'}`;
        grid.innerHTML = items.length ? items.map(courseCard).join('') : `<div class="col-12">${emptyState('journal-x', 'No courses match your search.')}</div>`;
      } catch (err) {
        showAlert(err.message);
      }
    }, 250);

    search.addEventListener('input', load);
    level.addEventListener('change', load);
    grid.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-course-id]');
      if (!button) return;
      try {
        const c = await api.get(`/api/courses/${button.dataset.courseId}`);
        $('course-modal-title').textContent = `${c.code} · ${c.title}`;
        $('course-modal-body').innerHTML = `
          <p>${esc(c.description)}</p>
          <p class="small text-muted">Lecturer: ${esc(c.lecturer || 'To be confirmed')} · ${esc(c.credits)} credits · Level ${esc(c.level)}</p>
          <h3 class="h6 mt-4">Modules</h3>
          <ol class="list-group list-group-numbered mb-4">${c.modules.map((m) => `
            <li class="list-group-item"><div class="fw-semibold">${esc(m.title)}</div><div class="small text-muted">${esc(m.summary)}</div></li>`).join('')}
          </ol>
          <h3 class="h6">Learning resources</h3>
          ${c.resources.length ? `<ul class="list-unstyled mb-0">${c.resources.map((r) => `
            <li class="mb-2 d-flex align-items-center gap-2"><i class="bi bi-file-earmark-text text-primary"></i>
              <span>${esc(r.title)}</span><span class="badge badge-neutral">${esc(r.category)}</span>
              ${r.download_url ? `<a href="${esc(r.download_url)}" download class="ms-auto small fw-semibold">Download</a>` : ''}</li>`).join('')}</ul>`
            : '<p class="text-muted mb-0">No resources have been published for this course yet.</p>'}`;
        openModal('course-modal');
      } catch (err) {
        showAlert(err.message);
      }
    });
    await load();
  }

  async function initResources() {
    const search = $('resource-search');
    const category = $('resource-category');
    const body = $('resource-body');
    let categoriesLoaded = false;

    const pager = createPager(body.closest('.table-responsive'), 8, (rows) => {
      body.innerHTML = rows.length ? rows.map((r) => `<tr>
          <td><div class="fw-semibold">${esc(r.title)}</div><div class="small text-muted">${esc(r.description)}</div></td>
          <td><span class="badge badge-neutral">${esc(r.category)}</span></td>
          <td>${esc(r.course_code || '—')}</td>
          <td>${r.download_url ? `<a class="btn btn-sm btn-outline-primary" href="${esc(r.download_url)}" download>
            <i class="bi bi-download me-1"></i>Download</a>` : '<span class="small text-muted">No file attached</span>'}</td>
        </tr>`).join('')
        : `<tr><td colspan="4">${emptyState('search', 'No resources match your filters.')}</td></tr>`;
    });

    const load = debounce(async () => {
      pager.showLoading(4);
      const params = new URLSearchParams();
      if (search.value.trim()) params.set('q', search.value.trim());
      if (category.value) params.set('category', category.value);
      try {
        const data = await api.get(`/api/resources?${params}`);
        if (!categoriesLoaded) {
          category.insertAdjacentHTML('beforeend', optionList(data.categories, '', (v) => v));
          categoriesLoaded = true;
        }
        pager.set(data.items);
      } catch (err) {
        showAlert(err.message);
      }
    }, 250);

    search.addEventListener('input', load);
    category.addEventListener('change', load);
    await load();
  }

  async function initAnnouncements(user) {
    const isAdmin = user.role === 'admin';
    const list = $('announcement-list');
    const search = $('ann-search');
    const category = $('ann-category');
    const priority = $('ann-priority');
    const cache = new Map();

    category.insertAdjacentHTML('beforeend', optionList(ANNOUNCEMENT_CATEGORIES, '', (v) => v));
    priority.insertAdjacentHTML('beforeend', optionList(ANNOUNCEMENT_PRIORITIES, '', (v) => titleCase(v)));
    if (isAdmin) $('new-announcement-btn').classList.remove('d-none');

    const load = debounce(async () => {
      list.innerHTML = `<div class="card mb-3"><div class="card-body">${skeletonBlock()}</div></div>`;
      const params = new URLSearchParams();
      if (search.value.trim()) params.set('q', search.value.trim());
      if (category.value) params.set('category', category.value);
      if (priority.value) params.set('priority', priority.value);
      if (isAdmin) params.set('include_unpublished', '1');
      try {
        const { items } = await api.get(`/api/announcements?${params}`);
        cache.clear();
        items.forEach((a) => cache.set(String(a.id), a));
        list.innerHTML = items.length ? items.map((a) => announcementCard(a, isAdmin)).join('')
          : emptyState('megaphone', 'No announcements match your filters.');
      } catch (err) {
        showAlert(err.message);
      }
    }, 250);

    const form = $('announcement-form');
    form.elements.category.insertAdjacentHTML('beforeend', optionList(ANNOUNCEMENT_CATEGORIES, '', (v) => v));
    form.elements.priority.insertAdjacentHTML('beforeend', optionList(ANNOUNCEMENT_PRIORITIES, '', (v) => titleCase(v)));

    const openForm = (a) => {
      setFormErrors(form, {});
      form.reset();
      $('announcement-modal-title').textContent = a ? 'Edit announcement' : 'New announcement';
      form.elements.announcement_id.value = a ? a.id : '';
      form.elements.title.value = a ? a.title : '';
      form.elements.category.value = a ? a.category : 'General';
      form.elements.priority.value = a ? a.priority : 'normal';
      form.elements.body.value = a ? a.body : '';
      form.elements.is_published.checked = a ? a.is_published : true;
      openModal('announcement-modal');
    };

    $('new-announcement-btn').addEventListener('click', () => openForm(null));

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setFormErrors(form, {});
      const button = form.querySelector('button[type="submit"]');
      setBusy(button, true, 'Save announcement');
      const id = form.elements.announcement_id.value;
      const payload = {
        title: form.elements.title.value,
        category: form.elements.category.value,
        priority: form.elements.priority.value,
        body: form.elements.body.value,
        is_published: form.elements.is_published.checked,
      };
      try {
        if (id) await api.put(`/api/announcements/${id}`, payload);
        else await api.post('/api/announcements', payload);
        closeModal('announcement-modal');
        toast(id ? 'Announcement updated.' : 'Announcement published.');
        load();
      } catch (err) {
        setFormErrors(form, err.details);
        if (!Object.keys(err.details || {}).length) showAlert(err.message);
      } finally {
        setBusy(button, false, 'Save announcement');
      }
    });

    list.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      const item = cache.get(button.dataset.id);
      if (!item) return;
      if (button.dataset.action === 'edit') openForm(item);
      if (button.dataset.action === 'delete' && window.confirm(`Delete "${item.title}"? This cannot be undone.`)) {
        try {
          await api.del(`/api/announcements/${item.id}`);
          toast('Announcement deleted.');
          load();
        } catch (err) {
          showAlert(err.message);
        }
      }
    });

    search.addEventListener('input', load);
    category.addEventListener('change', load);
    priority.addEventListener('change', load);
    await load();
  }

  async function initSupport() {
    const body = $('ticket-body');
    const form = $('ticket-form');
    form.elements.category.insertAdjacentHTML('beforeend', optionList(TICKET_CATEGORIES, '', (v) => v));
    form.elements.priority.insertAdjacentHTML('beforeend', optionList(TICKET_PRIORITIES, 'normal', (v) => titleCase(v)));

    const pager = createPager(body.closest('.table-responsive'), 8, (rows) => {
      body.innerHTML = rows.length ? rows.map((t) => `<tr>
          <td class="fw-semibold text-nowrap">${esc(t.reference)}</td>
          <td>${esc(t.subject)}<div class="small text-muted">${esc(t.category)}</div></td>
          <td>${statusBadge(t.status)}</td>
          <td>${priorityBadge(t.priority)}</td>
          <td class="small text-nowrap">${fmtDate(t.updated_at)}</td>
          <td class="text-end"><button class="btn btn-sm btn-outline-primary" data-ticket-id="${t.id}">View</button></td>
        </tr>`).join('')
        : `<tr><td colspan="6">${emptyState('ticket-perforated', 'You have not submitted any support requests.')}</td></tr>`;
    });

    async function loadTickets() {
      pager.showLoading(6);
      try {
        const { items } = await api.get('/api/tickets');
        $('ticket-open-count').textContent = items.filter((t) => ['open', 'in_progress'].includes(t.status)).length;
        $('ticket-resolved-count').textContent = items.filter((t) => ['resolved', 'closed'].includes(t.status)).length;
        pager.set(items);
      } catch (err) {
        showAlert(err.message);
      }
    }

    $('new-ticket-btn').addEventListener('click', () => {
      form.reset();
      setFormErrors(form, {});
      openModal('ticket-modal');
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setFormErrors(form, {});
      const button = form.querySelector('button[type="submit"]');
      setBusy(button, true, 'Submit request');
      try {
        const ticket = await api.post('/api/tickets', {
          category: form.elements.category.value,
          subject: form.elements.subject.value,
          description: form.elements.description.value,
          priority: form.elements.priority.value,
        });
        closeModal('ticket-modal');
        toast(`Request submitted. Your reference is ${ticket.reference}.`);
        loadTickets();
      } catch (err) {
        setFormErrors(form, err.details);
        if (!Object.keys(err.details || {}).length) showAlert(err.message);
      } finally {
        setBusy(button, false, 'Submit request');
      }
    });

    body.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-ticket-id]');
      if (!button) return;
      try {
        const ticket = await api.get(`/api/tickets/${button.dataset.ticketId}`);
        $('ticket-detail-title').textContent = ticket.reference;
        $('ticket-detail-body').innerHTML = ticketDetailHtml(ticket);
        openModal('ticket-detail-modal');
      } catch (err) {
        showAlert(err.message);
      }
    });

    await loadTickets();
  }

  let statusChart = null;
  let categoryChart = null;

  function configureChartDefaults() {
    if (!window.Chart || configureChartDefaults.done) return;
    Chart.defaults.font.family = "'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif";
    Chart.defaults.font.size = 12;
    Chart.defaults.color = '#64748B';
    Chart.defaults.borderColor = '#E2E8F0';
    Chart.defaults.plugins.tooltip.backgroundColor = '#0D47A1';
    Chart.defaults.plugins.tooltip.titleColor = '#FFFFFF';
    Chart.defaults.plugins.tooltip.bodyColor = '#EAF3FF';
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 8;
    Chart.defaults.plugins.tooltip.boxPadding = 4;
    configureChartDefaults.done = true;
  }

  function renderCharts(data) {
    if (!window.Chart) return;
    configureChartDefaults();
    const statusKeys = Object.keys(data.ticket_status_breakdown);
    const categoryKeys = Object.keys(data.ticket_category_breakdown);
    if (statusChart) statusChart.destroy();
    if (categoryChart) categoryChart.destroy();

    statusChart = new Chart($('status-chart'), {
      type: 'doughnut',
      data: {
        labels: statusKeys.map((s) => STATUS_LABELS[s]),
        datasets: [{
          data: statusKeys.map((k) => data.ticket_status_breakdown[k]),
          backgroundColor: ['#F57C00', '#1565C0', '#0D47A1', '#90CAF9'],
          borderColor: '#FFFFFF', borderWidth: 3, hoverOffset: 6,
        }],
      },
      options: { maintainAspectRatio: false, cutout: '64%', plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } } } },
    });
    categoryChart = new Chart($('category-chart'), {
      type: 'bar',
      data: {
        labels: categoryKeys,
        datasets: [{ label: 'Tickets', data: categoryKeys.map((k) => data.ticket_category_breakdown[k]), backgroundColor: '#1565C0', hoverBackgroundColor: '#0D47A1', borderRadius: 6, maxBarThickness: 36 }],
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 30, minRotation: 0 } },
          y: { beginAtZero: true, grid: { color: '#EEF2F7' }, ticks: { precision: 0 } },
        },
      },
    });
  }

  async function initAdmin(user) {
    const data = await api.get('/api/dashboard');
    const s = data.stats;
    $('stat-students').textContent = s.students;
    $('stat-courses').textContent = s.courses;
    $('stat-announcements').textContent = s.announcements;
    $('stat-tickets').textContent = s.tickets;
    $('stat-open').textContent = s.open_tickets;
    $('stat-resolved').textContent = s.resolved_tickets;
    renderCharts(data);

    $('recent-tickets').innerHTML = data.recent_tickets.map((t) => `<tr>
        <td class="fw-semibold text-nowrap">${esc(t.reference)}</td>
        <td>${esc(t.subject)}</td>
        <td>${esc(t.requester ? t.requester.full_name : '')}</td>
        <td>${statusBadge(t.status)}</td></tr>`).join('')
      || `<tr><td colspan="4">${emptyState('inbox', 'No support requests yet.')}</td></tr>`;

    const statusFilter = $('admin-ticket-status');
    const ticketBody = $('admin-ticket-body');
    const ticketCache = new Map();

    const ticketPager = createPager(ticketBody.closest('.table-responsive'), 8, (rows) => {
      ticketCache.clear();
      rows.forEach((t) => ticketCache.set(String(t.id), t));
      ticketBody.innerHTML = rows.length ? rows.map((t) => `<tr>
          <td class="fw-semibold text-nowrap">${esc(t.reference)}</td>
          <td>${esc(t.subject)}<div class="small text-muted">${esc(t.category)}</div></td>
          <td>${esc(t.requester ? t.requester.full_name : '')}</td>
          <td>${priorityBadge(t.priority)}</td>
          <td>${statusBadge(t.status)}</td>
          <td class="small text-nowrap">${fmtDate(t.updated_at)}</td>
          <td class="text-end"><button class="btn btn-sm btn-outline-primary" data-manage-id="${t.id}">Manage</button></td>
        </tr>`).join('')
        : `<tr><td colspan="7">${emptyState('inbox', 'No tickets match this filter.')}</td></tr>`;
    });

    async function loadAdminTickets() {
      ticketPager.showLoading(7);
      const params = statusFilter.value ? `?status=${encodeURIComponent(statusFilter.value)}` : '';
      try {
        const { items } = await api.get(`/api/tickets${params}`);
        ticketPager.set(items);
      } catch (err) {
        showAlert(err.message);
      }
    }

    statusFilter.addEventListener('change', loadAdminTickets);
    ticketBody.addEventListener('click', (event) => {
      const button = event.target.closest('[data-manage-id]');
      if (!button) return;
      const t = ticketCache.get(button.dataset.manageId);
      if (!t) return;
      const form = $('admin-ticket-form');
      form.reset();
      setFormErrors(form, {});
      form.elements.ticket_id.value = t.id;
      form.elements.status.innerHTML = optionList(TICKET_STATUSES, t.status, (v) => STATUS_LABELS[v]);
      form.elements.priority.innerHTML = optionList(TICKET_PRIORITIES, t.priority, (v) => titleCase(v));
      $('admin-ticket-title').textContent = `${t.reference} · ${t.subject}`;
      $('admin-ticket-detail').innerHTML = skeletonBlock();
      api.get(`/api/tickets/${t.id}`).then((full) => {
        $('admin-ticket-detail').innerHTML = ticketDetailHtml(full);
      });
      openModal('admin-ticket-modal');
    });

    $('admin-ticket-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      setFormErrors(form, {});
      const button = form.querySelector('button[type="submit"]');
      setBusy(button, true, 'Save update');
      const payload = { status: form.elements.status.value, priority: form.elements.priority.value };
      const message = form.elements.response.value.trim();
      if (message) payload.response = message;
      try {
        await api.put(`/api/tickets/${form.elements.ticket_id.value}`, payload);
        closeModal('admin-ticket-modal');
        toast('Ticket updated.');
        loadAdminTickets();
        const fresh = await api.get('/api/dashboard');
        $('stat-open').textContent = fresh.stats.open_tickets;
        $('stat-resolved').textContent = fresh.stats.resolved_tickets;
        renderCharts(fresh);
      } catch (err) {
        setFormErrors(form, err.details);
        if (!Object.keys(err.details || {}).length) showAlert(err.message);
      } finally {
        setBusy(button, false, 'Save update');
      }
    });

    const usersBody = $('user-body');
    const userPager = createPager(usersBody.closest('.table-responsive'), 10, (rows) => {
      usersBody.innerHTML = rows.map((u) => {
        const self = u.id === user.id;
        const detail = u.profile ? (u.profile.student_number || u.profile.staff_number || '') : '—';
        return `<tr>
          <td><div class="d-flex align-items-center gap-2"><span class="avatar">${esc(initials(u.full_name))}</span>
            <div><div class="fw-semibold">${esc(u.full_name)}</div><div class="small text-muted">${esc(u.email)}</div></div></div></td>
          <td><span class="badge badge-neutral">${esc(titleCase(u.role))}</span></td>
          <td class="small">${esc(detail)}</td>
          <td class="text-end"><div class="form-check form-switch d-inline-flex align-items-center gap-2 mb-0">
            <input class="form-check-input mt-0" type="checkbox" role="switch" data-user-id="${u.id}" aria-label="Account active for ${esc(u.full_name)}"
              ${u.is_active ? 'checked' : ''} ${self ? 'disabled title="You cannot disable your own account"' : ''}>
            <label class="form-check-label small">${u.is_active ? 'Active' : 'Disabled'}</label></div></td></tr>`;
      }).join('');
    });

    async function loadUsers() {
      usersBody.innerHTML = skeletonRows(4, 3);
      const { items } = await api.get('/api/admin/users');
      userPager.set(items);
    }

    usersBody.addEventListener('change', async (event) => {
      const input = event.target.closest('[data-user-id]');
      if (!input) return;
      try {
        await api.patch(`/api/admin/users/${input.dataset.userId}`, { is_active: input.checked });
        toast(input.checked ? 'Account enabled.' : 'Account disabled.');
        loadUsers();
      } catch (err) {
        input.checked = !input.checked;
        showAlert(err.message);
      }
    });

    await Promise.all([loadAdminTickets(), loadUsers()]);
  }

  async function initServices() { /* Static institutional information. */ }

  async function initCloud() {
    const probe = async (url, isHealthy) => {
      const started = performance.now();
      try {
        const res = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
        const latency = Math.round(performance.now() - started);
        const raw = await res.text();
        let body = raw;
        try { body = JSON.parse(raw); } catch (_) { /* plain text endpoint */ }
        if (res.ok && isHealthy(body)) return { state: 'operational', latency, code: res.status };
        const unreachable = res.status === 502 || res.status === 504;
        return { state: unreachable ? 'unreachable' : 'degraded', latency, code: res.status };
      } catch (_) {
        return { state: 'unreachable', latency: null, code: null };
      }
    };

    const labels = { operational: 'Operational', degraded: 'Degraded', unreachable: 'Unreachable', checking: 'Checking…' };
    const render = (key, result) => {
      $(`${key}-state`).innerHTML = `<span class="status-dot status-${result.state}"></span>${labels[result.state]}`;
      $(`${key}-latency`).textContent = result.latency != null
        ? `${result.latency} ms response · HTTP ${result.code}` : 'No response received';
    };

    async function runChecks() {
      ['web', 'app', 'db'].forEach((key) => render(key, { state: 'checking', latency: null, code: '' }));
      const [web, app, db] = await Promise.all([
        probe('/healthz', (text) => String(text).trim() === 'ok'),
        probe('/api/health', (json) => json && json.status === 'ok'),
        probe('/api/health/database', (json) => json && json.status === 'ok'),
      ]);
      render('web', web);
      render('app', app);
      render('db', db);
      $('last-checked').textContent = new Date().toLocaleTimeString('en-GB');
    }

    $('refresh-checks').addEventListener('click', runChecks);
    await runChecks();
    setInterval(runChecks, 30000);
  }

  const CONTROLLERS = {
    index: initIndex,
    login: initLogin,
    dashboard: initDashboard,
    courses: initCourses,
    resources: initResources,
    announcements: initAnnouncements,
    services: initServices,
    support: initSupport,
    admin: initAdmin,
    'cloud-status': initCloud,
  };

  /* ---------- Bootstrapping and route guards ----------
   * data-guard: public (anyone), authenticated (any role),
   * learner (student or staff; administrators are redirected), admin (administrators only). */
  document.addEventListener('DOMContentLoaded', async () => {
    const page = document.body.dataset.page;
    const guard = document.body.dataset.guard || 'public';
    const user = await fetchCurrentUser();

    if (guard !== 'public') {
      if (!user) {
        location.replace('login.html');
        return;
      }
      if (guard === 'admin' && user.role !== 'admin') {
        location.replace('dashboard.html');
        return;
      }
      if (guard === 'learner' && user.role === 'admin') {
        location.replace('admin.html');
        return;
      }
      renderShell(user, page);
    }

    const controller = CONTROLLERS[page];
    if (!controller) return;
    try {
      await controller(user);
    } catch (err) {
      showAlert(err.message || 'The page could not be loaded.');
    }
  });
})();

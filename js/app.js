/* 应用入口与路由 */
const App = (() => {
  const NAV = [
    { group: '服务台' },
    { path: 'dashboard', label: '工作台', ico: '◉' },
    { path: 'tickets', label: '工单', ico: '▤', badge: () => Store.filterTickets({ view: 'unassigned' }).length },
    { path: 'customers', label: '员工', ico: '☺' },
    { path: 'approvals', label: '审批中心', ico: '✓', need: 'approvals', badge: () => window.Mobile ? Mobile.counts().ap : 0 },
    { path: 'kb', label: '知识库', ico: '❏', need: 'kb' },
    { path: 'reports', label: '数据报表', ico: '▥', need: 'reports' },
    { group: 'ITSM 流程', need: 'changes' },
    { path: 'changes', label: '变更管理', ico: '⇄', need: 'changes', badge: () => window.ITSM ? ITSM.myApprovals().length : 0 },
    { path: 'problems', label: '问题管理', ico: '⚑', need: 'problems' },
    { path: 'assets', label: '资产 CMDB', ico: '▣', need: 'assets' },
    { path: 'oncall', label: '值班排班', ico: '☎', need: 'oncall' },
    { group: '管理', need: 'settings' },
    { path: 'team', label: '团队管理', ico: '♟' },
    { path: 'settings/sla', label: 'SLA 策略', ico: '⏱', need: 'settings', roles: ['admin', 'supervisor'] },
    { path: 'settings/triggers', label: '触发器', ico: '⚡', need: 'settings', roles: ['admin', 'supervisor'] },
    { path: 'settings/macros', label: '快捷回复', ico: '✎', need: 'settings' },
    { path: 'settings/templates', label: '工单模板', ico: '❐', need: 'setTemplates', roles: ['admin', 'supervisor'] },
    { path: 'settings/fields', label: '工单字段', ico: '☰', need: 'settings', roles: ['admin'] },
    { path: 'settings/catalog', label: '服务目录', ico: '▦', need: 'setCatalog', roles: ['admin', 'supervisor'], badge: () => window.Catalog ? Catalog.myPending().length : 0 },
    { path: 'settings/audit', label: '审计日志', ico: '⌕', need: 'setAudit', roles: ['admin'] },
    { path: 'settings/general', label: '系统设置', ico: '⚙', need: 'settings', roles: ['admin'] }
  ];
  const has = need => !need || typeof V[need] === 'function';

  function parse() {
    const raw = location.hash.replace(/^#\/?/, '') || 'dashboard';
    const [path, qs] = raw.split('?');
    return { path, parts: path.split('/'), q: Object.fromEntries(new URLSearchParams(qs || '')) };
  }

  function layout(me) {
    const app = document.getElementById('app');
    if (app.querySelector('.layout')) return;
    const unread = Store.db.notifications.filter(n => n.agentId === me.id && !n.read).length;
    app.innerHTML = `<div class="layout">
      <div class="nav-mask" id="nav-mask"></div><aside class="sidebar"><div class="brand"><div class="logo">Y</div><div>永联工单<small>Yonlink-Ticket</small></div></div><nav class="nav" id="nav"></nav>
        <div class="small" style="padding:12px 20px;color:#7d8bad">v1.0 · 演示版</div></aside>
      <div class="main">
        <header class="topbar"><button class="nav-toggle" id="nav-toggle" aria-label="菜单">☰</button>
          <form class="search" id="global-search"><input name="q" placeholder="搜索工单编号、标题、员工…" id="global-q"></form>
          <div class="spacer"></div>
          ${typeof V.portal === 'function' ? '<a class="btn sm" href="#/portal" target="_blank">员工门户 ↗</a>' : ''}
          <div class="user-chip" id="notif-btn" title="通知">🔔<span class="badge" id="notif-badge" style="background:var(--red);color:#fff;border-radius:9px;font-size:11px;padding:0 6px;${unread ? '' : 'display:none'}">${unread}</span></div>
          <div class="user-chip" id="user-chip">${U.avatar(me.name)}<div><div style="font-size:13px">${U.esc(me.name)}</div><div class="small muted"><span class="status-dot" style="background:${Store.AGENT_STATUS[me.status][1]}"></span> ${Store.AGENT_STATUS[me.status][0]} · ${U.esc(me.title || Store.ROLE[me.role])}</div></div></div>
        </header>
        <main class="content" id="content"></main>
      </div></div>`;
    const lay = app.querySelector('.layout');
    document.getElementById('nav-toggle').onclick = e => { e.stopPropagation(); lay.classList.toggle('nav-open'); };
    document.getElementById('nav-mask').onclick = () => lay.classList.remove('nav-open');
    document.getElementById('nav').addEventListener('click', e => { if (e.target.closest('a')) lay.classList.remove('nav-open'); });
    document.getElementById('global-search').onsubmit = e => {
      e.preventDefault(); const v = e.target.q.value.trim();
      if (/^#?\d{5,}$/.test(v) && Store.ticket(v.replace('#', ''))) location.hash = '#/tickets/' + v.replace('#', '');
      else location.hash = '#/tickets?view=all&q=' + encodeURIComponent(v);
    };
    document.getElementById('user-chip').onclick = e => {
      e.stopPropagation(); closeDrop();
      const d = document.createElement('div'); d.className = 'dropdown'; d.id = 'dropdown';
      d.innerHTML = Object.entries(Store.AGENT_STATUS).map(([k, v]) => `<a data-st="${k}"><span class="status-dot" style="background:${v[1]}"></span> 设为${v[0]}</a>`).join('') + `<a id="btn-theme" style="border-top:1px solid var(--border)">${document.documentElement.dataset.theme === 'dark' ? '☀ 浅色模式' : '☾ 深色模式'}</a>` + `<a id="btn-lang" data-noi18n>🌐 ${I18n.label()}</a>` + '<a id="btn-chpwd">修改密码</a><a id="btn-logout">退出登录</a>';
      e.currentTarget.appendChild(d);
      d.querySelectorAll('[data-st]').forEach(a => a.onclick = ev => { ev.stopPropagation(); me.status = a.dataset.st; Store.save(); closeDrop(); rebuild(); });
      d.querySelector('#btn-theme').onclick = ev => { ev.stopPropagation(); const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('yl-theme', t); } catch (er) {} closeDrop(); };
      d.querySelector('#btn-lang').onclick = ev => { ev.stopPropagation(); I18n.toggle(); };
      d.querySelector('#btn-chpwd').onclick = ev => { ev.stopPropagation(); closeDrop(); V.changePwdModal(false); };
      d.querySelector('#btn-logout').onclick = () => { Store.logout(); location.hash = '#/login'; rebuild(); };
    };
    document.getElementById('notif-btn').onclick = e => {
      e.stopPropagation(); closeDrop();
      const list = Store.db.notifications.filter(n => n.agentId === me.id).slice(0, 30);
      const d = document.createElement('div'); d.className = 'dropdown notif-list'; d.id = 'dropdown';
      d.innerHTML = `<div class="flex between" style="padding:8px 14px"><b>通知</b><a id="notif-readall" class="small">全部已读</a></div>` + (list.length ? list.map(n => `<div class="item ${n.read ? '' : 'unread'}" data-t="${n.ticketId || ''}" data-n="${n.id}" style="cursor:pointer">${U.esc(n.text)}<div class="muted small">${U.ago(n.at)}</div></div>`).join('') : '<div class="empty">暂无通知</div>');
      e.currentTarget.appendChild(d);
      d.querySelector('#notif-readall').onclick = ev => { ev.stopPropagation(); list.forEach(n => n.read = true); Store.save(); closeDrop(); refreshNav(); };
      d.querySelectorAll('[data-n]').forEach(it => it.onclick = ev => { ev.stopPropagation(); const n = list.find(x => x.id === it.dataset.n); n.read = true; Store.save(); closeDrop(); refreshNav(); if (n.ticketId) location.hash = '#/tickets/' + n.ticketId; });
    };
  }
  function closeDrop() { const d = document.getElementById('dropdown'); if (d) d.remove(); }
  document.addEventListener('click', closeDrop);

  function refreshNav() {
    const me = Store.me(); if (!me) return;
    const nav = document.getElementById('nav'); if (!nav) return;
    const cur = parse().path;
    nav.innerHTML = NAV.filter(n => has(n.need) && (!n.roles || n.roles.includes(me.role))).map(n => {
      if (n.group) return `<div class="group">${n.group}</div>`;
      const active = cur === n.path || cur.startsWith(n.path + '/') || (n.path === 'tickets' && cur.startsWith('tickets'));
      const b = n.badge ? n.badge() : 0;
      return `<a href="#/${n.path}" class="${active ? 'active' : ''}" data-nav="${n.path}"><span class="ico">${n.ico}</span>${n.label}${b ? `<span class="badge">${b}</span>` : ''}</a>`;
    }).join('');
    const unread = Store.db.notifications.filter(n => n.agentId === me.id && !n.read).length;
    const nb = document.getElementById('notif-badge'); if (nb) { nb.textContent = unread; nb.style.display = unread ? '' : 'none'; }
  }
  function rebuild() { document.getElementById('app').innerHTML = ''; render(); }

  function render() {
    document.getElementById('modal-root').innerHTML = '';
    const { path, parts, q } = parse();
    if (parts[0] === 'portal' && typeof V.portal === 'function') { V.portal(parts.slice(1), q); return; }
    const me = Store.me();
    if (!me || path === 'login') {
      if (me && path === 'login') { location.hash = '#/dashboard'; return; }
      V.login(); return;
    }
    layout(me);
    App.refreshNav();
    if (Store.pwdExpired(me) && !document.querySelector('#pwd-form')) setTimeout(() => V.changePwdModal(true), 0);
    const el = document.getElementById('content');
    el.scrollTop = 0;
    const [p0, p1] = parts;
    try {
      if (p0 === 'dashboard') V.dashboard(el, q);
      else if (p0 === 'tickets' && p1) V.ticket(el, q, p1);
      else if (p0 === 'tickets') V.tickets(el, q);
      else if (p0 === 'customers' && p1) V.customer(el, q, p1);
      else if (p0 === 'customers') V.customers(el, q);
      else if (p0 === 'team') V.team(el, q);
      else if (typeof V[p0] === 'function') V[p0](el, q, p1, parts.slice(2));
      else el.innerHTML = '<div class="empty">页面不存在 <a href="#/dashboard">返回工作台</a></div>';
    } catch (err) {
      console.error(err);
      el.innerHTML = `<div class="empty">页面渲染出错：${U.esc(err.message)}</div>`;
    }
  }

  function start() {
    Store.load();
    if (window.SLA) SLA.tick();
    window.addEventListener('hashchange', render);
    render();
  }
  return { start, render, refreshNav, rebuild };
})();
App.start();

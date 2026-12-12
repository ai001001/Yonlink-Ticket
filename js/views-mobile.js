/* 移动客户端（PWA）：底部导航、卡片列表、审批中心、通知、我的、安装、离线、系统通知 */
const Mobile = (() => {
  let deferred = null;
  const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  const canNotify = () => 'Notification' in window;

  // 注册 Service Worker（离线缓存）
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; const b = document.getElementById('me-install'); if (b) b.disabled = false; });
  window.addEventListener('appinstalled', () => { deferred = null; U.toast('已安装到桌面', 'ok'); });

  function counts() {
    const me = Store.me(); if (!me) return { ap: 0, nt: 0 };
    const ap = (window.ITSM ? ITSM.myApprovals().length : 0) + (window.Catalog ? Catalog.myPending().length : 0);
    const nt = Store.db.notifications.filter(n => n.agentId === me.id && !n.read).length;
    return { ap, nt };
  }

  // 底部导航（仅在窄屏显示）
  function tabbar() {
    const main = document.querySelector('.layout .main'); if (!main) return;
    let bar = document.getElementById('tabbar');
    if (!bar) { bar = document.createElement('nav'); bar.id = 'tabbar'; bar.className = 'tabbar'; main.appendChild(bar); }
    const c = counts(), path = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'dashboard');
    const tabs = [['dashboard', '◉', '工作台'], ['tickets?view=mine', '▤', '工单'], ['approvals', '✓', '审批', c.ap], ['notifications', '🔔', '通知', c.nt], ['me', '☺', '我的']];
    bar.innerHTML = tabs.map(([p, ico, l, b]) => { const base = p.split('?')[0]; const on = path === base || path.startsWith(base + '/');
      return `<a href="#/${p}" class="${on ? 'on' : ''}" data-tab="${base}"><span class="ti">${ico}</span><span>${l}</span>${b ? `<i class="tb-badge">${b > 99 ? '99+' : b}</i>` : ''}</a>`; }).join('');
  }

  // 卡片式工单列表（窄屏替代表格）
  function ticketCards(rows) {
    return `<div class="m-list" id="m-ticket-list">${rows.map(t => { const c = Store.customer(t.customerId) || {};
      return `<a class="m-card" href="#/tickets/${t.id}" data-id="${t.id}"><div class="flex between"><span class="muted small">#${t.id} · ${U.esc(t.channel)}</span>${H.status(t.status)}</div>
        <div class="m-title">${U.esc(t.subject)}</div>
        <div class="flex wrap small"><span>${H.prio(t.priority)}</span><span class="muted">${U.esc(c.name || '')} · ${U.esc(c.dept || '')}</span>${H.sla(t)}</div>
        <div class="flex between small muted mt8"><span>${t.assigneeId ? '受理：' + H.agentName(t.assigneeId) : '<span style="color:var(--red)">未分配</span>'}</span><span>${U.ago(t.updatedAt)}</span></div></a>`; }).join('')}</div>
      <button class="fab" id="fab-new" aria-label="新建工单">＋</button>`;
  }

  // 系统通知（需授权；应用在后台时弹出）
  function systemNotify(text, ticketId) {
    if (!canNotify() || Notification.permission !== 'granted') return false;
    const url = './#/' + (ticketId ? 'tickets/' + ticketId : 'notifications');
    const opts = { body: text, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'yl-' + (ticketId || Date.now()), data: { url } };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification('永联工单', opts)).catch(() => {});
    else try { new Notification('永联工单', opts); } catch (e) { return false; }
    if (navigator.vibrate) navigator.vibrate(120);
    return true;
  }
  const origNotify = Store.notify;
  Store.notify = (agentId, text, ticketId) => {
    origNotify(agentId, text, ticketId);
    const me = Store.me();
    if (me && agentId === me.id && document.hidden) systemNotify(text, ticketId);
  };

  /* ---------- 审批中心 ---------- */
  V.approvals = el => {
    const chg = window.ITSM ? ITSM.myApprovals() : [], svc = window.Catalog ? Catalog.myPending() : [];
    el.innerHTML = `<div class="page-head"><h2>审批中心</h2><span class="muted">待我审批 ${chg.length + svc.length} 项</span></div>
      ${!chg.length && !svc.length ? '<div class="card"><div class="empty">没有待审批事项 🎉</div></div>' : ''}
      ${chg.length ? `<h3 class="mb8" style="font-size:15px">变更审批（${chg.length}）</h3><div class="ap-list mb16">${chg.map(c => `<div class="card m-card ap-card" data-chg="${c.id}"><a href="#/changes/${c.id}" class="flex between"><b>${c.id}</b><span class="st st-pending">待审批</span></a>
        <div class="m-title">${U.esc(c.title)}</div><div class="small muted">${c.type}变更 · 风险${c.risk} · ${H.groupName(c.groupId)} · 申请人 ${U.esc((Store.agent(c.requesterId) || {}).name)}</div>
        <div class="small muted">计划：${U.fmt(c.plannedStart)}</div><div class="flex mt8"><button class="btn sm danger" data-act="reject">驳回</button><button class="btn sm primary" data-act="approve">批准</button></div></div>`).join('')}</div>` : ''}
      ${svc.length ? `<h3 class="mb8" style="font-size:15px">服务申请审批（${svc.length}）</h3><div class="ap-list">${svc.map(t => `<div class="card m-card ap-card" data-svc="${t.id}"><a href="#/tickets/${t.id}" class="flex between"><b>#${t.id}</b><span class="st st-pending">待审批</span></a>
        <div class="m-title">${U.esc(t.subject)}</div><div class="small muted">${(t.form || []).slice(0, 3).map(f => U.esc(f.label + '：' + (f.value || '-'))).join(' · ')}</div>
        <div class="flex mt8"><button class="btn sm danger" data-act="reject">驳回</button><button class="btn sm primary" data-act="approve">批准</button></div></div>`).join('')}</div>` : ''}`;
    el.querySelectorAll('.ap-card [data-act]').forEach(b => b.onclick = () => {
      const card = b.closest('.ap-card'), ok = b.dataset.act === 'approve';
      U.modal({ title: ok ? '批准' : '驳回', body: `<div class="form-row"><label>${ok ? '审批意见（选填）' : '驳回原因（必填）'}</label><textarea id="ap-m-text" rows="3"></textarea></div>`,
        onMount(m, close) { m.querySelector('[data-ok]').onclick = () => {
          const txt = m.querySelector('#ap-m-text').value.trim(); let err;
          if (card.dataset.chg) err = ITSM.chgAction(Store.db.changes.find(c => c.id === card.dataset.chg), ok ? 'approve' : 'reject', txt);
          else err = Catalog.decide(Store.ticket(card.dataset.svc), ok, txt);
          if (err) return U.toast(err, 'err');
          close(); U.toast(ok ? '已批准' : '已驳回', 'ok'); App.refreshNav(); V.approvals(el);
        }; } });
    });
  };

  /* ---------- 通知 ---------- */
  V.notifications = el => {
    const me = Store.me(), list = Store.db.notifications.filter(n => n.agentId === me.id).slice(0, 100);
    el.innerHTML = `<div class="page-head"><h2>通知</h2><span class="muted">${list.filter(n => !n.read).length} 条未读</span><div class="actions"><button class="btn sm" id="nt-readall">全部已读</button></div></div>
      <div class="card" id="nt-list">${list.map(n => `<a class="nt-item ${n.read ? '' : 'unread'}" data-n="${n.id}" href="${n.ticketId ? '#/tickets/' + n.ticketId : '#/notifications'}"><div>${U.esc(n.text)}</div><div class="small muted">${U.ago(n.at)}</div></a>`).join('') || '<div class="empty">暂无通知</div>'}</div>`;
    el.querySelectorAll('[data-n]').forEach(a => a.addEventListener('click', () => { const n = list.find(x => x.id === a.dataset.n); if (n) { n.read = true; Store.save(); } }));
    el.querySelector('#nt-readall').onclick = () => { list.forEach(n => n.read = true); Store.save(); App.refreshNav(); V.notifications(el); };
  };

  /* ---------- 我的 ---------- */
  V.me = el => {
    const me = Store.me(), dark = document.documentElement.dataset.theme === 'dark';
    const mine = Store.db.tickets.filter(t => t.assigneeId === me.id);
    const perm = canNotify() ? Notification.permission : 'unsupported';
    el.innerHTML = `<div class="card mb16"><div class="card-b flex" style="gap:14px">${U.avatar(me.name)}<div style="flex:1"><div style="font-size:17px;font-weight:600">${U.esc(me.name)}</div><div class="small muted">${U.esc(me.title || '')} · ${me.role === 'supervisor' ? '组长' : Store.ROLE[me.role]}</div><div class="small muted">${U.esc(me.email)}</div></div></div>
        <div class="card-b" style="border-top:1px solid var(--border)"><div class="grid g3" style="text-align:center"><div><div style="font-size:20px;font-weight:700" id="me-open">${mine.filter(t => ['new', 'open', 'pending'].includes(t.status)).length}</div><div class="small muted">处理中</div></div><div><div style="font-size:20px;font-weight:700">${mine.filter(t => t.solvedAt).length}</div><div class="small muted">已解决</div></div><div><div style="font-size:20px;font-weight:700">${(() => { const r = mine.filter(t => t.rating); return r.length ? Math.round(r.filter(t => t.rating.score >= 4).length / r.length * 100) + '%' : '-'; })()}</div><div class="small muted">好评率</div></div></div></div></div>
      <div class="card mb16"><div class="card-h"><h3>在线状态</h3></div><div class="card-b flex wrap" id="me-status">${Object.entries(Store.AGENT_STATUS).map(([k, v]) => `<button class="btn sm ${me.status === k ? 'primary' : ''}" data-st="${k}"><span class="status-dot" style="background:${v[1]}"></span> ${v[0]}</button>`).join('')}</div></div>
      <div class="card mb16 me-menu">
        <a href="#/tickets?view=mine">▤ 我的待处理工单</a>
        <a href="#/oncall">☎ 值班排班</a>
        <a id="me-theme">${dark ? '☀ 切换到浅色模式' : '☾ 切换到深色模式'}</a>
        <a id="me-pwd">🔒 修改密码</a>
        <a id="me-lang" data-noi18n onclick="I18n.toggle()">🌐 ${I18n.lang === 'en' ? '切换到中文' : 'Switch to English'}</a>
        <a id="me-notify">🔔 系统通知：<span id="me-notify-state">${{ granted: '已开启', denied: '已拒绝（请在系统设置中开启）', default: '点击开启', unsupported: '当前浏览器不支持' }[perm]}</span></a>
        <a href="#/portal" target="_blank">↗ 打开员工自助门户</a>
      </div>
      <div class="card mb16"><div class="card-h"><h3>安装手机客户端</h3></div><div class="card-b small">
        ${isStandalone() ? '<div id="me-installed">✅ 已作为 App 运行</div>' : `<p class="mb8">把永联工单安装到手机桌面，像 App 一样全屏打开，支持离线访问和系统通知。</p>
          <button class="btn primary" id="me-install" ${deferred ? '' : 'disabled'}>安装到桌面</button>
          <div class="muted mt8">${isIOS() ? 'iPhone / iPad：点击 Safari 底部的「分享」按钮 → 选择「添加到主屏幕」。' : 'Android / 电脑：如按钮不可用，请在浏览器菜单中选择「安装应用」或「添加到主屏幕」。'}</div>`}
        <div class="muted mt8">离线缓存：<span id="me-sw">${'serviceWorker' in navigator ? (navigator.serviceWorker.controller ? '已启用' : '首次加载后启用') : '不支持'}</span></div></div></div>
      <button class="btn danger" style="width:100%;justify-content:center" id="me-logout">退出登录</button>
      <p class="small muted mt16" style="text-align:center">永联工单 v1.5 · Yonlink-Ticket</p>`;
    el.querySelectorAll('#me-status [data-st]').forEach(b => b.onclick = () => { me.status = b.dataset.st; Store.save(); U.toast('状态已更新', 'ok'); App.rebuild(); });
    el.querySelector('#me-theme').onclick = () => { const t = dark ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('yl-theme', t); } catch (e) {} V.me(el); };
    el.querySelector('#me-pwd').onclick = () => V.changePwdModal(false);
    el.querySelector('#me-notify').onclick = () => {
      if (!canNotify()) return U.toast('当前浏览器不支持系统通知', 'err');
      Notification.requestPermission().then(p => { if (p === 'granted') { systemNotify('系统通知已开启，你将及时收到工单提醒'); U.toast('已开启系统通知', 'ok'); } else U.toast('未获得通知权限', 'err'); V.me(el); });
    };
    const ib = el.querySelector('#me-install');
    if (ib) ib.onclick = async () => { if (!deferred) return U.toast('请使用浏览器菜单中的「安装应用 / 添加到主屏幕」', 'err'); deferred.prompt(); const r = await deferred.userChoice; deferred = null; if (r.outcome === 'accepted') U.toast('正在安装…', 'ok'); V.me(el); };
    el.querySelector('#me-logout').onclick = () => U.confirm('确定退出登录？', () => { Store.logout(); location.hash = '#/login'; App.rebuild(); });
  };

  /* ---------- 员工门户底部导航 + 清单切换 ---------- */
  function portalChrome() {
    const isPortal = /^#\/portal/.test(location.hash);
    const link = document.getElementById('app-manifest');
    if (link) link.href = isPortal ? 'manifest-portal.webmanifest' : 'manifest.webmanifest';
    const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.content = isPortal ? '#1a9f5c' : '#14213d';
    if (!isPortal) return;
    const root = document.querySelector('#app > div'); if (!root || document.getElementById('portal-tabbar')) return;
    const p = location.hash.replace(/^#\/portal\/?/, '').split(/[/?]/)[0];
    const nav = document.createElement('nav'); nav.id = 'portal-tabbar'; nav.className = 'tabbar portal-tabbar';
    nav.innerHTML = [['', '⌂', '首页'], ['catalog', '▦', '服务目录'], ['new', '＋', '报障'], ['my', '▤', '我的工单'], ['kb', '?', '帮助']].map(([k, i, l]) => `<a href="#/portal${k ? '/' + k : ''}" class="${p === k || (k === 'my' && p === 't') ? 'on' : ''}"><span class="ti">${i}</span><span>${l}</span></a>`).join('');
    root.appendChild(nav);
    if (!p && !isStandalone()) {
      const box = document.querySelector('.portal:not(.portal-top)'); if (box && !document.getElementById('portal-install')) box.insertAdjacentHTML('beforeend', `<div class="card mt16" id="portal-install"><div class="card-b flex wrap between"><div><b>📱 安装「IT 服务台」手机客户端</b><div class="small muted">${isIOS() ? 'Safari 点击「分享」→「添加到主屏幕」' : '随时报障、查看进度，支持离线打开'}</div></div><button class="btn primary sm" id="portal-install-btn">安装</button></div></div>`);
      const b = document.getElementById('portal-install-btn'); if (b) b.onclick = async () => { if (!deferred) return U.toast(isIOS() ? '请点击 Safari 的「分享」→「添加到主屏幕」' : '请使用浏览器菜单中的「安装应用 / 添加到主屏幕」', 'err'); deferred.prompt(); await deferred.userChoice; deferred = null; };
    }
  }

  // 挂钩：每次渲染后刷新底部导航；门户渲染后加导航
  const rn = App.refreshNav;
  App.refreshNav = () => { rn(); tabbar(); };
  const pr = V.portal;
  V.portal = (parts, q) => { pr(parts, q); portalChrome(); };
  window.addEventListener('hashchange', () => setTimeout(portalChrome, 0));

  return { ticketCards, tabbar, systemNotify, counts, isStandalone, get deferred() { return deferred; } };
})();
window.Mobile = Mobile;
App.render();

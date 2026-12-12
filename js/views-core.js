/* 核心视图：登录、工作台、工单、员工、团队 */
const V = {};
const H = {
  status: s => `<span class="st st-${s}">${Store.STATUS[s]}</span>`,
  prio: p => `<span class="pr pr-${p}">${Store.PRIORITY[p]}</span>`,
  agentName: id => id ? U.esc((Store.agent(id) || {}).name || '-') : '<span class="muted">未分配</span>',
  groupName: id => id ? U.esc((Store.group(id) || {}).name || '-') : '<span class="muted">-</span>',
  tags: arr => (arr || []).map(t => `<span class="tag">${U.esc(t)}</span>`).join(''),
  statusOpts: sel => U.opts(Object.entries(Store.STATUS).map(([value, label]) => ({ value, label })), sel),
  prioOpts: sel => U.opts(Object.entries(Store.PRIORITY).map(([value, label]) => ({ value, label })), sel),
  agentOpts: (sel, empty = '未分配') => U.opts(Store.db.agents.filter(a => !a.disabled).map(a => ({ value: a.id, label: a.name })), sel, empty),
  groupOpts: (sel, empty = '无') => U.opts(Store.db.groups.map(g => ({ value: g.id, label: g.name })), sel, empty),
  custOpts: sel => U.opts(Store.db.customers.map(c => ({ value: c.id, label: `${c.name}（${c.dept}）` })), sel, '请选择员工'),
  sla: t => window.SLA ? SLA.chip(t) : ''
};

/* ---------- 登录 ---------- */
V.login = (el) => {
  const db = Store.db;
  document.getElementById('app').innerHTML = `
  <div class="login-page">
    <div class="login-hero">
      <h1>永联 IT 服务台</h1>
      <p>Yonlink-Ticket —— 公司内部 IT 服务工单系统，统一受理全体员工的 IT 报障、服务请求与权限申请，按技能组分派给对应工程师处理，规范流程，保障服务时效。</p>
      <ul>
        <li>9 大技能组：桌面支持、呼叫中心、账号、网络、安全、数据库、软件开发、大数据、虚拟化</li>
        <li>SLA 服务时效监控，超时自动预警</li>
        <li>触发器自动分派、负载均衡、快捷回复</li>
        <li>知识库、员工自助门户、满意度评价</li>
        <li>多维度数据报表与工程师绩效</li>
      </ul>
    </div>
    <div class="login-box">
      <h2>工程师登录</h2>
      <p class="muted mb16">请使用公司邮箱和密码登录</p>
      <form id="login-form" autocomplete="on">
        <div class="form-row"><label>邮箱</label><input name="email" id="login-email" placeholder="name@yonlink.com" autocomplete="username"></div>
        <div class="form-row"><label>密码</label><input name="password" id="login-pwd" type="password" placeholder="请输入密码" autocomplete="current-password" spellcheck="false" autocapitalize="off"></div>
        <div class="small muted mb8" id="login-hint" style="min-height:18px"></div>
        <button class="btn primary" style="width:100%;justify-content:center;padding:10px" id="login-btn">登 录</button>
      </form>
      <div class="form-row mt16"><label>${db.settings.demoQuickLogin !== false ? '测试账号（点击即可填充，无需输入或查看密码）' : '测试账号（选择后自动填入邮箱，密码请向管理员索取）'}</label>
        <select id="login-pick"><option value="">选择测试账号…</option>
        ${db.groups.map(g => `<optgroup label="${U.esc(g.name)}">${db.agents.filter(a => a.groups[0] === g.id && a.role !== 'admin').map(a => `<option value="${U.esc(a.email)}">${U.esc(a.name)} · ${U.esc(a.title || '')}${a.role === 'supervisor' ? '（组长）' : ''}</option>`).join('')}</optgroup>`).join('')}
        <optgroup label="系统管理">${db.agents.filter(a => a.role === 'admin').map(a => `<option value="${U.esc(a.email)}">${U.esc(a.name)} · ${U.esc(a.title || '')}</option>`).join('')}</optgroup>
        </select></div>
      <p class="mt16 small flex between"><a href="#/portal">→ 访问员工自助服务门户</a><a id="login-lang" data-noi18n>🌐 ${I18n.label()}</a></p>
    </div>
  </div>`;
  document.getElementById('login-lang').onclick = () => I18n.toggle();
  const pwd = document.getElementById('login-pwd'), hint = document.getElementById('login-hint');
  let quick = false;
  const quickOn = db.settings.demoQuickLogin !== false;
  // 防窥探：密码框禁止复制/剪切/拖拽
  ['copy', 'cut', 'dragstart'].forEach(ev => pwd.addEventListener(ev, e => e.preventDefault()));
  pwd.addEventListener('input', () => { if (quick) { quick = false; hint.textContent = ''; } });
  document.getElementById('login-email').addEventListener('input', () => { if (quick) { quick = false; pwd.value = ''; hint.textContent = ''; } });
  document.getElementById('login-pick').onchange = e => {
    if (!e.target.value) return;
    document.getElementById('login-email').value = e.target.value;
    if (quickOn) {
      // 只填入随机占位符，真实密码不出现在页面、内存或网络中；登录时使用预置散列摘要校验
      const r = new Uint32Array(4); crypto.getRandomValues(r);
      pwd.value = Array.from(r, x => x.toString(36)).join('').slice(0, 16).padEnd(16, '*');
      quick = true; hint.textContent = '🔒 已安全填充测试账号凭据（页面中不包含明文密码）';
      document.getElementById('login-btn').focus();
    } else { pwd.value = ''; pwd.focus(); }
  };
  document.getElementById('login-form').onsubmit = e => {
    e.preventDefault(); const d = U.formData(e.target);
    if (!d.email || !d.password) return U.toast('请输入邮箱和密码', 'err');
    const r = quick && quickOn ? Store.login(d.email, null, { digest: Seed.demoDigest }) : Store.login(d.email, d.password);
    pwd.value = ''; d.password = '';
    if (r.error) { quick = false; hint.textContent = ''; return U.toast(r.error + (r.error.includes('错误') ? '（如该账号已修改过密码，请手动输入）' : ''), 'err'); }
    U.toast('登录成功', 'ok'); location.hash = '#/dashboard';
  };
};

/* ---------- 修改密码 ---------- */
V.changePwdModal = (force) => {
  const me = Store.me();
  const m = U.modal({
    title: force ? '密码已过期或需重置，请先修改密码' : '修改密码', locked: !!force,
    body: `<form id="pwd-form" autocomplete="off"><div class="form-row"><label>当前密码</label><input type="password" id="pwd-old" autocomplete="current-password"></div>
      <div class="form-row"><label>新密码</label><input type="password" id="pwd-new" autocomplete="new-password"></div>
      <div class="form-row"><label>确认新密码</label><input type="password" id="pwd-new2" autocomplete="new-password"></div>
      <div class="small muted">密码要求：${U.PWD_RULE}</div><div id="pwd-strength" class="small mt8"></div></form>`,
    footer: `${force ? '<button class="btn" id="pwd-logout">退出登录</button>' : '<button class="btn" data-close>取消</button>'}<button class="btn primary" id="pwd-save">确认修改</button>`,
    onMount(w, close) {
      if (force) { w.querySelector('.x').remove(); w.querySelector('#pwd-logout').onclick = () => { Store.logout(); location.hash = '#/login'; App.rebuild(); }; }
      const nw = w.querySelector('#pwd-new');
      nw.oninput = () => { const e = U.checkPwd(nw.value, me.email); w.querySelector('#pwd-strength').innerHTML = nw.value ? (e ? `<span style="color:var(--red)">✗ ${U.esc(e)}</span>` : '<span style="color:var(--green)">✓ 符合复杂度要求</span>') : ''; };
      w.querySelector('#pwd-save').onclick = () => {
        if (U.hashPwd(me.email, w.querySelector('#pwd-old').value) !== me.pwdHash) return U.toast('当前密码不正确', 'err');
        if (nw.value !== w.querySelector('#pwd-new2').value) return U.toast('两次输入的新密码不一致', 'err');
        const err = Store.setPassword(me.id, nw.value);
        if (err) return U.toast(err, 'err');
        w.remove(); U.toast('密码已修改', 'ok');
      };
    }
  });
  return m;
};

/* ---------- 工作台 ---------- */
V.dashboard = (el) => {
  const me = Store.me(), db = Store.db;
  const active = db.tickets.filter(t => !t.mergedInto && ['new', 'open', 'pending'].includes(t.status));
  const mine = active.filter(t => t.assigneeId === me.id);
  const unassigned = active.filter(t => !t.assigneeId);
  const today0 = new Date(); today0.setHours(0, 0, 0, 0);
  const todayNew = db.tickets.filter(t => t.createdAt >= today0.getTime()).length;
  const todaySolved = db.tickets.filter(t => t.solvedAt && t.solvedAt >= today0.getTime()).length;
  const breach = window.SLA ? active.filter(t => SLA.state(t).breached).length : 0;
  const rated = db.tickets.filter(t => t.rating);
  const csat = rated.length ? Math.round(rated.filter(t => t.rating.score >= 4).length / rated.length * 100) : 0;
  // 近 7 天趋势
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d0 = new Date(today0.getTime() - i * 86400000), d1 = d0.getTime() + 86400000;
    days.push({ label: `${d0.getMonth() + 1}/${d0.getDate()}`, c: db.tickets.filter(t => t.createdAt >= d0.getTime() && t.createdAt < d1).length, s: db.tickets.filter(t => t.solvedAt && t.solvedAt >= d0.getTime() && t.solvedAt < d1).length });
  }
  const max = Math.max(1, ...days.map(d => Math.max(d.c, d.s)));
  const byStatus = Object.keys(Store.STATUS).map(k => [Store.STATUS[k], db.tickets.filter(t => !t.mergedInto && t.status === k).length]);
  const sMax = Math.max(...byStatus.map(x => x[1]));
  el.innerHTML = `
  <div class="page-head"><h2>你好，${U.esc(me.name)} 👋</h2><span class="muted">${U.fmt(Date.now(), false)}</span>
    <div class="actions"><button class="btn primary" id="dash-new">＋ 新建工单</button></div></div>
  <div class="grid g4 mb16">
    <a class="card kpi" href="#/tickets?view=mine" style="color:inherit;text-decoration:none"><div class="label">我的待处理</div><div class="value" id="kpi-mine">${mine.length}</div><div class="sub">分配给我且未解决</div></a>
    <a class="card kpi" href="#/tickets?view=unassigned" style="color:inherit;text-decoration:none"><div class="label">未分配工单</div><div class="value" style="color:var(--red)" id="kpi-unassigned">${unassigned.length}</div><div class="sub">需要尽快分派</div></a>
    <div class="card kpi"><div class="label">今日新建 / 今日解决</div><div class="value">${todayNew} <span class="muted" style="font-size:18px">/ ${todaySolved}</span></div><div class="sub">全部渠道</div></div>
    <a class="card kpi" href="#/tickets?view=breach" style="color:inherit;text-decoration:none"><div class="label">SLA 已超时 / 满意度</div><div class="value"><span style="color:var(--orange)">${breach}</span> <span class="muted" style="font-size:18px">/ ${csat}%</span></div><div class="sub">未解决中超时数 · 好评率</div></a>
  </div>
  ${window.ITSM ? ITSM.dashCards(me) : ''}
  <div class="grid g2 mb16">
    <div class="card"><div class="card-h"><h3>近 7 天工单趋势</h3><span class="muted small" style="margin-left:auto">■ 新建 <span style="color:var(--green)">■ 解决</span></span></div>
      <div class="card-b"><div class="bars">${days.map(d => `<div class="bar"><b>${d.c}</b><div style="display:flex;gap:3px;align-items:flex-end;height:120px;width:100%;justify-content:center"><i style="height:${d.c / max * 100}%"></i><i style="height:${d.s / max * 100}%;background:var(--green)"></i></div><span>${d.label}</span></div>`).join('')}</div></div></div>
    <div class="card"><div class="card-h"><h3>工单状态分布</h3></div><div class="card-b">
      ${byStatus.map(([l, n]) => `<div class="hbar"><div class="lbl">${l}</div><div class="track"><i style="width:${n / sMax * 100}%"></i></div><div class="num">${n}</div></div>`).join('')}
    </div></div>
  </div>
  <div class="card"><div class="card-h"><h3>我的待处理工单</h3><a href="#/tickets?view=mine" style="margin-left:auto">查看全部 →</a></div>
    ${mine.length ? `<table class="tbl"><thead><tr><th>编号</th><th>标题</th><th>员工</th><th>状态</th><th>优先级</th><th>SLA</th><th>更新时间</th></tr></thead><tbody>
    ${mine.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8).map(t => `<tr class="clickable" data-id="${t.id}"><td>#${t.id}</td><td class="subject">${U.esc(t.subject)}</td><td>${U.esc((Store.customer(t.customerId) || {}).name)}</td><td>${H.status(t.status)}</td><td>${H.prio(t.priority)}</td><td>${H.sla(t)}</td><td class="muted">${U.ago(t.updatedAt)}</td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">暂无待处理工单，干得漂亮！</div>'}
  </div>`;
  el.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => location.hash = '#/tickets/' + tr.dataset.id);
  el.querySelector('#dash-new').onclick = () => V.newTicketModal();
};

/* ---------- 工单列表 ---------- */
V.ticketState = { page: 1, size: 20, selected: new Set() };
V.tickets = (el, q) => {
  const st = V.ticketState;
  const f = Object.assign({ view: 'open' }, q);
  if (V._lastQ !== JSON.stringify(q)) { st.page = 1; st.selected.clear(); V._lastQ = JSON.stringify(q); }
  const list = Store.filterTickets(f);
  const pages = Math.max(1, Math.ceil(list.length / st.size));
  if (st.page > pages) st.page = pages;
  const rows = list.slice((st.page - 1) * st.size, st.page * st.size);
  const views = [['open', '所有未解决'], ['mine', '我的待处理'], ['unassigned', '未分配'], ['pending', '待员工回复'], ['breach', 'SLA 超时'], ['following', '我关注的'], ['solved', '已解决/关闭'], ['all', '全部工单']];
  const cnt = v => Store.filterTickets({ view: v }).length;
  const link = patch => '#/tickets?' + new URLSearchParams(Object.fromEntries(Object.entries(Object.assign({}, f, patch)).filter(([, v]) => v))).toString();
  const sortTh = (k, l) => `<th class="sortable" data-sort="${k}">${l}${f.sort === k || (!f.sort && k === 'updatedAt') ? (f.dir === 'asc' ? ' ↑' : ' ↓') : ''}</th>`;
  el.innerHTML = `
  <div class="page-head"><h2>工单</h2><span class="muted">共 ${list.length} 条</span>
    <div class="actions"><button class="btn" id="btn-export">导出 CSV</button><button class="btn primary" id="btn-new">＋ 新建工单</button></div></div>
  <div class="card">
    <div class="views">${views.map(([k, l]) => `<a href="#/tickets?view=${k}" class="${f.view === k ? 'active' : ''}" data-view="${k}">${l}<span class="cnt">${cnt(k)}</span></a>`).join('')}</div>
    <form class="toolbar" id="filter-form">
      <input name="q" placeholder="搜索编号/标题/员工/标签" value="${U.esc(f.q || '')}" style="width:220px">
      <select name="status">${U.opts(Object.entries(Store.STATUS).map(([value, label]) => ({ value, label })), f.status, '全部状态')}</select>
      <select name="priority">${U.opts(Object.entries(Store.PRIORITY).map(([value, label]) => ({ value, label })), f.priority, '全部优先级')}</select>
      <select name="assignee">${U.opts([{ value: '-', label: '未分配' }, ...Store.db.agents.map(a => ({ value: a.id, label: a.name }))], f.assignee, '全部受理人')}</select>
      <select name="group">${H.groupOpts(f.group, '全部技能组')}</select>
      <select name="type">${U.opts(Store.db.types, f.type, '全部类型')}</select>
      <select name="channel">${U.opts(Store.db.channels, f.channel, '全部渠道')}</select>
      <button class="btn primary sm">筛选</button><a class="btn sm" href="#/tickets?view=${f.view}">重置</a>
    </form>
    ${st.selected.size ? `<div class="bulkbar" id="bulkbar">已选 <b>${st.selected.size}</b> 项
      <select id="bulk-assignee">${H.agentOpts('', '批量分配给…')}</select>
      <select id="bulk-status">${U.opts(Object.entries(Store.STATUS).map(([value, label]) => ({ value, label })), '', '批量修改状态…')}</select>
      <select id="bulk-priority">${U.opts(Object.entries(Store.PRIORITY).map(([value, label]) => ({ value, label })), '', '批量修改优先级…')}</select>
      <button class="btn sm" id="bulk-merge">合并</button>
      <button class="btn sm" id="bulk-clear">取消选择</button></div>` : ''}
    ${rows.length ? `<table class="tbl" id="ticket-table"><thead><tr><th style="width:36px"><input type="checkbox" class="chk" id="chk-all"></th>
      ${sortTh('id', '编号')}<th>标题</th><th>员工</th>${sortTh('status', '状态')}${sortTh('priority', '优先级')}<th>受理人</th><th>技能组</th><th>SLA</th>${sortTh('createdAt', '创建时间')}${sortTh('updatedAt', '更新时间')}</tr></thead><tbody>
      ${rows.map(t => { const c = Store.customer(t.customerId) || {}; return `<tr class="clickable" data-id="${t.id}">
        <td><input type="checkbox" class="chk row-chk" value="${t.id}" ${st.selected.has(t.id) ? 'checked' : ''}></td>
        <td class="muted">#${t.id}</td>
        <td><div class="subject">${U.esc(t.subject)}</div><div class="small muted">${U.esc(t.type)} · ${U.esc(t.channel)} ${H.tags(t.tags)}</div></td>
        <td>${U.esc(c.name)}<div class="small muted">${U.esc(c.dept)}</div></td>
        <td>${H.status(t.status)}</td><td>${H.prio(t.priority)}</td><td>${H.agentName(t.assigneeId)}</td><td>${H.groupName(t.groupId)}</td>
        <td>${H.sla(t)}</td><td class="muted small">${U.fmt(t.createdAt)}</td><td class="muted small">${U.ago(t.updatedAt)}</td></tr>`; }).join('')}
      </tbody></table>${window.Mobile ? Mobile.ticketCards(rows) : ''}` : '<div class="empty">没有符合条件的工单</div>'}
    <div class="pager"><span class="muted small">第 ${st.page} / ${pages} 页</span>
      <button class="btn sm" id="pg-prev" ${st.page <= 1 ? 'disabled' : ''}>上一页</button>
      <button class="btn sm" id="pg-next" ${st.page >= pages ? 'disabled' : ''}>下一页</button></div>
  </div>`;
  const rerender = () => V.tickets(el, q);
  el.querySelector('#filter-form').onsubmit = e => { e.preventDefault(); const d = U.formData(e.target); location.hash = link(Object.assign({ q: '', status: '', priority: '', assignee: '', group: '', type: '', channel: '' }, d)); };
  el.querySelectorAll('th[data-sort]').forEach(th => th.onclick = () => { const k = th.dataset.sort; location.hash = link({ sort: k, dir: f.sort === k && f.dir !== 'asc' ? 'asc' : 'desc' }); });
  el.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = e => { if (e.target.closest('input')) return; location.hash = '#/tickets/' + tr.dataset.id; });
  el.querySelectorAll('.row-chk').forEach(c => c.onchange = () => { c.checked ? st.selected.add(+c.value) : st.selected.delete(+c.value); rerender(); });
  const all = el.querySelector('#chk-all');
  if (all) { all.checked = rows.length && rows.every(t => st.selected.has(t.id)); all.onchange = () => { rows.forEach(t => all.checked ? st.selected.add(t.id) : st.selected.delete(t.id)); rerender(); }; }
  el.querySelector('#pg-prev').onclick = () => { st.page--; rerender(); };
  el.querySelector('#pg-next').onclick = () => { st.page++; rerender(); };
  el.querySelector('#btn-new').onclick = () => V.newTicketModal();
  const fab = el.querySelector('#fab-new'); if (fab) fab.onclick = () => V.newTicketModal();
  if (q.new && !V._newOpened) { V._newOpened = true; setTimeout(() => { V._newOpened = false; }, 800); V.newTicketModal(); }
  el.querySelector('#btn-export').onclick = () => {
    U.downloadCSV(`工单导出_${U.fmt(Date.now(), false)}.csv`, [['编号', '标题', '状态', '优先级', '类型', '渠道', '员工', '部门', '受理人', '技能组', '标签', '创建时间', '解决时间', '满意度'],
      ...list.map(t => { const c = Store.customer(t.customerId) || {}; return [t.id, t.subject, Store.STATUS[t.status], Store.PRIORITY[t.priority], t.type, t.channel, c.name, c.dept, (Store.agent(t.assigneeId) || {}).name || '', (Store.group(t.groupId) || {}).name || '', t.tags.join('|'), U.fmt(t.createdAt), U.fmt(t.solvedAt), t.rating ? t.rating.score : '']; })]);
    U.toast(`已导出 ${list.length} 条工单`, 'ok');
  };
  const bulk = (patch, label) => { st.selected.forEach(id => Store.updateTicket(id, patch)); U.toast(`已批量${label} ${st.selected.size} 条工单`, 'ok'); st.selected.clear(); App.refreshNav(); rerender(); };
  if (st.selected.size) {
    el.querySelector('#bulk-assignee').onchange = e => e.target.value && bulk({ assigneeId: e.target.value }, '分配');
    el.querySelector('#bulk-status').onchange = e => e.target.value && bulk({ status: e.target.value }, '修改状态');
    el.querySelector('#bulk-priority').onchange = e => e.target.value && bulk({ priority: e.target.value }, '修改优先级');
    el.querySelector('#bulk-clear').onclick = () => { st.selected.clear(); rerender(); };
    el.querySelector('#bulk-merge').onclick = () => {
      if (st.selected.size < 2) return U.toast('请至少选择 2 条工单', 'err');
      const ids = [...st.selected].sort((a, b) => a - b);
      U.modal({ title: '合并工单', body: `<div class="form-row"><label>选择主工单（其他工单的对话将合并到主工单，并被关闭）</label><select id="merge-target">${U.opts(ids.map(i => ({ value: i, label: '#' + i + ' ' + Store.ticket(i).subject })), ids[0])}</select></div>`,
        onMount(m, close) { m.querySelector('[data-ok]').onclick = () => { const tid = +m.querySelector('#merge-target').value; Store.mergeTickets(tid, ids.filter(i => i !== tid)); close(); st.selected.clear(); U.toast('合并成功', 'ok'); location.hash = '#/tickets/' + tid; }; } });
    };
  }
};

/* ---------- 新建工单 ---------- */
V.newTicketModal = (preset = {}) => {
  const db = Store.db;
  U.modal({
    title: '新建工单', size: 'lg',
    body: `<form id="new-ticket-form">
      <div class="form-grid">
        <div class="form-row"><label>员工 <span class="req">*</span></label><select name="customerId" id="nt-customer">${H.custOpts(preset.customerId)}</select></div>
        <div class="form-row"><label>渠道</label><select name="channel">${U.opts(db.channels, '电话')}</select></div>
      </div>
      <div class="form-row"><label>标题 <span class="req">*</span></label><input name="subject" id="nt-subject" placeholder="简要描述问题"></div>
      <div class="form-row"><label>问题描述 <span class="req">*</span></label><textarea name="description" id="nt-desc" rows="5" placeholder="详细描述员工遇到的问题"></textarea></div>
      <div class="form-grid">
        <div class="form-row"><label>类型</label><select name="type" id="nt-type">${U.opts(db.types, db.types[0])}</select></div>
        <div class="form-row"><label>优先级</label><select name="priority" id="nt-priority">${H.prioOpts('normal')}</select></div>
        <div class="form-row"><label>技能组</label><select name="groupId" id="nt-group">${H.groupOpts('')}</select></div>
        <div class="form-row"><label>受理人</label><select name="assigneeId" id="nt-assignee">${H.agentOpts('')}</select></div>
        ${db.customFields.map(cf => `<div class="form-row"><label>${U.esc(cf.label)}${cf.required ? ' <span class="req">*</span>' : ''}</label>${cf.type === 'select' ? `<select name="cf_${cf.key}">${U.opts(cf.options, '', '请选择')}</select>` : `<input name="cf_${cf.key}">`}</div>`).join('')}
        <div class="form-row"><label>标签（逗号分隔）</label><input name="tags" id="nt-tags" placeholder="如：紧急,需回访"></div>
      </div></form>`,
    footer: '<button class="btn" data-close>取消</button><button class="btn primary" id="nt-submit">创建工单</button>',
    onMount(m, close) {
      m.querySelector('#nt-submit').onclick = () => {
        const d = U.formData(m.querySelector('form'));
        if (!d.customerId || !d.subject || !d.description) return U.toast('请填写员工、标题和问题描述', 'err');
        const fields = {};
        for (const cf of db.customFields) { fields[cf.key] = d['cf_' + cf.key] || ''; if (cf.required && !fields[cf.key]) return U.toast(`请填写${cf.label}`, 'err'); }
        const t = Store.createTicket({ customerId: d.customerId, subject: d.subject, description: d.description, type: d.type, priority: d.priority, channel: d.channel, groupId: d.groupId, assigneeId: d.assigneeId, tags: d.tags ? d.tags.split(/[,，]/).map(s => s.trim()).filter(Boolean) : [], fields }, { byAgent: true });
        close(); U.toast(`工单 #${t.id} 创建成功`, 'ok'); App.refreshNav();
        location.hash = '#/tickets/' + t.id;
      };
    }
  });
};

/* ---------- 工单详情 ---------- */
V.ticket = (el, q, id) => {
  const t = Store.ticket(id);
  if (!t) { el.innerHTML = '<div class="empty">工单不存在</div>'; return; }
  const me = Store.me(), c = Store.customer(t.customerId) || {}, db = Store.db;
  const msgs = Store.messagesOf(t.id);
  const mode = V._composeMode || 'public';
  const following = (t.followers || []).includes(me.id);
  const others = db.tickets.filter(x => x.customerId === c.id && x.id !== t.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  const closed = t.status === 'closed';
  el.innerHTML = `
  <div class="page-head"><a href="#/tickets" class="btn sm">← 返回</a>
    <h2 style="font-size:18px">#${t.id} ${U.esc(t.subject)}</h2>${H.status(t.status)} ${H.sla(t)}
    ${t.mergedInto ? `<span class="tag">已合并到 <a href="#/tickets/${t.mergedInto}">#${t.mergedInto}</a></span>` : ''}
    <div class="actions">
      <button class="btn sm" id="btn-follow">${following ? '★ 已关注' : '☆ 关注'}</button>
      ${!t.assigneeId || t.assigneeId !== me.id ? '<button class="btn sm" id="btn-take">领取工单</button>' : ''}
      ${t.status !== 'solved' && !closed ? '<button class="btn sm" id="btn-solve">标记已解决</button>' : ''}
      ${!closed ? '<button class="btn sm" id="btn-close">关闭工单</button>' : '<button class="btn sm" id="btn-reopen">重新打开</button>'}
      ${me.role !== 'agent' ? '<button class="btn sm danger" id="btn-del">删除</button>' : ''}
    </div></div>
  <div class="ticket-wrap">
    <div class="card">
      <div class="card-h"><span class="muted small">渠道：${U.esc(t.channel)} · 类型：${U.esc(t.type)} · 创建于 ${U.fmt(t.createdAt)}</span></div>
      <div class="timeline" id="timeline">
        ${msgs.map(m => {
          if (m.authorType === 'system') return `<div class="msg system"><div class="body"><div class="text">⚙ ${U.esc(m.body)} · ${U.fmt(m.createdAt)}</div></div></div>`;
          const name = m.authorType === 'agent' ? (Store.agent(m.authorId) || {}).name : (Store.customer(m.authorId) || {}).name;
          return `<div class="msg ${m.internal ? 'internal' : ''}">${U.avatar(name)}<div class="body"><div class="meta"><b>${U.esc(name)}</b> ${m.authorType === 'agent' ? '<span class="tag">工程师</span>' : '<span class="tag">员工</span>'} ${m.internal ? '<span class="tag note-tag">内部备注</span>' : ''} · ${U.fmt(m.createdAt)}</div><div class="text">${window.Mention ? Mention.highlight(U.esc(m.body)) : U.esc(m.body)}</div>${window.Attach ? Attach.render(m.attachments) : ''}</div></div>`;
        }).join('')}
      </div>
      ${t.rating ? `<div class="card-b" style="border-top:1px solid var(--border)"><b>员工评价：</b><span class="stars">${'★'.repeat(t.rating.score)}${'☆'.repeat(5 - t.rating.score)}</span> ${U.esc(t.rating.comment || '')}</div>` : ''}
      ${closed ? '<div class="composer muted">工单已关闭，如需继续处理请重新打开。</div>' : `
      <div class="composer">
        <div class="tabs"><a class="${mode === 'public' ? 'active' : ''}" data-mode="public">回复员工</a><a class="${mode === 'internal' ? 'active note' : ''}" data-mode="internal">内部备注</a>
          <span style="margin-left:auto"></span>${db.macros && db.macros.length ? `<select id="macro-sel" style="padding:4px 8px">${U.opts(db.macros.map(m => ({ value: m.id, label: m.name })), '', '使用快捷回复…')}</select>` : ''}
          ${window.Mention ? Mention.select() : ''}
          ${window.KB ? '<button class="btn sm" id="btn-kb-insert">插入知识库</button>' : ''}</div>
        <textarea id="reply-body" class="${mode === 'internal' ? 'note' : ''}" rows="4" placeholder="${mode === 'internal' ? '内部备注仅工程师可见…' : '输入回复内容，员工将收到通知…'}"></textarea>
        <div class="flex mt8"><span class="muted small">提交后状态：</span><select id="reply-status" style="padding:4px 8px">${U.opts([{ value: '', label: '保持不变' }, { value: 'open', label: '处理中' }, { value: 'pending', label: '待回复' }, { value: 'solved', label: '已解决' }], '')}</select>
          ${window.Attach ? Attach.input('reply-files') : ''}<span style="margin-left:auto"></span><button class="btn sm" id="btn-sim-cust" title="模拟员工回复，便于测试">模拟员工回复</button><button class="btn primary" id="btn-send">${mode === 'internal' ? '添加备注' : '发送回复'}</button></div>
      </div>`}
    </div>
    <div>
      <div class="card mb16"><div class="card-h"><h3>工单属性</h3></div><div class="card-b props" id="props">
        <div class="form-row"><label>状态</label><select data-f="status" id="p-status">${H.statusOpts(t.status)}</select></div>
        <div class="form-row"><label>优先级</label><select data-f="priority" id="p-priority">${H.prioOpts(t.priority)}</select></div>
        <div class="form-row"><label>受理人</label><select data-f="assigneeId" id="p-assignee">${H.agentOpts(t.assigneeId)}</select></div>
        <div class="form-row"><label>技能组</label><select data-f="groupId" id="p-group">${H.groupOpts(t.groupId)}</select></div>
        <div class="form-row"><label>类型</label><select data-f="type">${U.opts(db.types, t.type)}</select></div>
        <div class="form-row"><label>渠道</label><select data-f="channel">${U.opts(db.channels, t.channel)}</select></div>
        ${db.customFields.map(cf => `<div class="form-row"><label>${U.esc(cf.label)}</label>${cf.type === 'select' ? `<select data-cf="${cf.key}">${U.opts(cf.options, t.fields[cf.key], '-')}</select>` : `<input data-cf="${cf.key}" value="${U.esc(t.fields[cf.key] || '')}">`}</div>`).join('')}
        <div class="form-row"><label>标签</label><div id="tag-box">${t.tags.map(x => `<span class="tag">${U.esc(x)} <a data-rmtag="${U.esc(x)}">×</a></span>`).join('')}</div>
          <div class="flex mt8"><input id="tag-input" list="tag-list" placeholder="添加标签" style="flex:1"><datalist id="tag-list">${db.tagPool.map(x => `<option value="${U.esc(x)}">`).join('')}</datalist><button class="btn sm" id="tag-add">添加</button></div></div>
        ${window.SLA ? `<div class="form-row"><label>SLA 时效</label>${SLA.detail(t)}</div>` : ''}
      </div></div>
      ${window.ITSM ? ITSM.ticketPanel(t) : ''}
      <div class="card mb16"><div class="card-h"><h3>员工信息</h3><a href="#/customers/${c.id}" style="margin-left:auto" class="small">详情</a></div><div class="card-b">
        <div class="flex mb8">${U.avatar(c.name)}<div><b>${U.esc(c.name)}</b> <span class="tag">${U.esc(c.level)}</span><div class="small muted">${U.esc(c.dept)}</div></div></div>
        <div class="small">📧 ${U.esc(c.email)}</div><div class="small">📱 ${U.esc(c.phone)}</div>
        ${others.length ? `<div class="mt16 small muted">历史工单</div>${others.map(o => `<div class="small mt8"><a href="#/tickets/${o.id}">#${o.id}</a> ${U.esc(o.subject)} ${H.status(o.status)}</div>`).join('')}` : ''}
      </div></div>
    </div>
  </div>`;
  const rerender = () => V.ticket(el, q, id);
  el.querySelectorAll('[data-mode]').forEach(a => a.onclick = () => { V._composeMode = a.dataset.mode; const v = el.querySelector('#reply-body').value; rerender(); el.querySelector('#reply-body').value = v; });
  el.querySelectorAll('#props select[data-f]').forEach(s => s.onchange = () => { if (!Store.updateTicket(t.id, { [s.dataset.f]: s.value })) return rerender(); U.toast('已更新', 'ok'); App.refreshNav(); rerender(); });
  el.querySelectorAll('#props [data-cf]').forEach(s => s.onchange = () => { Store.updateTicket(t.id, { fields: { [s.dataset.cf]: s.value } }); U.toast('已更新', 'ok'); });
  el.querySelectorAll('[data-rmtag]').forEach(a => a.onclick = () => { Store.updateTicket(t.id, { tags: t.tags.filter(x => x !== a.dataset.rmtag) }); rerender(); });
  el.querySelector('#tag-add').onclick = () => { const v = el.querySelector('#tag-input').value.trim(); if (v && !t.tags.includes(v)) { Store.updateTicket(t.id, { tags: [...t.tags, v] }); if (!db.tagPool.includes(v)) { db.tagPool.push(v); Store.save(); } } rerender(); };
  el.querySelector('#btn-follow').onclick = () => { t.followers = following ? t.followers.filter(x => x !== me.id) : [...(t.followers || []), me.id]; Store.save(); U.toast(following ? '已取消关注' : '已关注', 'ok'); rerender(); };
  const take = el.querySelector('#btn-take'); if (take) take.onclick = () => { Store.updateTicket(t.id, { assigneeId: me.id }); U.toast('已领取', 'ok'); App.refreshNav(); rerender(); };
  const solve = el.querySelector('#btn-solve'); if (solve) solve.onclick = () => { if (!Store.updateTicket(t.id, { status: 'solved' })) return; U.toast('工单已解决', 'ok'); App.refreshNav(); rerender(); };
  const cl = el.querySelector('#btn-close'); if (cl) cl.onclick = () => U.confirm('确定关闭该工单？关闭后员工无法继续回复。', () => { if (!Store.updateTicket(t.id, { status: 'closed' })) return; U.toast('工单已关闭', 'ok'); App.refreshNav(); rerender(); });
  const ro = el.querySelector('#btn-reopen'); if (ro) ro.onclick = () => { Store.updateTicket(t.id, { status: 'open' }); U.toast('工单已重新打开', 'ok'); rerender(); };
  const del = el.querySelector('#btn-del'); if (del) del.onclick = () => U.confirm(`确定删除工单 #${t.id}？`, () => { t.deleted = true; Store.save(); U.toast('已删除', 'ok'); App.refreshNav(); location.hash = '#/tickets'; });
  const send = el.querySelector('#btn-send');
  const getFiles = window.Attach ? Attach.bind(el, 'reply-files') : () => Promise.resolve([]);
  const ms2 = el.querySelector('#mention-sel');
  if (ms2) ms2.onchange = () => { if (!ms2.value) return; const ta = el.querySelector('#reply-body'); ta.value += (ta.value && !/\s$/.test(ta.value) ? ' ' : '') + '@' + ms2.value + ' '; ms2.value = ''; ta.focus(); };
  if (send) send.onclick = async () => {
    const body = el.querySelector('#reply-body').value.trim();
    let files; try { files = await getFiles(); } catch (err) { return U.toast(err.message, 'err'); }
    if (!body && !files.length) return U.toast('请输入内容', 'err');
    Store.reply(t.id, body || '（附件）', { internal: mode === 'internal', status: el.querySelector('#reply-status').value });
    if (files.length) { const ms = Store.messagesOf(t.id).filter(m => m.authorType === 'agent'); ms[ms.length - 1].attachments = files; }
    if (window.Mention) Mention.notify(t, body, mode === 'internal');
    if (!Store.save()) return;
    U.toast(mode === 'internal' ? '备注已添加' : '回复已发送', 'ok'); App.refreshNav(); rerender();
  };
  const sim = el.querySelector('#btn-sim-cust');
  if (sim) sim.onclick = () => {
    U.modal({ title: '模拟员工回复', body: '<textarea id="sim-body" rows="4">您好，问题还没有解决，请再帮忙看一下。</textarea>', onMount(m, close) { m.querySelector('[data-ok]').onclick = () => { Store.customerReply(t.id, m.querySelector('#sim-body').value); close(); U.toast('员工已回复', 'ok'); rerender(); }; } });
  };
  const ms = el.querySelector('#macro-sel');
  if (ms) ms.onchange = () => { const m = db.macros.find(x => x.id === ms.value); if (!m) return; const body = Automation.applyMacro(t, m, null); const st = (m.actions || []).find(a => a.type === 'set_status'); rerender(); el.querySelector('#reply-body').value = body; if (st) el.querySelector('#reply-status').value = st.value; App.refreshNav(); };
  const kbi = el.querySelector('#btn-kb-insert'); if (kbi) kbi.onclick = () => KB.pick(a => { const ta = el.querySelector('#reply-body'); ta.value += (ta.value ? '\n\n' : '') + `参考文章《${a.title}》：${location.origin}${location.pathname}#/portal/kb/${a.id}`; });
  if (window.ITSM) ITSM.bindTicketPanel(el, t, rerender);
  const tl = el.querySelector('#timeline'); tl.lastElementChild && tl.lastElementChild.scrollIntoView({ block: 'nearest' });
};

/* ---------- 员工 ---------- */
V.customers = (el, q) => {
  const kw = (q.q || '').toLowerCase();
  let list = Store.db.customers.filter(c => !kw || [c.name, c.email, c.phone, c.dept].join(' ').toLowerCase().includes(kw));
  if (q.level) list = list.filter(c => c.level === q.level);
  const cnt = id => Store.db.tickets.filter(t => t.customerId === id && !t.mergedInto).length;
  el.innerHTML = `
  <div class="page-head"><h2>员工</h2><span class="muted">共 ${list.length} 位</span><div class="actions"><button class="btn primary" id="btn-new-cust">＋ 新建员工</button></div></div>
  <div class="card"><form class="toolbar" id="cust-filter"><input name="q" placeholder="搜索姓名/邮箱/电话/部门" value="${U.esc(q.q || '')}" style="width:260px">
    <select name="level">${U.opts(Store.db.levels, q.level, '全部级别')}</select><button class="btn primary sm">搜索</button></form>
  <table class="tbl"><thead><tr><th>员工</th><th>部门</th><th>邮箱</th><th>电话/分机</th><th>级别</th><th>标签</th><th>工单数</th></tr></thead><tbody>
  ${list.map(c => `<tr class="clickable" data-id="${c.id}"><td><div class="flex">${U.avatar(c.name, 'sm')}${U.esc(c.name)}</div></td><td>${U.esc(c.dept)}</td><td>${U.esc(c.email)}</td><td>${U.esc(c.phone)}</td><td><span class="tag">${U.esc(c.level)}</span></td><td>${H.tags(c.tags)}</td><td>${cnt(c.id)}</td></tr>`).join('')}
  </tbody></table>${list.length ? '' : '<div class="empty">没有找到员工</div>'}</div>`;
  el.querySelector('#cust-filter').onsubmit = e => { e.preventDefault(); const d = U.formData(e.target); location.hash = '#/customers?' + new URLSearchParams(d); };
  el.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => location.hash = '#/customers/' + tr.dataset.id);
  el.querySelector('#btn-new-cust').onclick = () => V.customerModal();
};
V.customerModal = (c = {}) => {
  U.modal({
    title: c.id ? '编辑员工' : '新建员工',
    body: `<form><div class="form-grid">
      <div class="form-row"><label>姓名 <span class="req">*</span></label><input name="name" id="cu-name" value="${U.esc(c.name || '')}"></div>
      <div class="form-row"><label>邮箱 <span class="req">*</span></label><input name="email" id="cu-email" value="${U.esc(c.email || '')}"></div>
      <div class="form-row"><label>电话/分机</label><input name="phone" value="${U.esc(c.phone || '')}"></div>
      <div class="form-row"><label>部门</label><select name="dept" id="cu-dept">${U.opts(Store.db.depts, c.dept || Store.db.depts[0])}</select></div>
      <div class="form-row"><label>员工级别</label><select name="level">${U.opts(Store.db.levels, c.level || '普通员工')}</select></div>
      <div class="form-row"><label>标签（逗号分隔）</label><input name="tags" value="${U.esc((c.tags || []).join(','))}"></div></div>
      <div class="form-row"><label>备注</label><textarea name="note" rows="3">${U.esc(c.note || '')}</textarea></div></form>`,
    onMount(m, close) {
      m.querySelector('[data-ok]').onclick = () => {
        const d = U.formData(m.querySelector('form'));
        if (!d.name || !d.email) return U.toast('请填写姓名和邮箱', 'err');
        if (!/^\S+@\S+\.\S+$/.test(d.email)) return U.toast('邮箱格式不正确', 'err');
        if (Store.db.customers.some(x => x.email === d.email && x.id !== c.id)) return U.toast('该邮箱已存在', 'err');
        d.tags = d.tags ? d.tags.split(/[,，]/).map(s => s.trim()).filter(Boolean) : [];
        const saved = Store.upsert('customers', Object.assign({}, c, d, c.id ? {} : { createdAt: Date.now() }), 'c');
        close(); U.toast('员工已保存', 'ok'); location.hash = '#/customers/' + saved.id; App.render();
      };
    }
  });
};
V.customer = (el, q, id) => {
  const c = Store.customer(id);
  if (!c) { el.innerHTML = '<div class="empty">员工不存在</div>'; return; }
  const ts = Store.db.tickets.filter(t => t.customerId === c.id && !t.mergedInto).sort((a, b) => b.createdAt - a.createdAt);
  const rated = ts.filter(t => t.rating);
  el.innerHTML = `
  <div class="page-head"><a href="#/customers" class="btn sm">← 返回</a><h2>${U.esc(c.name)}</h2><span class="tag">${U.esc(c.level)}</span>
    <div class="actions"><button class="btn" id="btn-edit-cust">编辑</button><button class="btn primary" id="btn-cust-ticket">＋ 为该员工建工单</button></div></div>
  <div class="ticket-wrap" style="grid-template-columns:300px 1fr">
    <div class="card"><div class="card-b">
      <div class="flex mb16">${U.avatar(c.name)}<div><b>${U.esc(c.name)}</b><div class="small muted">${U.esc(c.dept)}</div></div></div>
      <div class="form-row"><label>邮箱</label>${U.esc(c.email)}</div><div class="form-row"><label>电话/分机</label>${U.esc(c.phone)}</div>
      <div class="form-row"><label>标签</label>${H.tags(c.tags) || '-'}</div><div class="form-row"><label>备注</label>${U.esc(c.note) || '-'}</div>
      <div class="form-row"><label>创建时间</label>${U.fmt(c.createdAt, false)}</div>
      <div class="form-row"><label>工单统计</label>共 ${ts.length} 张，未解决 ${ts.filter(t => ['new', 'open', 'pending'].includes(t.status)).length} 张，平均评分 ${rated.length ? (rated.reduce((s, t) => s + t.rating.score, 0) / rated.length).toFixed(1) : '-'}</div>
    </div></div>
    <div class="card"><div class="card-h"><h3>工单记录</h3></div>
      ${ts.length ? `<table class="tbl"><thead><tr><th>编号</th><th>标题</th><th>状态</th><th>优先级</th><th>受理人</th><th>创建时间</th></tr></thead><tbody>
      ${ts.map(t => `<tr class="clickable" data-id="${t.id}"><td>#${t.id}</td><td class="subject">${U.esc(t.subject)}</td><td>${H.status(t.status)}</td><td>${H.prio(t.priority)}</td><td>${H.agentName(t.assigneeId)}</td><td class="muted small">${U.fmt(t.createdAt)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">暂无工单</div>'}
    </div></div>`;
  el.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => location.hash = '#/tickets/' + tr.dataset.id);
  el.querySelector('#btn-edit-cust').onclick = () => V.customerModal(c);
  el.querySelector('#btn-cust-ticket').onclick = () => V.newTicketModal({ customerId: c.id });
};

/* ---------- 团队：工程师与技能组 ---------- */
V.team = (el, q = {}) => {
  const db = Store.db, me = Store.me();
  const load = id => db.tickets.filter(t => t.assigneeId === id && ['new', 'open', 'pending'].includes(t.status)).length;
  const isAdmin = me.role === 'admin';
  const rank = t => db.titles.indexOf(t);
  const kw = (q.q || '').toLowerCase();
  const list = db.agents.filter(a => (!q.group || a.groups.includes(q.group)) && (!q.title || a.title === q.title) && (!kw || (a.name + a.email).toLowerCase().includes(kw)))
    .sort((x, y) => (x.groups[0] || '').localeCompare(y.groups[0] || '', 'en', { numeric: true }) || rank(y.title) - rank(x.title));
  el.innerHTML = `
  <div class="page-head"><h2>团队管理</h2><span class="muted">共 ${db.agents.length} 名工程师，${db.groups.length} 个技能组</span><div class="actions">${isAdmin ? '<button class="btn" id="btn-new-group">＋ 新建技能组</button><button class="btn primary" id="btn-new-agent">＋ 新建工程师</button>' : ''}</div></div>
  <div class="card mb16"><form class="toolbar" id="team-filter">
    <input name="q" placeholder="搜索姓名/邮箱" value="${U.esc(q.q || '')}">
    <select name="group">${H.groupOpts(q.group, '全部技能组')}</select>
    <select name="title">${U.opts(db.titles, q.title, '全部职级')}</select>
    <button class="btn primary sm">筛选</button><a class="btn sm" href="#/team">重置</a></form>
  <table class="tbl" id="agent-table"><thead><tr><th>姓名</th><th>职级</th><th>邮箱</th><th>角色</th><th>技能组</th><th>状态</th><th>处理中</th><th>已解决</th><th>密码状态</th>${isAdmin ? '<th>操作</th>' : ''}</tr></thead><tbody>
  ${list.map(a => `<tr><td><div class="flex">${U.avatar(a.name, 'sm')}${U.esc(a.name)}${a.disabled ? ' <span class="tag">已停用</span>' : ''}</div></td><td>${U.esc(a.title || '-')}</td><td>${U.esc(a.email)}</td><td>${a.role === 'supervisor' ? '组长' : Store.ROLE[a.role]}</td><td>${a.role === 'admin' ? '<span class="tag">全部技能组</span>' : a.groups.map(g => `<span class="tag">${U.esc((Store.group(g) || {}).name)}</span>`).join('')}</td>
    <td><span class="status-dot" style="background:${Store.AGENT_STATUS[a.status][1]}"></span> ${Store.AGENT_STATUS[a.status][0]}</td><td>${load(a.id)}</td><td>${db.tickets.filter(t => t.assigneeId === a.id && t.solvedAt).length}</td>
    <td class="small">${Store.pwdExpired(a) ? '<span class="sla-chip sla-warn">待修改</span>' : '<span class="muted">' + U.fmt(a.pwdChangedAt, false) + ' 修改</span>'}</td>
    ${isAdmin ? `<td><button class="btn sm link" data-edit-agent="${a.id}">编辑</button></td>` : ''}</tr>`).join('')}
  </tbody></table>${list.length ? '' : '<div class="empty">没有符合条件的工程师</div>'}</div>
  <div class="card"><div class="card-h"><h3>技能组 (${db.groups.length})</h3></div>
  <table class="tbl" id="group-table"><thead><tr><th>名称</th><th>职责</th><th>组长</th><th>成员</th><th>未解决工单</th>${isAdmin ? '<th>操作</th>' : ''}</tr></thead><tbody>
  ${db.groups.map(g => { const ms = db.agents.filter(a => a.groups.includes(g.id) && a.role !== 'admin'); const lead = ms.find(a => a.role === 'supervisor');
    return `<tr><td><b>${U.esc(g.name)}</b></td><td class="muted">${U.esc(g.desc)}</td><td>${lead ? U.esc(lead.name) + ' <span class="muted small">' + U.esc(lead.title) + '</span>' : '-'}</td><td>${ms.map(a => U.avatar(a.name, 'sm')).join(' ')}</td>
    <td>${db.tickets.filter(t => t.groupId === g.id && ['new', 'open', 'pending'].includes(t.status)).length}</td>${isAdmin ? `<td><button class="btn sm link" data-edit-group="${g.id}">编辑</button></td>` : ''}</tr>`; }).join('')}
  </tbody></table></div>`;
  el.querySelector('#team-filter').onsubmit = e => { e.preventDefault(); location.hash = '#/team?' + new URLSearchParams(U.formData(e.target)); };
  const agentModal = (a = { groups: [], role: 'agent', status: 'online', title: '初级工程师' }) => U.modal({
    title: a.id ? '编辑工程师' : '新建工程师',
    body: `<form autocomplete="off"><div class="form-grid"><div class="form-row"><label>姓名 *</label><input name="name" id="ag-name" value="${U.esc(a.name || '')}"></div>
      <div class="form-row"><label>公司邮箱 *</label><input name="email" id="ag-email" value="${U.esc(a.email || '')}" ${a.id ? 'readonly' : ''}></div>
      <div class="form-row"><label>职级</label><select name="title" id="ag-title">${U.opts(db.titles, a.title)}</select></div>
      <div class="form-row"><label>系统角色</label><select name="role">${U.opts([{ value: 'agent', label: '工程师' }, { value: 'supervisor', label: '组长' }, { value: 'admin', label: '管理员' }], a.role)}</select></div>
      <div class="form-row"><label>在线状态</label><select name="status">${U.opts(Object.entries(Store.AGENT_STATUS).map(([value, v]) => ({ value, label: v[0] })), a.status)}</select></div>
      <div class="form-row"><label>停用账号</label><label class="switch"><input type="checkbox" name="disabled" ${a.disabled ? 'checked' : ''}><span></span></label></div>
      <div class="form-row" style="grid-column:1/-1"><label>${a.id ? '重置密码（留空不修改；重置后下次登录须修改）' : '初始密码 *（首次登录须修改）'}</label><input name="password" type="password" id="ag-pwd" autocomplete="new-password"><div class="small muted mt8">${U.PWD_RULE}</div></div></div>
      <div class="form-row"><label>技能组 *</label>${db.groups.map(g => `<label class="flex" style="display:inline-flex;margin-right:14px;color:var(--text)"><input type="checkbox" class="grp" value="${g.id}" ${a.groups.includes(g.id) ? 'checked' : ''}> ${U.esc(g.name)}</label>`).join('')}</div></form>`,
    onMount(m, close) {
      m.querySelector('[data-ok]').onclick = () => {
        const d = U.formData(m.querySelector('form')); const pwd = d.password; delete d.password;
        d.email = d.email.toLowerCase();
        if (!d.name || !d.email) return U.toast('请填写姓名和邮箱', 'err');
        if (!/^[a-z0-9._-]+@yonlink\.com$/.test(d.email)) return U.toast('请使用公司邮箱（@yonlink.com）', 'err');
        if (db.agents.some(x => x.email === d.email && x.id !== a.id)) return U.toast('邮箱已被使用', 'err');
        if (!a.id && !pwd) return U.toast('请设置初始密码', 'err');
        if (pwd) { const err = U.checkPwd(pwd, d.email); if (err) return U.toast(err, 'err'); }
        d.groups = [...m.querySelectorAll('.grp:checked')].map(x => x.value);
        if (!d.groups.length) return U.toast('请至少选择一个技能组', 'err');
        if (a.id === me.id && d.role !== 'admin') return U.toast('不能取消自己的管理员角色', 'err');
        Object.assign(a, d);
        if (pwd) { a.pwdHash = U.hashPwd(a.email, pwd); a.pwdChangedAt = Date.now(); a.mustChangePwd = true; Store.audit(a.id ? '重置工程师密码' : '设置初始密码', d.email); }
        Store.audit(a.id ? '编辑工程师' : '新建工程师', `${d.name} ${d.email} ${d.title} ${d.role}${d.disabled ? ' 已停用' : ''}`);
        Store.upsert('agents', a, 'a'); close(); U.toast('工程师已保存', 'ok'); V.team(el, q);
      };
    }
  });
  const groupModal = (g = {}) => U.modal({
    title: g.id ? '编辑技能组' : '新建技能组',
    body: `<form><div class="form-row"><label>名称 *</label><input name="name" id="gp-name" value="${U.esc(g.name || '')}"></div><div class="form-row"><label>职责描述</label><input name="desc" value="${U.esc(g.desc || '')}"></div></form>`,
    onMount(m, close) { m.querySelector('[data-ok]').onclick = () => { const d = U.formData(m.querySelector('form')); if (!d.name) return U.toast('请填写名称', 'err'); if (db.groups.some(x => x.name === d.name && x.id !== g.id)) return U.toast('技能组名称已存在', 'err'); Store.upsert('groups', Object.assign(g, d), 'g'); close(); U.toast('技能组已保存', 'ok'); V.team(el, q); }; }
  });
  if (isAdmin) {
    el.querySelector('#btn-new-agent').onclick = () => agentModal();
    el.querySelector('#btn-new-group').onclick = () => groupModal();
    el.querySelectorAll('[data-edit-agent]').forEach(b => b.onclick = () => agentModal(Store.agent(b.dataset.editAgent)));
    el.querySelectorAll('[data-edit-group]').forEach(b => b.onclick = () => groupModal(Store.group(b.dataset.editGroup)));
  }
};

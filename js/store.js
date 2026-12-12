/* 数据层：localStorage 持久化 */
const Store = (() => {
  const KEY = 'yonlink-ticket-db', SKEY = 'yonlink-ticket-session';
  let db;
  const STATUS = { new: '新建', open: '处理中', pending: '待回复', solved: '已解决', closed: '已关闭' };
  const PRIORITY = { urgent: '紧急', high: '高', normal: '普通', low: '低' };
  const ROLE = { admin: '管理员', supervisor: '组长', agent: '工程师' };
  const AGENT_STATUS = { online: ['在线', '#1a9f5c'], busy: ['忙碌', '#e8890c'], away: ['离开', '#8b93a5'], offline: ['离线', '#cdd3de'] };

  function load() {
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
    if (!db || db.version !== 5) { db = Seed.build(); save(); localStorage.removeItem(SKEY); }
    return db;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
    catch (e) { if (window.U) U.toast('浏览器存储空间不足，请删除部分附件或导出后重置数据', 'err'); return false; }
  }
  // 审计日志
  function audit(action, detail, by) {
    if (!db) return;
    db.audit = db.audit || [];
    db.audit.unshift({ at: Date.now(), by: by !== undefined ? by : ((me() || {}).id || ''), action, detail: detail || '' });
    if (db.audit.length > 2000) db.audit.length = 2000;
  }
  function reset() { db = Seed.build(); save(); localStorage.removeItem(SKEY); }

  // ---- 会话 ----
  // 登录：散列校验 + 连续失败锁定
  const FKEY = 'yonlink-ticket-fails';
  function fails() { try { return JSON.parse(localStorage.getItem(FKEY)) || {}; } catch (e) { return {}; } }
  function login(email, pwd, opts = {}) {
    email = String(email || '').trim().toLowerCase();
    const set = db.settings, max = Number(set.maxLoginFails) || 5, lockMs = (Number(set.lockMinutes) || 15) * 60000;
    const f = fails(), rec = f[email] || { n: 0, until: 0 };
    if (rec.until > Date.now()) return { error: `账号已锁定，请 ${Math.ceil((rec.until - Date.now()) / 60000)} 分钟后再试` };
    const a = db.agents.find(x => x.email.toLowerCase() === email);
    const hash = opts.digest ? U.hashFromDigest(email, opts.digest) : U.hashPwd(email, pwd);
    if (!a || a.disabled || a.pwdHash !== hash) {
      audit('登录失败', email + (opts.digest ? '（快捷登录）' : ''), a ? a.id : '');
      rec.n = (rec.until && rec.until <= Date.now() ? 0 : rec.n) + 1; rec.until = 0;
      if (rec.n >= max) { rec.until = Date.now() + lockMs; rec.n = 0; }
      f[email] = rec; localStorage.setItem(FKEY, JSON.stringify(f));
      if (rec.until) audit('账号锁定', email, a ? a.id : '');
      save();
      return { error: rec.until ? `连续 ${max} 次密码错误，账号已锁定 ${lockMs / 60000} 分钟` : `邮箱或密码错误，还可尝试 ${max - rec.n} 次` };
    }
    delete f[email]; localStorage.setItem(FKEY, JSON.stringify(f));
    localStorage.setItem(SKEY, a.id);
    a.lastLoginAt = Date.now(); audit('登录成功', opts.digest ? '测试账号快捷登录' : '密码登录', a.id); save();
    return { agent: a };
  }
  function setPassword(agentId, pwd) {
    const a = agent(agentId); const err = U.checkPwd(pwd, a.email);
    if (err) return err;
    const h = U.hashPwd(a.email, pwd);
    if (h === a.pwdHash) return '新密码不能与当前密码相同';
    a.pwdHash = h; a.pwdChangedAt = Date.now(); a.mustChangePwd = false; audit('修改密码', a.email, a.id); save();
    return '';
  }
  function pwdExpired(a) { const d = Number(db.settings.pwdExpireDays) || 0; return a.mustChangePwd || (d > 0 && Date.now() - (a.pwdChangedAt || 0) > d * 86400000); }
  function logout() { const u = me(); if (u) { audit('退出登录', '', u.id); save(); } localStorage.removeItem(SKEY); }
  function me() { const id = localStorage.getItem(SKEY); const a = id ? db.agents.find(x => x.id === id) : null; return a && !a.disabled ? a : null; }

  // ---- 查询 ----
  const agent = id => db.agents.find(a => a.id === id);
  const customer = id => db.customers.find(c => c.id === id);
  const group = id => db.groups.find(g => g.id === id);
  const ticket = id => db.tickets.find(t => t.id === Number(id));
  const messagesOf = id => db.messages.filter(m => m.ticketId === Number(id)).sort((a, b) => a.createdAt - b.createdAt);

  function filterTickets(f) {
    const meId = (me() || {}).id;
    let list = db.tickets.filter(t => !t.mergedInto && !t.deleted);
    switch (f.view) {
      case 'mine': list = list.filter(t => t.assigneeId === meId && ['new', 'open', 'pending'].includes(t.status)); break;
      case 'unassigned': list = list.filter(t => !t.assigneeId && ['new', 'open', 'pending'].includes(t.status)); break;
      case 'open': list = list.filter(t => ['new', 'open', 'pending'].includes(t.status)); break;
      case 'pending': list = list.filter(t => t.status === 'pending'); break;
      case 'solved': list = list.filter(t => t.status === 'solved' || t.status === 'closed'); break;
      case 'following': list = list.filter(t => (t.followers || []).includes(meId)); break;
      case 'breach': list = list.filter(t => window.SLA && SLA.state(t).breached && ['new', 'open', 'pending'].includes(t.status)); break;
    }
    if (f.status) list = list.filter(t => t.status === f.status);
    if (f.priority) list = list.filter(t => t.priority === f.priority);
    if (f.assignee) list = list.filter(t => f.assignee === '-' ? !t.assigneeId : t.assigneeId === f.assignee);
    if (f.group) list = list.filter(t => t.groupId === f.group);
    if (f.type) list = list.filter(t => t.type === f.type);
    if (f.channel) list = list.filter(t => t.channel === f.channel);
    if (f.customer) list = list.filter(t => t.customerId === f.customer);
    if (f.tag) list = list.filter(t => t.tags.includes(f.tag));
    if (f.q) {
      const q = f.q.toLowerCase();
      list = list.filter(t => {
        const c = customer(t.customerId) || {};
        return String(t.id).includes(q) || t.subject.toLowerCase().includes(q) || (c.name || '').includes(q) || (c.dept || '').includes(q) || (c.email || '').toLowerCase().includes(q) || t.tags.some(x => x.includes(q));
      });
    }
    const sort = f.sort || 'updatedAt', dir = f.dir === 'asc' ? 1 : -1;
    const pw = { urgent: 4, high: 3, normal: 2, low: 1 }, sw = { new: 1, open: 2, pending: 3, solved: 4, closed: 5 };
    list.sort((a, b) => {
      let va = a[sort], vb = b[sort];
      if (sort === 'priority') { va = pw[va]; vb = pw[vb]; }
      if (sort === 'status') { va = sw[va]; vb = sw[vb]; }
      return (va > vb ? 1 : va < vb ? -1 : 0) * dir;
    });
    return list;
  }

  // ---- 写操作 ----
  function addMessage(ticketId, m) {
    const msg = Object.assign({ id: db.nextMsgId++, ticketId: Number(ticketId), createdAt: Date.now(), internal: false }, m);
    db.messages.push(msg);
    return msg;
  }
  function sys(ticketId, text) { return addMessage(ticketId, { authorType: 'system', authorId: (me() || {}).id || '', body: text, internal: true }); }
  function notify(agentId, text, ticketId) {
    if (!agentId) return;
    db.notifications.unshift({ id: U.uid('n'), agentId, text, ticketId, read: false, at: Date.now() });
  }

  function describe(field, v) {
    if (field === 'status') return STATUS[v] || v;
    if (field === 'priority') return PRIORITY[v] || v;
    if (field === 'assigneeId') return v ? (agent(v) || {}).name : '未分配';
    if (field === 'groupId') return v ? (group(v) || {}).name : '无';
    return v || '空';
  }
  const LABEL = { status: '状态', priority: '优先级', assigneeId: '受理人', groupId: '客服组', type: '类型', subject: '标题', channel: '渠道' };

  function createTicket(data, opts = {}) {
    const now = Date.now();
    const t = {
      id: db.nextTicketId++, subject: data.subject, status: data.assigneeId ? 'open' : 'new',
      priority: data.priority || 'normal', type: data.type || '问题咨询', channel: data.channel || '网页表单',
      customerId: data.customerId, assigneeId: data.assigneeId || '', groupId: data.groupId || '',
      tags: data.tags || [], followers: [], fields: data.fields || {},
      createdAt: now, updatedAt: now, firstReplyAt: null, solvedAt: null, closedAt: null, rating: null
    };
    db.tickets.push(t);
    addMessage(t.id, { authorType: opts.byAgent ? 'agent' : 'customer', authorId: opts.byAgent ? (me() || {}).id : t.customerId, body: data.description || '', internal: false, createdAt: now });
    if (opts.byAgent) sys(t.id, `${(me() || {}).name} 创建了工单`);
    if (window.Automation) Automation.run('create', t);
    if (t.assigneeId) notify(t.assigneeId, `新工单 #${t.id} 已分配给你：${t.subject}`, t.id);
    save();
    return t;
  }

  function updateTicket(id, patch, opts = {}) {
    const t = ticket(id); if (!t) return null;
    const changes = [];
    for (const k of Object.keys(patch)) {
      if (k === 'fields') { t.fields = Object.assign({}, t.fields, patch.fields); continue; }
      if (k === 'tags') { t.tags = patch.tags; continue; }
      if (JSON.stringify(t[k]) === JSON.stringify(patch[k])) continue;
      changes.push(`${LABEL[k] || k}：${describe(k, t[k])} → ${describe(k, patch[k])}`);
      t[k] = patch[k];
      if (k === 'assigneeId' && patch[k]) {
        notify(patch[k], `工单 #${t.id} 已分配给你：${t.subject}`, t.id);
        if (t.status === 'new') { t.status = 'open'; changes.push('状态：新建 → 处理中'); }
      }
      if (k === 'status') {
        if (patch[k] === 'solved') t.solvedAt = Date.now();
        if (patch[k] === 'closed') { t.closedAt = Date.now(); if (!t.solvedAt) t.solvedAt = t.closedAt; }
        if (['open', 'pending', 'new'].includes(patch[k])) { t.solvedAt = null; t.closedAt = null; }
      }
    }
    t.updatedAt = Date.now();
    if (changes.length && !opts.silent) sys(t.id, (opts.by || (me() || {}).name || '系统') + ' 修改了 ' + changes.join('；'));
    if (window.Automation && !opts.noAuto) Automation.run('update', t);
    save();
    return t;
  }

  function reply(id, body, { internal = false, status } = {}) {
    const t = ticket(id); const u = me();
    addMessage(id, { authorType: 'agent', authorId: u.id, body, internal });
    if (!internal && !t.firstReplyAt) t.firstReplyAt = Date.now();
    if (!t.assigneeId && !internal) updateTicket(id, { assigneeId: u.id }, { noAuto: true });
    const patch = {};
    if (status && status !== t.status) patch.status = status;
    else if (!internal && t.status === 'new') patch.status = 'open';
    if (Object.keys(patch).length) updateTicket(id, patch);
    t.updatedAt = Date.now();
    (t.followers || []).filter(f => f !== u.id).forEach(f => notify(f, `你关注的工单 #${t.id} 有新${internal ? '备注' : '回复'}`, t.id));
    save();
  }

  function customerReply(id, body) {
    const t = ticket(id);
    addMessage(id, { authorType: 'customer', authorId: t.customerId, body, internal: false });
    t.updatedAt = Date.now();
    if (window.Automation) Automation.run('customer_reply', t);
    if (t.status === 'pending') updateTicket(id, { status: 'open' }, { by: '系统', noAuto: true });
    notify(t.assigneeId, `员工回复了工单 #${t.id}`, t.id);
    save();
  }

  function upsert(coll, obj, prefix) {
    const list = db[coll];
    if (obj.id) { const i = list.findIndex(x => x.id === obj.id); if (i >= 0) { list[i] = Object.assign(list[i], obj); save(); return list[i]; } }
    obj.id = U.uid(prefix || '');
    list.push(obj); save(); return obj;
  }
  function remove(coll, id) { db[coll] = db[coll].filter(x => x.id !== id); save(); }

  function mergeTickets(targetId, sourceIds) {
    const target = ticket(targetId);
    sourceIds.forEach(sid => {
      const s = ticket(sid); if (!s || s.id === target.id) return;
      messagesOf(s.id).forEach(m => { if (m.authorType !== 'system') addMessage(target.id, Object.assign({}, m, { id: undefined, ticketId: target.id, body: `[来自 #${s.id}] ` + m.body })); });
      s.mergedInto = target.id; s.status = 'closed'; s.closedAt = Date.now();
      sys(s.id, `工单已合并到 #${target.id}`);
      sys(target.id, `已合并工单 #${s.id}`);
    });
    db.messages.forEach(m => { if (m.id === undefined) m.id = db.nextMsgId++; });
    save();
  }

  return {
    load, save, reset, audit, login, setPassword, pwdExpired, logout, me, agent, customer, group, ticket, messagesOf, filterTickets,
    createTicket, updateTicket, reply, customerReply, upsert, remove, notify, sys, mergeTickets,
    STATUS, PRIORITY, ROLE, AGENT_STATUS,
    get db() { return db; }
  };
})();

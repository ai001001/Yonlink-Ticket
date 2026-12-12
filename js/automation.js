/* 第二阶段：SLA 引擎 + 触发器自动化 + 快捷回复 */
const SLA = {
  /* 工作日历：判断某天是否工作日（节假日 / 调休上班日 / 每周工作日） */
  isWorkday(d) {
    const c = (Store.db.settings.businessHours) || {}; const k = U.ymd(d);
    if ((c.extraWorkdays || []).some(x => x.date === k)) return true;
    if ((c.holidays || []).some(x => x.date === k)) return false;
    return (c.workdays || [1, 2, 3, 4, 5]).includes(new Date(d).getDay());
  },
  /* 从 start 起累加 minutes 分钟（按策略日历：7×24 或 工作时间） */
  due(start, minutes, p) {
    const c = Store.db.settings.businessHours;
    if (!p || p.calendar !== 'business' || !c) return start + minutes * 60000;
    const [sh, sm] = (c.start || '09:00').split(':').map(Number), [eh, em] = (c.end || '18:00').split(':').map(Number);
    let left = minutes * 60000, cur = new Date(start);
    for (let i = 0; i < 800 && left > 0; i++) {
      const d0 = new Date(cur); d0.setHours(0, 0, 0, 0);
      const ws = new Date(d0).setHours(sh, sm, 0, 0), we = new Date(d0).setHours(eh, em, 0, 0);
      if (SLA.isWorkday(d0) && cur.getTime() < we) {
        const from = Math.max(cur.getTime(), ws), avail = we - from;
        if (left <= avail) return from + left;
        left -= avail;
      }
      cur = new Date(d0.getTime() + 86400000 + 3600000); cur.setHours(0, 0, 0, 0);
    }
    return cur.getTime();
  },
  policy(t) { return Store.db.slaPolicies.find(p => p.enabled && p.priority === t.priority); },
  state(t) {
    const p = SLA.policy(t); const now = Date.now();
    if (!p) return { none: true };
    const frDue = SLA.due(t.createdAt, p.firstResponse, p), resDue = SLA.due(t.createdAt, p.resolve, p);
    const frAt = t.firstReplyAt, resAt = t.solvedAt;
    const frBreached = frAt ? frAt > frDue : now > frDue;
    const resBreached = resAt ? resAt > resDue : now > resDue;
    const done = ['solved', 'closed'].includes(t.status);
    // 下一个目标
    let target = null;
    if (!done) target = !frAt ? { kind: '首次响应', due: frDue, total: frDue - t.createdAt } : { kind: '解决', due: resDue, total: resDue - t.createdAt };
    return { policy: p, frDue, resDue, frBreached, resBreached, breached: frBreached || resBreached, done, target };
  },
  chip(t) {
    const s = SLA.state(t);
    if (s.none) return '';
    if (s.done) return s.breached ? '<span class="sla-chip sla-breach" title="SLA 未达标">未达标</span>' : '<span class="sla-chip sla-done" title="SLA 达标">达标</span>';
    const left = s.target.due - Date.now();
    const cls = left < 0 || s.frBreached ? 'sla-breach' : left < s.target.total * 0.25 ? 'sla-warn' : 'sla-ok';
    const prefix = s.frBreached && s.target.kind === '解决' && left >= 0 ? '响应已超时 · ' : '';
    return `<span class="sla-chip ${cls}" title="${s.target.kind}截止 ${U.fmt(s.target.due)}">${prefix}${s.target.kind === '首次响应' ? '响应' : '解决'} ${left < 0 ? '超时' + U.dur(-left) : '剩' + U.dur(left)}</span>`;
  },
  detail(t) {
    const s = SLA.state(t);
    if (s.none) return '<span class="muted small">无适用策略</span>';
    const row = (label, due, at, br) => `<div class="small mt8">${label}：${at ? `${U.fmt(at)} 完成 ${br ? '<span class="sla-chip sla-breach">超时</span>' : '<span class="sla-chip sla-ok">达标</span>'}` : `截止 ${U.fmt(due)} ${br ? '<span class="sla-chip sla-breach">已超时</span>' : ''}`}</div>`;
    return `<div class="small muted">${U.esc(s.policy.name)}</div>${row('首次响应', s.frDue, t.firstReplyAt, s.frBreached)}${row('解决', s.resDue, t.solvedAt, s.resBreached)}`;
  },
  // 定时任务：自动关闭已解决工单
  tick() {
    const run = () => {
      const db = Store.db; if (!db) return;
      const days = Number(db.settings.autoCloseDays) || 0; if (!days) return;
      let n = 0;
      db.tickets.forEach(t => { if (t.status === 'solved' && t.solvedAt && Date.now() - t.solvedAt > days * 86400000) { t.status = 'closed'; t.closedAt = Date.now(); Store.sys(t.id, `已解决超过 ${days} 天，系统自动关闭`); n++; } });
      if (n) Store.save();
    };
    run(); setInterval(run, 60000);
  }
};

const Automation = (() => {
  const FIELDS = {
    subject: { label: '标题', get: t => t.subject },
    type: { label: '工单类型', get: t => t.type, options: () => Store.db.types },
    priority: { label: '优先级', get: t => t.priority, options: () => Object.entries(Store.PRIORITY).map(([value, label]) => ({ value, label })) },
    status: { label: '状态', get: t => t.status, options: () => Object.entries(Store.STATUS).map(([value, label]) => ({ value, label })) },
    channel: { label: '渠道', get: t => t.channel, options: () => Store.db.channels },
    groupId: { label: '技能组', get: t => t.groupId, options: () => Store.db.groups.map(g => ({ value: g.id, label: g.name })) },
    'customer.level': { label: '员工级别', get: t => (Store.customer(t.customerId) || {}).level, options: () => Store.db.levels },
    'customer.dept': { label: '员工部门', get: t => (Store.customer(t.customerId) || {}).dept, options: () => Store.db.depts },
    tags: { label: '标签', get: t => t.tags.join(',') }
  };
  const OPS = { is: '等于', is_not: '不等于', contains: '包含', not_contains: '不包含' };
  const ACTIONS = {
    set_status: { label: '设置状态', options: FIELDS.status.options },
    set_priority: { label: '设置优先级', options: FIELDS.priority.options },
    set_group: { label: '分配到技能组', options: FIELDS.groupId.options },
    set_assignee: { label: '分配给工程师', options: () => Store.db.agents.map(a => ({ value: a.id, label: a.name })) },
    auto_assign: { label: '组内自动分配（负载均衡）', options: null },
    assign_oncall: { label: '分配给今日值班工程师', options: null },
    set_type: { label: '设置类型', options: FIELDS.type.options },
    add_tag: { label: '添加标签', options: null },
    notify_assignee: { label: '通知受理人', options: null }
  };
  const EVENTS = { create: '工单创建时', update: '工单更新时', customer_reply: '员工回复时' };

  function match(t, c) {
    const v = String(FIELDS[c.field] ? FIELDS[c.field].get(t) || '' : ''), x = String(c.value || '');
    switch (c.op) {
      case 'is': return v === x;
      case 'is_not': return v !== x;
      case 'contains': return v.includes(x);
      case 'not_contains': return !v.includes(x);
    }
    return false;
  }
  function leastLoaded(groupId) {
    const db = Store.db;
    const members = db.agents.filter(a => !a.disabled && a.role !== 'admin' && a.groups.includes(groupId));
    const pool = members.filter(a => a.status === 'online').length ? members.filter(a => a.status === 'online') : members;
    if (!pool.length) return null;
    const load = id => db.tickets.filter(t => t.assigneeId === id && ['new', 'open', 'pending'].includes(t.status)).length;
    return pool.sort((a, b) => load(a.id) - load(b.id))[0];
  }
  function apply(t, a) {
    const desc = [];
    switch (a.type) {
      case 'set_status': t.status = a.value; desc.push('状态→' + Store.STATUS[a.value]); if (a.value === 'solved') t.solvedAt = Date.now(); break;
      case 'set_priority': t.priority = a.value; desc.push('优先级→' + Store.PRIORITY[a.value]); break;
      case 'set_group': t.groupId = a.value; desc.push('技能组→' + (Store.group(a.value) || {}).name); break;
      case 'set_type': t.type = a.value; desc.push('类型→' + a.value); break;
      case 'set_assignee': t.assigneeId = a.value; if (t.status === 'new') t.status = 'open'; Store.notify(a.value, `工单 #${t.id} 已自动分配给你`, t.id); desc.push('受理人→' + (Store.agent(a.value) || {}).name); break;
      case 'auto_assign': { const ag = leastLoaded(t.groupId); if (ag) { t.assigneeId = ag.id; if (t.status === 'new') t.status = 'open'; Store.notify(ag.id, `工单 #${t.id} 已自动分配给你`, t.id); desc.push('自动分配→' + ag.name); } break; }
      case 'assign_oncall': { const o = window.ITSM && ITSM.onDuty(t.groupId); if (o) { t.assigneeId = o.id; if (t.status === 'new') t.status = 'open'; Store.notify(o.id, `工单 #${t.id} 已分配给值班的你`, t.id); desc.push('值班分配→' + o.name); } break; }
      case 'add_tag': if (a.value && !t.tags.includes(a.value)) { t.tags.push(a.value); desc.push('标签+' + a.value); } break;
      case 'notify_assignee': if (t.assigneeId) { Store.notify(t.assigneeId, a.value || `工单 #${t.id} 触发了自动化规则`, t.id); desc.push('已通知受理人'); } break;
    }
    return desc;
  }
  let running = false;
  function run(event, t) {
    if (running) return; running = true;
    try {
      for (const r of Store.db.triggers) {
        if (!r.enabled || r.event !== event) continue;
        if (!r.conditions.every(c => match(t, c))) continue;
        const desc = r.actions.flatMap(a => apply(t, a));
        r.runs = (r.runs || 0) + 1;
        Store.sys(t.id, `触发器「${r.name}」执行：${desc.join('，') || '无变更'}`);
      }
    } finally { running = false; }
  }
  function applyMacro(t, m, textarea) {
    const c = Store.customer(t.customerId) || {}, me = Store.me() || {};
    const body = m.body.replace(/\{\{ticket\.id\}\}/g, t.id).replace(/\{\{ticket\.subject\}\}/g, t.subject).replace(/\{\{customer\.name\}\}/g, c.name || '').replace(/\{\{agent\.name\}\}/g, me.name || '');
    if (textarea) textarea.value = body;
    const status = (m.actions || []).find(a => a.type === 'set_status');
    const rest = (m.actions || []).filter(a => a.type !== 'set_status');
    if (rest.length) { const desc = rest.flatMap(a => apply(t, a)); Store.sys(t.id, `应用快捷回复「${m.name}」：${desc.join('，')}`); Store.save(); }
    if (status) { const sel = document.getElementById('reply-status'); if (sel) sel.value = status.value; }
    U.toast(`已应用快捷回复「${m.name}」`, 'ok');
    return body;
  }
  return { run, applyMacro, FIELDS, OPS, ACTIONS, EVENTS, leastLoaded };
})();
window.SLA = SLA; window.Automation = Automation;

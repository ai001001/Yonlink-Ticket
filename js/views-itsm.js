/* ITSM：变更管理、问题管理、资产 CMDB、值班排班 */
const ITSM = (() => {
  const CHG_ST = { draft: '草稿', pending: '待审批', approved: '已批准', implementing: '实施中', done: '已完成', failed: '失败已回退', rejected: '已驳回', cancelled: '已取消' };
  const CHG_CLS = { draft: 'closed', pending: 'pending', approved: 'open', implementing: 'open', done: 'solved', failed: 'new', rejected: 'new', cancelled: 'closed' };
  const PRB_ST = { investigating: '调查中', known: '已知错误', resolved: '已解决', closed: '已关闭' };
  const PRB_CLS = { investigating: 'new', known: 'pending', resolved: 'solved', closed: 'closed' };
  const db = () => Store.db;
  const me = () => Store.me();
  const name = id => id ? U.esc((Store.agent(id) || {}).name || '-') : '<span class="muted">-</span>';
  const isLeadOf = (a, gid) => a.role === 'admin' || (a.role === 'supervisor' && a.groups.includes(gid));
  const chgSt = s => `<span class="st st-${CHG_CLS[s]}">${CHG_ST[s]}</span>`;
  const prbSt = s => `<span class="st st-${PRB_CLS[s]}">${PRB_ST[s]}</span>`;
  const log = (o, text) => { o.log = o.log || []; o.log.push({ at: Date.now(), by: me().id, text }); o.updatedAt = Date.now(); };
  const asset = id => (db().assets || []).find(a => a.id === id);
  const problem = id => (db().problems || []).find(p => p.id === id);
  const change = id => (db().changes || []).find(c => c.id === id);
  const nextId = (list, prefix, w) => prefix + String(list.reduce((m, x) => Math.max(m, +x.id.split('-')[1]), 0) + 1).padStart(w, '0');

  function myApprovals() { const u = me(); if (!u || !db().changes) return []; return db().changes.filter(c => c.status === 'pending' && c.approvers.some(a => a.agentId === u.id && a.decision === 'pending')); }
  function todayDuty(gid) { return (db().oncall || []).find(o => o.date === U.ymd(Date.now()) && o.groupId === gid); }
  function onDuty(gid) { const o = todayDuty(gid); if (!o) return null; const p = Store.agent(o.primary); return p && p.status !== 'offline' ? p : (Store.agent(o.backup) || p); }

  /* ---------- 工作台卡片 ---------- */
  function dashCards(u) {
    const ap = myApprovals(), probs = (db().problems || []).filter(p => ['investigating', 'known'].includes(p.status));
    const duty = db().groups.map(g => ({ g, o: todayDuty(g.id) })).filter(x => x.o);
    return `<div class="grid g3 mb16" id="dash-itsm">
      <a class="card kpi" href="#/changes?view=approve" style="color:inherit;text-decoration:none"><div class="label">待我审批的变更</div><div class="value" id="kpi-approve" style="color:${ap.length ? 'var(--orange)' : 'inherit'}">${ap.length}</div><div class="sub">本周计划变更 ${(db().changes || []).filter(c => ['approved', 'implementing'].includes(c.status)).length} 项</div></a>
      <a class="card kpi" href="#/problems" style="color:inherit;text-decoration:none"><div class="label">未关闭问题</div><div class="value">${probs.length}</div><div class="sub">关联工单 ${probs.reduce((n, p) => n + p.ticketIds.length, 0)} 张</div></a>
      <a class="card kpi" href="#/oncall" style="color:inherit;text-decoration:none;overflow:hidden"><div class="label">今日值班</div><div class="small mt8" style="line-height:1.9">${duty.slice(0, 9).map(x => `<span class="tag">${U.esc(x.g.name.replace('组', ''))}：${name(x.o.primary)}</span>`).join('')}</div></a>
    </div>`;
  }

  /* ---------- 工单详情关联面板 ---------- */
  function ticketPanel(t) {
    const a = asset(t.assetId), p = problem(t.problemId), cs = (t.changeIds || []).map(change).filter(Boolean);
    const c = Store.customer(t.customerId) || {};
    const own = (db().assets || []).filter(x => x.ownerId === c.id);
    return `<div class="card mb16" id="itsm-panel"><div class="card-h"><h3>ITSM 关联</h3></div><div class="card-b">
      <div class="form-row"><label>关联资产</label>${a ? `<div><a href="#/assets/${a.id}">${a.id}</a> ${U.esc(a.name)} <a class="small" data-unlink="asset">解除</a></div><div class="small muted">${U.esc(a.type)} · ${U.esc(a.model)}${a.ip ? ' · ' + U.esc(a.ip) : ''}</div>` : `<div class="flex"><select id="link-asset" style="flex:1">${U.opts([...own, ...(db().assets || []).filter(x => x.ownerId !== c.id && !x.ownerId)].map(x => ({ value: x.id, label: `${x.id} ${x.name}` })), '', '选择资产…')}</select><button class="btn sm" id="btn-link-asset">关联</button></div>`}</div>
      <div class="form-row"><label>关联问题</label>${p ? `<div><a href="#/problems/${p.id}">${p.id}</a> ${prbSt(p.status)}</div><div class="small">${U.esc(p.title)}</div>${p.workaround ? `<div class="small muted mt8">临时方案：${U.esc(p.workaround)}</div>` : ''}` : `<div class="flex"><select id="link-problem" style="flex:1">${U.opts((db().problems || []).filter(x => ['investigating', 'known'].includes(x.status)).map(x => ({ value: x.id, label: `${x.id} ${x.title}` })), '', '选择问题…')}</select><button class="btn sm" id="btn-link-problem">关联</button></div><button class="btn sm mt8" id="btn-new-problem">＋ 升级为新问题</button>`}</div>
      <div class="form-row"><label>关联变更</label>${cs.map(x => `<div class="small"><a href="#/changes/${x.id}">${x.id}</a> ${U.esc(x.title)} ${chgSt(x.status)}</div>`).join('') || '<div class="small muted">无</div>'}<button class="btn sm mt8" id="btn-new-change">＋ 发起变更</button></div>
    </div></div>`;
  }
  function bindTicketPanel(el, t, rerender) {
    const q = s => el.querySelector(s);
    if (q('#btn-link-asset')) q('#btn-link-asset').onclick = () => { const v = q('#link-asset').value; if (!v) return U.toast('请选择资产', 'err'); t.assetId = v; t.fields.assetNo = v; Store.sys(t.id, `关联资产 ${v}`); Store.save(); U.toast('已关联资产', 'ok'); rerender(); };
    el.querySelectorAll('[data-unlink=asset]').forEach(a => a.onclick = () => { Store.sys(t.id, `解除关联资产 ${t.assetId}`); t.assetId = ''; t.fields.assetNo = ''; Store.save(); rerender(); });
    if (q('#btn-link-problem')) q('#btn-link-problem').onclick = () => { const p = problem(q('#link-problem').value); if (!p) return U.toast('请选择问题', 'err'); linkTicket(p, t); U.toast('已关联问题', 'ok'); rerender(); };
    if (q('#btn-new-problem')) q('#btn-new-problem').onclick = () => problemModal({ title: t.subject, groupId: t.groupId, priority: t.priority === 'urgent' ? 'high' : t.priority, description: `由工单 #${t.id} 升级：${t.subject}`, ticketIds: [] }, p => { linkTicket(p, t); location.hash = '#/problems/' + p.id; });
    q('#btn-new-change').onclick = () => changeModal({ title: '', groupId: t.groupId, ticketIds: [t.id] }, c => { (t.changeIds = t.changeIds || []).push(c.id); Store.sys(t.id, `发起变更 ${c.id}`); Store.save(); location.hash = '#/changes/' + c.id; });
  }
  function linkTicket(p, t) {
    if (!p.ticketIds.includes(t.id)) p.ticketIds.push(t.id);
    t.problemId = p.id; Store.sys(t.id, `关联问题 ${p.id}`); log(p, `关联工单 #${t.id}`); Store.save();
  }

  /* ---------- 变更 ---------- */
  function changeModal(c, done) {
    const isNew = !c.id, d = db();
    const start = c.plannedStart || (Date.now() + 86400000);
    U.modal({ title: isNew ? '新建变更申请' : '编辑变更 ' + c.id, size: 'lg',
      body: `<form id="chg-form"><div class="form-row"><label>变更标题 *</label><input name="title" id="chg-title" value="${U.esc(c.title || '')}"></div>
      <div class="form-grid">
        <div class="form-row"><label>变更类型</label><select name="type" id="chg-type">${U.opts(['标准', '普通', '紧急'], c.type || '普通')}</select></div>
        <div class="form-row"><label>风险等级</label><select name="risk" id="chg-risk">${U.opts(['低', '中', '高'], c.risk || '中')}</select></div>
        <div class="form-row"><label>实施技能组</label><select name="groupId" id="chg-group">${U.opts(db().groups.map(g => ({ value: g.id, label: g.name })), c.groupId || me().groups[0])}</select></div>
        <div class="form-row"><label>计划开始 *</label><input type="datetime-local" name="start" id="chg-start" value="${U.dtLocal(start)}"></div>
        <div class="form-row"><label>预计时长（小时）</label><input type="number" min="0.5" step="0.5" name="hours" value="${c.plannedEnd ? (c.plannedEnd - c.plannedStart) / 3600000 : 2}"></div>
        <div class="form-row"><label>业务影响</label><input name="impact" value="${U.esc(c.impact || '')}" placeholder="如：变更期间 VPN 中断 10 分钟"></div></div>
      <div class="form-row"><label>实施方案 *</label><textarea name="plan" id="chg-plan" rows="4">${U.esc(c.plan || '')}</textarea></div>
      <div class="form-row"><label>回退方案 *</label><textarea name="rollback" id="chg-rollback" rows="3">${U.esc(c.rollback || '')}</textarea></div>
      <div class="small muted" id="chg-rule"></div></form>`,
      onMount(m, close) {
        const rule = () => { const f = U.formData(m.querySelector('form')); const ids = ITSM_RULES.approvers(d, Object.assign({}, c, { type: f.type, risk: f.risk, groupId: f.groupId, requesterId: c.requesterId || me().id })); m.querySelector('#chg-rule').textContent = f.type === '标准' ? '审批规则：标准变更为预批准变更，提交后自动批准。' : `审批规则：需 ${ids.map(i => Store.agent(i).name).join('、') || '管理员'} 审批${ids.length > 1 ? '（紧急或高风险变更需组长 + 管理员 CAB 审批）' : '（技能组组长）'}。`; };
        m.querySelectorAll('select').forEach(s => s.onchange = rule); rule();
        m.querySelector('[data-ok]').onclick = () => {
          const f = U.formData(m.querySelector('form'));
          if (!f.title || !f.plan || !f.rollback || !f.start) return U.toast('请填写标题、计划开始时间、实施方案和回退方案', 'err');
          const ps = new Date(f.start).getTime(); if (isNaN(ps)) return U.toast('计划时间无效', 'err');
          const hours = Math.max(0.5, Number(f.hours) || 1);
          Object.assign(c, { title: f.title, type: f.type, risk: f.risk, groupId: f.groupId, impact: f.impact, plan: f.plan, rollback: f.rollback, plannedStart: ps, plannedEnd: ps + hours * 3600000 });
          if (isNew) { Object.assign(c, { id: nextId(d.changes, 'CHG-', 4), status: 'draft', requesterId: me().id, approvers: [], ticketIds: c.ticketIds || [], createdAt: Date.now(), log: [] }); log(c, '创建变更申请'); d.changes.push(c); }
          else log(c, '编辑变更内容');
          Store.save(); close(); U.toast(isNew ? `变更 ${c.id} 已创建` : '已保存', 'ok'); done && done(c);
        };
      } });
  }
  function chgAction(c, act, comment) {
    const u = me();
    switch (act) {
      case 'submit': {
        const ids = ITSM_RULES.approvers(db(), c);
        if (c.type === '标准' || !ids.length) { c.status = 'approved'; c.approvers = []; log(c, '提交审批：标准变更自动批准'); }
        else { c.status = 'pending'; c.approvers = ids.map(id => ({ agentId: id, decision: 'pending', comment: '', at: null })); log(c, '提交审批'); ids.forEach(id => Store.notify(id, `变更 ${c.id} 待你审批：${c.title}`)); }
        break;
      }
      case 'withdraw': c.status = 'draft'; c.approvers = []; log(c, '撤回审批'); break;
      case 'approve': case 'reject': {
        const ap = c.approvers.find(a => a.agentId === u.id && a.decision === 'pending'); if (!ap) return '你不是该变更的待审批人';
        if (act === 'reject' && !comment) return '驳回时请填写意见';
        ap.decision = act === 'approve' ? 'approved' : 'rejected'; ap.comment = comment || ''; ap.at = Date.now();
        log(c, `${act === 'approve' ? '审批通过' : '审批驳回'}${comment ? '：' + comment : ''}`); Store.audit(act === 'approve' ? '批准变更' : '驳回变更', c.id + ' ' + c.title);
        if (act === 'reject') { c.status = 'rejected'; Store.notify(c.requesterId, `变更 ${c.id} 被驳回`); }
        else if (c.approvers.every(a => a.decision === 'approved')) { c.status = 'approved'; log(c, '全部审批人已同意，变更已批准'); Store.notify(c.requesterId, `变更 ${c.id} 已批准，可按计划实施`); }
        break;
      }
      case 'start': c.status = 'implementing'; log(c, '开始实施'); break;
      case 'done': c.status = 'done'; c.result = '成功'; log(c, '实施完成，验证通过' + (comment ? '：' + comment : '')); break;
      case 'fail': if (!comment) return '请填写失败原因及回退情况'; c.status = 'failed'; c.result = '失败'; log(c, '实施失败，已执行回退：' + comment); break;
      case 'redo': c.status = 'draft'; c.approvers = []; log(c, '重新编辑'); break;
      case 'cancel': c.status = 'cancelled'; log(c, '取消变更'); break;
    }
    Store.save(); return '';
  }
  function canOperate(c) { const u = me(); return u.id === c.requesterId || isLeadOf(u, c.groupId) || u.groups.includes(c.groupId); }

  V.changes = (el, q, id) => {
    const d = db();
    if (id) return changeDetail(el, q, id);
    const view = q.view || 'all', u = me();
    let list = d.changes.slice();
    if (view === 'approve') list = myApprovals();
    if (view === 'mine') list = list.filter(c => c.requesterId === u.id);
    if (view === 'active') list = list.filter(c => ['pending', 'approved', 'implementing'].includes(c.status));
    if (q.status) list = list.filter(c => c.status === q.status);
    if (q.group) list = list.filter(c => c.groupId === q.group);
    list.sort((a, b) => b.createdAt - a.createdAt);
    const views = [['all', '全部变更'], ['approve', '待我审批'], ['active', '进行中'], ['mine', '我发起的']];
    el.innerHTML = `<div class="page-head"><h2>变更管理</h2><span class="muted">共 ${list.length} 项</span><div class="actions"><a class="btn" href="#/changes?view=calendar">变更日历</a><button class="btn primary" id="btn-new-chg">＋ 新建变更</button></div></div>
    ${view === 'calendar' ? calendar() : `<div class="card"><div class="views">${views.map(([k, l]) => `<a href="#/changes?view=${k}" class="${view === k ? 'active' : ''}">${l}${k === 'approve' ? `<span class="cnt">${myApprovals().length}</span>` : ''}</a>`).join('')}</div>
      <form class="toolbar" id="chg-filter"><input type="hidden" name="view" value="${view}"><select name="status">${U.opts(Object.entries(CHG_ST).map(([value, label]) => ({ value, label })), q.status, '全部状态')}</select><select name="group">${H.groupOpts(q.group, '全部技能组')}</select><button class="btn primary sm">筛选</button></form>
      <div class="tbl-scroll"><table class="tbl" id="chg-table"><thead><tr><th>编号</th><th>标题</th><th>类型</th><th>风险</th><th>状态</th><th>技能组</th><th>申请人</th><th>审批进度</th><th>计划时间</th></tr></thead><tbody>
      ${list.map(c => `<tr class="clickable" data-id="${c.id}"><td>${c.id}</td><td class="subject">${U.esc(c.title)}</td><td>${c.type}</td><td><span class="pr pr-${{ 低: 'low', 中: 'normal', 高: 'urgent' }[c.risk]}">${c.risk}</span></td><td>${chgSt(c.status)}</td><td>${H.groupName(c.groupId)}</td><td>${name(c.requesterId)}</td>
        <td class="small">${c.approvers.length ? c.approvers.filter(a => a.decision === 'approved').length + '/' + c.approvers.length : (c.type === '标准' ? '免审批' : '-')}</td><td class="small muted">${U.fmt(c.plannedStart)}</td></tr>`).join('')}</tbody></table></div>
      ${list.length ? '' : '<div class="empty">没有变更</div>'}</div>`}`;
    el.querySelector('#btn-new-chg').onclick = () => changeModal({}, c => location.hash = '#/changes/' + c.id);
    const f = el.querySelector('#chg-filter'); if (f) f.onsubmit = e => { e.preventDefault(); location.hash = '#/changes?' + new URLSearchParams(U.formData(e.target)); };
    el.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => location.hash = '#/changes/' + tr.dataset.id);
  };
  function calendar() {
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); const days = [];
    for (let i = -3; i < 11; i++) days.push(new Date(d0.getTime() + i * 86400000));
    const cs = db().changes.filter(c => !['draft', 'rejected', 'cancelled'].includes(c.status));
    return `<div class="card"><div class="card-h"><h3>变更日历（近两周）</h3></div><div class="card-b">${days.map(d => { const k = U.ymd(d), items = cs.filter(c => U.ymd(c.plannedStart) === k);
      return `<div class="flex" style="align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--border)"><div style="width:110px;flex-shrink:0" class="${k === U.ymd(Date.now()) ? '' : 'muted'}"><b>${d.getMonth() + 1}/${d.getDate()}</b> 周${'日一二三四五六'[d.getDay()]}</div><div style="flex:1">${items.map(c => `<div class="mb8"><a href="#/changes/${c.id}">${c.id}</a> ${U.fmt(c.plannedStart).slice(11)}–${U.fmt(c.plannedEnd).slice(11)} ${U.esc(c.title)} ${chgSt(c.status)}</div>`).join('') || '<span class="muted small">无</span>'}</div></div>`; }).join('')}</div></div>`;
  }
  function changeDetail(el, q, id) {
    const c = change(id), u = me();
    if (!c) { el.innerHTML = '<div class="empty">变更不存在</div>'; return; }
    const myAp = c.approvers.find(a => a.agentId === u.id && a.decision === 'pending') && c.status === 'pending';
    const isReq = c.requesterId === u.id, op = canOperate(c);
    const btn = (act, label, cls = '') => `<button class="btn ${cls}" data-act="${act}">${label}</button>`;
    let acts = '';
    if (c.status === 'draft' && (isReq || op)) acts = btn('edit', '编辑') + btn('cancel', '取消变更', 'danger') + btn('submit', '提交审批', 'primary');
    if (c.status === 'pending' && isReq) acts += btn('withdraw', '撤回');
    if (myAp) acts += btn('reject', '驳回', 'danger') + btn('approve', '批准', 'primary');
    if (c.status === 'approved' && op) acts = btn('start', '开始实施', 'primary');
    if (c.status === 'implementing' && op) acts = btn('fail', '失败并回退', 'danger') + btn('done', '实施完成', 'primary');
    if (c.status === 'rejected' && (isReq || op)) acts = btn('redo', '修改后重新提交', 'primary');
    el.innerHTML = `<div class="page-head wrap"><a href="#/changes" class="btn sm">← 返回</a><h2 style="font-size:18px">${c.id} ${U.esc(c.title)}</h2><span id="chg-status">${chgSt(c.status)}</span><div class="actions">${acts}</div></div>
    <div class="ticket-wrap"><div>
      <div class="card mb16"><div class="card-b">
        <div class="form-row"><label>业务影响</label>${U.esc(c.impact || '-')}</div>
        <div class="form-row"><label>实施方案</label><div style="white-space:pre-wrap">${U.esc(c.plan)}</div></div>
        <div class="form-row"><label>回退方案</label><div style="white-space:pre-wrap">${U.esc(c.rollback)}</div></div>
        ${c.ticketIds.length ? `<div class="form-row"><label>关联工单</label>${c.ticketIds.map(t => `<a href="#/tickets/${t}">#${t}</a>`).join(' ')}</div>` : ''}
      </div></div>
      <div class="card"><div class="card-h"><h3>审批与操作记录</h3></div><div class="timeline">${(c.log || []).slice().reverse().map(l => `<div class="msg system"><div class="body"><div class="text">⚙ ${U.fmt(l.at)} · <b>${name(l.by)}</b> ${U.esc(l.text)}</div></div></div>`).join('')}</div></div>
    </div><div>
      <div class="card mb16"><div class="card-h"><h3>变更信息</h3></div><div class="card-b small" style="line-height:2">
        类型：${c.type} · 风险：${c.risk}<br>技能组：${H.groupName(c.groupId)}<br>申请人：${name(c.requesterId)}<br>计划：${U.fmt(c.plannedStart)} – ${U.fmt(c.plannedEnd).slice(11)}<br>${c.result ? '结果：' + c.result : ''}</div></div>
      <div class="card"><div class="card-h"><h3>审批人</h3></div><div class="card-b" id="chg-approvers">${c.approvers.length ? c.approvers.map(a => `<div class="flex mb8">${U.avatar(Store.agent(a.agentId).name, 'sm')}<div style="flex:1">${name(a.agentId)} <span class="small muted">${U.esc(Store.agent(a.agentId).title || '')}</span>${a.comment ? `<div class="small muted">${U.esc(a.comment)}</div>` : ''}</div>${{ pending: '<span class="st st-pending">待审批</span>', approved: '<span class="st st-solved">同意</span>', rejected: '<span class="st st-new">驳回</span>' }[a.decision]}</div>`).join('') : `<span class="muted small">${c.type === '标准' ? '标准变更免审批' : '提交后按规则生成'}</span>`}</div></div>
    </div></div>`;
    const rer = () => { App.refreshNav(); changeDetail(el, q, id); };
    el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const act = b.dataset.act;
      if (act === 'edit') return changeModal(c, rer);
      const needText = { reject: '驳回意见（必填）', fail: '失败原因与回退情况（必填）', approve: '审批意见（选填）', done: '验证结果（选填）' }[act];
      const run = txt => { const err = chgAction(c, act, txt); if (err) return U.toast(err, 'err'), false; U.toast('操作成功', 'ok'); rer(); return true; };
      if (!needText) return act === 'cancel' ? U.confirm('确定取消该变更？', () => run('')) : run('');
      U.modal({ title: b.textContent, body: `<div class="form-row"><label>${needText}</label><textarea id="act-text" rows="3"></textarea></div>`, onMount(m, close) { m.querySelector('[data-ok]').onclick = () => { if (run(m.querySelector('#act-text').value.trim())) close(); }; } });
    });
  }

  /* ---------- 问题 ---------- */
  function problemModal(p, done) {
    const isNew = !p.id;
    U.modal({ title: isNew ? '新建问题' : '编辑问题 ' + p.id, size: 'lg',
      body: `<form><div class="form-row"><label>问题标题 *</label><input name="title" id="prb-title" value="${U.esc(p.title || '')}"></div>
      <div class="form-grid"><div class="form-row"><label>优先级</label><select name="priority">${H.prioOpts(p.priority || 'normal')}</select></div>
      <div class="form-row"><label>负责技能组</label><select name="groupId" id="prb-group">${U.opts(db().groups.map(g => ({ value: g.id, label: g.name })), p.groupId || me().groups[0])}</select></div>
      <div class="form-row"><label>负责人</label><select name="ownerId">${H.agentOpts(p.ownerId || me().id, '请选择')}</select></div></div>
      <div class="form-row"><label>问题描述</label><textarea name="description" rows="3">${U.esc(p.description || '')}</textarea></div>
      <div class="form-row"><label>根本原因</label><textarea name="rootCause" id="prb-cause" rows="2">${U.esc(p.rootCause || '')}</textarea></div>
      <div class="form-row"><label>临时解决方案</label><textarea name="workaround" id="prb-work" rows="2">${U.esc(p.workaround || '')}</textarea></div></form>`,
      onMount(m, close) { m.querySelector('[data-ok]').onclick = () => {
        const f = U.formData(m.querySelector('form')); if (!f.title) return U.toast('请填写标题', 'err');
        Object.assign(p, f);
        if (isNew) { Object.assign(p, { id: nextId(db().problems, 'PRB-', 3), status: 'investigating', ticketIds: p.ticketIds || [], createdAt: Date.now(), log: [] }); log(p, '创建问题'); db().problems.push(p); }
        else log(p, '更新问题信息');
        if (p.status === 'investigating' && p.rootCause) { p.status = 'known'; log(p, '已定位根本原因，标记为已知错误'); }
        Store.save(); close(); U.toast('问题已保存', 'ok'); done && done(p);
      }; } });
  }
  V.problems = (el, q, id) => {
    const d = db();
    if (id) return problemDetail(el, id);
    let list = d.problems.slice().sort((a, b) => b.updatedAt - a.updatedAt);
    if (q.status) list = list.filter(p => p.status === q.status);
    el.innerHTML = `<div class="page-head"><h2>问题管理</h2><span class="muted">找出多发故障的根本原因，避免重复发生</span><div class="actions"><button class="btn primary" id="btn-new-prb">＋ 新建问题</button></div></div>
    <div class="card"><div class="views">${[['', '全部'], ...Object.entries(PRB_ST)].map(([k, l]) => `<a href="#/problems${k ? '?status=' + k : ''}" class="${(q.status || '') === k ? 'active' : ''}">${l}<span class="cnt">${k ? d.problems.filter(p => p.status === k).length : d.problems.length}</span></a>`).join('')}</div>
    <div class="tbl-scroll"><table class="tbl" id="prb-table"><thead><tr><th>编号</th><th>标题</th><th>状态</th><th>优先级</th><th>技能组</th><th>负责人</th><th>关联工单</th><th>更新时间</th></tr></thead><tbody>
    ${list.map(p => `<tr class="clickable" data-id="${p.id}"><td>${p.id}</td><td class="subject">${U.esc(p.title)}</td><td>${prbSt(p.status)}</td><td>${H.prio(p.priority)}</td><td>${H.groupName(p.groupId)}</td><td>${name(p.ownerId)}</td><td>${p.ticketIds.length}</td><td class="small muted">${U.ago(p.updatedAt)}</td></tr>`).join('')}</tbody></table></div>
    ${list.length ? '' : '<div class="empty">没有问题记录</div>'}</div>`;
    el.querySelector('#btn-new-prb').onclick = () => problemModal({}, p => location.hash = '#/problems/' + p.id);
    el.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => location.hash = '#/problems/' + tr.dataset.id);
  };
  function problemDetail(el, id) {
    const p = problem(id); if (!p) { el.innerHTML = '<div class="empty">问题不存在</div>'; return; }
    const ts = p.ticketIds.map(Store.ticket).filter(Boolean);
    const openTs = ts.filter(t => ['new', 'open', 'pending'].includes(t.status));
    const active = ['investigating', 'known'].includes(p.status);
    el.innerHTML = `<div class="page-head wrap"><a href="#/problems" class="btn sm">← 返回</a><h2 style="font-size:18px">${p.id} ${U.esc(p.title)}</h2><span id="prb-status">${prbSt(p.status)}</span>
      <div class="actions">${active ? '<button class="btn" id="prb-edit">编辑 / 填写根因</button><button class="btn" id="prb-kb">生成知识库文章</button><button class="btn primary" id="prb-resolve">解决问题</button>' : p.status === 'resolved' ? '<button class="btn" id="prb-close">关闭问题</button>' : ''}</div></div>
    <div class="ticket-wrap"><div>
      <div class="card mb16"><div class="card-b">
        <div class="form-row"><label>问题描述</label>${U.esc(p.description || '-')}</div>
        <div class="form-row"><label>根本原因</label>${p.rootCause ? U.esc(p.rootCause) : '<span class="muted">尚未定位</span>'}</div>
        <div class="form-row"><label>临时解决方案</label>${p.workaround ? U.esc(p.workaround) : '<span class="muted">暂无</span>'}</div>
      </div></div>
      <div class="card mb16"><div class="card-h"><h3>关联工单（${ts.length}，未解决 ${openTs.length}）</h3></div><div class="tbl-scroll"><table class="tbl" id="prb-tickets"><tbody>${ts.map(t => `<tr class="clickable" data-t="${t.id}"><td>#${t.id}</td><td class="subject">${U.esc(t.subject)}</td><td>${U.esc((Store.customer(t.customerId) || {}).name)}</td><td>${H.status(t.status)}</td><td>${H.agentName(t.assigneeId)}</td></tr>`).join('')}</tbody></table></div>${ts.length ? '' : '<div class="empty">暂无</div>'}</div>
      <div class="card"><div class="card-h"><h3>处理记录</h3></div><div class="timeline">${(p.log || []).slice().reverse().map(l => `<div class="msg system"><div class="body"><div class="text">⚙ ${U.fmt(l.at)} · <b>${name(l.by)}</b> ${U.esc(l.text)}</div></div></div>`).join('')}</div></div>
    </div><div><div class="card"><div class="card-b small" style="line-height:2">优先级：${H.prio(p.priority)}<br>技能组：${H.groupName(p.groupId)}<br>负责人：${name(p.ownerId)}<br>创建：${U.fmt(p.createdAt)}<br>更新：${U.fmt(p.updatedAt)}</div></div></div></div>`;
    const rer = () => problemDetail(el, id);
    el.querySelectorAll('tr[data-t]').forEach(tr => tr.onclick = () => location.hash = '#/tickets/' + tr.dataset.t);
    const b = s => el.querySelector(s);
    if (b('#prb-edit')) b('#prb-edit').onclick = () => problemModal(p, rer);
    if (b('#prb-kb')) b('#prb-kb').onclick = () => {
      if (!p.rootCause && !p.workaround) return U.toast('请先填写根本原因或临时方案', 'err');
      const a = Store.upsert('articles', { cat: 'k4', title: p.title.replace('【多发】', '') + ' 的处理方法', body: `## 问题现象\n${p.description}\n\n## 原因\n${p.rootCause || '排查中'}\n\n## 解决方法\n${p.workaround || '-'}`, published: false, views: 0, updatedAt: Date.now() }, 'art');
      log(p, '生成知识库文章（草稿）'); Store.save(); U.toast('已生成知识库草稿', 'ok'); location.hash = '#/kb/' + a.id;
    };
    if (b('#prb-resolve')) b('#prb-resolve').onclick = () => U.modal({ title: '解决问题',
      body: `<div class="form-row"><label>最终解决方案 *</label><textarea id="prb-fix" rows="3">${U.esc(p.workaround || '')}</textarea></div><label class="flex"><input type="checkbox" id="prb-cascade" checked> 同时回复并解决 ${openTs.length} 张未解决的关联工单</label>`,
      onMount(m, close) { m.querySelector('[data-ok]').onclick = () => {
        const fix = m.querySelector('#prb-fix').value.trim(); if (!fix) return U.toast('请填写解决方案', 'err');
        p.status = 'resolved'; p.resolution = fix; log(p, '问题已解决：' + fix);
        if (m.querySelector('#prb-cascade').checked) openTs.forEach(t => Store.reply(t.id, `您好，您反馈的问题已由问题单 ${p.id} 统一处理：${fix}\n如仍有异常请直接回复本工单。`, { status: 'solved' }));
        Store.save(); close(); U.toast('问题已解决', 'ok'); App.refreshNav(); rer();
      }; } });
    if (b('#prb-close')) b('#prb-close').onclick = () => { p.status = 'closed'; log(p, '关闭问题'); Store.save(); rer(); };
  }

  /* ---------- 资产 CMDB ---------- */
  const A_ST = ['在用', '库存', '维修中', '报废'];
  V.assets = (el, q, id) => {
    const d = db();
    if (id) return assetDetail(el, id);
    const kw = (q.q || '').toLowerCase();
    const list = d.assets.filter(a => (!q.type || a.type === q.type) && (!q.status || a.status === q.status) && (!q.group || a.groupId === q.group) &&
      (!kw || [a.id, a.name, a.model, a.ip, a.location, (Store.customer(a.ownerId) || {}).name].join(' ').toLowerCase().includes(kw)));
    const st = V._assetPage = V._assetPage && V._assetQ === JSON.stringify(q) ? V._assetPage : 1; V._assetQ = JSON.stringify(q);
    const pages = Math.max(1, Math.ceil(list.length / 20)), rows = list.slice((st - 1) * 20, st * 20);
    const cnt = t => d.tickets.filter(x => x.assetId === t).length;
    el.innerHTML = `<div class="page-head"><h2>资产 CMDB</h2><span class="muted">共 ${list.length} 项</span><div class="actions"><button class="btn" id="as-export">导出 CSV</button><button class="btn primary" id="btn-new-asset">＋ 新增资产</button></div></div>
    <div class="grid g4 mb16">${d.assetTypes.filter(t => d.assets.some(a => a.type === t)).slice(0, 8).map(t => `<a class="card kpi" style="padding:12px 16px;color:inherit;text-decoration:none" href="#/assets?type=${encodeURIComponent(t)}"><div class="label">${t}</div><div class="value" style="font-size:22px">${d.assets.filter(a => a.type === t).length}</div></a>`).join('')}</div>
    <div class="card"><form class="toolbar" id="as-filter"><input name="q" value="${U.esc(q.q || '')}" placeholder="搜索编号/名称/IP/使用人"><select name="type">${U.opts(d.assetTypes, q.type, '全部类型')}</select><select name="status">${U.opts(A_ST, q.status, '全部状态')}</select><select name="group">${H.groupOpts(q.group, '全部维护组')}</select><button class="btn primary sm">筛选</button><a class="btn sm" href="#/assets">重置</a></form>
    <div class="tbl-scroll"><table class="tbl" id="asset-table"><thead><tr><th>资产编号</th><th>名称</th><th>类型</th><th>型号/配置</th><th>使用人</th><th>IP</th><th>位置</th><th>维护组</th><th>状态</th><th>工单</th></tr></thead><tbody>
    ${rows.map(a => `<tr class="clickable" data-id="${a.id}"><td>${a.id}</td><td>${U.esc(a.name)}</td><td>${a.type}</td><td class="small">${U.esc(a.model)}</td><td>${a.ownerId ? U.esc((Store.customer(a.ownerId) || {}).name) : '<span class="muted">公共</span>'}</td><td class="small">${U.esc(a.ip || '-')}</td><td class="small">${U.esc(a.location)}</td><td>${H.groupName(a.groupId)}</td><td><span class="st st-${{ 在用: 'solved', 库存: 'closed', 维修中: 'pending', 报废: 'new' }[a.status]}">${a.status}</span></td><td>${cnt(a.id)}</td></tr>`).join('')}</tbody></table></div>
    ${list.length ? '' : '<div class="empty">没有资产</div>'}
    <div class="pager"><span class="muted small">第 ${st} / ${pages} 页</span><button class="btn sm" id="as-prev" ${st <= 1 ? 'disabled' : ''}>上一页</button><button class="btn sm" id="as-next" ${st >= pages ? 'disabled' : ''}>下一页</button></div></div>`;
    el.querySelector('#as-filter').onsubmit = e => { e.preventDefault(); location.hash = '#/assets?' + new URLSearchParams(U.formData(e.target)); };
    el.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => location.hash = '#/assets/' + tr.dataset.id);
    el.querySelector('#as-prev').onclick = () => { V._assetPage--; V.assets(el, q); };
    el.querySelector('#as-next').onclick = () => { V._assetPage++; V.assets(el, q); };
    el.querySelector('#btn-new-asset').onclick = () => assetModal({}, a => location.hash = '#/assets/' + a.id);
    el.querySelector('#as-export').onclick = () => { U.downloadCSV(`资产清单_${U.ymd(Date.now())}.csv`, [['资产编号', '名称', '类型', '型号', '使用人', '部门', 'IP', '位置', '维护组', '状态', '购置日期', '保修到期'], ...list.map(a => [a.id, a.name, a.type, a.model, (Store.customer(a.ownerId) || {}).name || '', a.dept, a.ip, a.location, (Store.group(a.groupId) || {}).name, a.status, U.ymd(a.purchasedAt), U.ymd(a.warrantyEnd)])]); U.toast('已导出', 'ok'); };
  };
  function assetModal(a, done) {
    const isNew = !a.id, d = db();
    U.modal({ title: isNew ? '新增资产' : '编辑资产 ' + a.id, size: 'lg',
      body: `<form><div class="form-grid"><div class="form-row"><label>名称 *</label><input name="name" id="as-name" value="${U.esc(a.name || '')}"></div>
      <div class="form-row"><label>类型</label><select name="type" id="as-type">${U.opts(d.assetTypes, a.type || '笔记本')}</select></div>
      <div class="form-row"><label>型号/配置</label><input name="model" value="${U.esc(a.model || '')}"></div>
      <div class="form-row"><label>状态</label><select name="status" id="as-status">${U.opts(A_ST, a.status || '在用')}</select></div>
      <div class="form-row"><label>使用人</label><select name="ownerId" id="as-owner">${U.opts(d.customers.map(c => ({ value: c.id, label: `${c.name}（${c.dept}）` })), a.ownerId || '', '公共资产')}</select></div>
      <div class="form-row"><label>维护技能组</label><select name="groupId">${U.opts(db().groups.map(g => ({ value: g.id, label: g.name })), a.groupId || 'g1')}</select></div>
      <div class="form-row"><label>IP 地址</label><input name="ip" id="as-ip" value="${U.esc(a.ip || '')}"></div>
      <div class="form-row"><label>位置</label><input name="location" value="${U.esc(a.location || '')}"></div>
      <div class="form-row"><label>保修到期</label><input type="date" name="warranty" value="${a.warrantyEnd ? U.ymd(a.warrantyEnd) : ''}"></div></div>
      <div class="form-row"><label>备注</label><textarea name="note" rows="2">${U.esc(a.note || '')}</textarea></div></form>`,
      onMount(m, close) { m.querySelector('[data-ok]').onclick = () => {
        const f = U.formData(m.querySelector('form'));
        if (!f.name) return U.toast('请填写名称', 'err');
        if (f.ip && !/^(\d{1,3})(\.\d{1,3}){3}$/.test(f.ip)) return U.toast('IP 地址格式不正确', 'err');
        if (f.ip && d.assets.some(x => x.ip === f.ip && x.id !== a.id)) return U.toast('IP 地址已被其他资产占用', 'err');
        const old = isNew ? null : JSON.stringify({ s: a.status, o: a.ownerId });
        f.warrantyEnd = f.warranty ? new Date(f.warranty).getTime() : (a.warrantyEnd || null); delete f.warranty;
        f.dept = f.ownerId ? (Store.customer(f.ownerId) || {}).dept : '';
        Object.assign(a, f);
        if (isNew) { a.id = nextId(d.assets, 'AS-', 4); a.purchasedAt = Date.now(); a.history = []; d.assets.push(a); }
        (a.history = a.history || []).push({ at: Date.now(), by: me().id, text: isNew ? '新增资产' : (old !== JSON.stringify({ s: a.status, o: a.ownerId }) ? `变更状态/使用人：${a.status} / ${(Store.customer(a.ownerId) || {}).name || '公共'}` : '编辑资产信息') });
        Store.save(); close(); U.toast('资产已保存', 'ok'); done && done(a);
      }; } });
  }
  function assetDetail(el, id) {
    const a = asset(id); if (!a) { el.innerHTML = '<div class="empty">资产不存在</div>'; return; }
    const ts = db().tickets.filter(t => t.assetId === a.id).sort((x, y) => y.createdAt - x.createdAt);
    const ow = Store.customer(a.ownerId);
    el.innerHTML = `<div class="page-head wrap"><a href="#/assets" class="btn sm">← 返回</a><h2 style="font-size:18px">${a.id} ${U.esc(a.name)}</h2><span class="tag">${a.status}</span><div class="actions"><button class="btn" id="as-edit">编辑</button></div></div>
    <div class="ticket-wrap" style="grid-template-columns:320px 1fr"><div class="card"><div class="card-b small" style="line-height:2.1">
      类型：${a.type}<br>型号/配置：${U.esc(a.model)}<br>使用人：${ow ? `<a href="#/customers/${ow.id}">${U.esc(ow.name)}</a>（${U.esc(ow.dept)}）` : '公共资产'}<br>IP：${U.esc(a.ip || '-')}<br>位置：${U.esc(a.location || '-')}<br>维护组：${H.groupName(a.groupId)}<br>购置：${U.ymd(a.purchasedAt)}<br>保修到期：${a.warrantyEnd ? U.ymd(a.warrantyEnd) + (a.warrantyEnd < Date.now() ? ' <span class="sla-chip sla-breach">已过保</span>' : '') : '-'}<br>备注：${U.esc(a.note || '-')}</div></div>
      <div><div class="card mb16"><div class="card-h"><h3>相关工单（${ts.length}）</h3></div><div class="tbl-scroll"><table class="tbl" id="asset-tickets"><tbody>${ts.map(t => `<tr class="clickable" data-t="${t.id}"><td>#${t.id}</td><td class="subject">${U.esc(t.subject)}</td><td>${H.status(t.status)}</td><td class="small muted">${U.fmt(t.createdAt)}</td></tr>`).join('')}</tbody></table></div>${ts.length ? '' : '<div class="empty">暂无工单</div>'}</div>
      <div class="card"><div class="card-h"><h3>变更历史</h3></div><div class="card-b small">${(a.history || []).slice().reverse().map(h => `<div class="mb8">${U.fmt(h.at)} · ${name(h.by)} · ${U.esc(h.text)}</div>`).join('') || '<span class="muted">暂无</span>'}</div></div></div></div>`;
    el.querySelector('#as-edit').onclick = () => assetModal(a, () => assetDetail(el, id));
    el.querySelectorAll('tr[data-t]').forEach(tr => tr.onclick = () => location.hash = '#/tickets/' + tr.dataset.t);
  }

  /* ---------- 值班排班 ---------- */
  V.oncall = (el, q) => {
    const d = db(), u = me();
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const start = q.start ? new Date(q.start + 'T00:00:00') : new Date(today.getTime() - ((today.getDay() + 6) % 7) * 86400000);
    const days = [...Array(7)].map((_, i) => new Date(start.getTime() + i * 86400000));
    const shift = n => U.ymd(new Date(start.getTime() + n * 86400000));
    const cell = (g, day) => (d.oncall || []).find(o => o.groupId === g.id && o.date === U.ymd(day));
    el.innerHTML = `<div class="page-head wrap"><h2>值班排班</h2><span class="muted">${U.ymd(days[0])} 至 ${U.ymd(days[6])}</span><div class="actions"><a class="btn sm" href="#/oncall?start=${shift(-7)}">← 上周</a><a class="btn sm" href="#/oncall">本周</a><a class="btn sm" href="#/oncall?start=${shift(7)}">下周 →</a></div></div>
    <div class="card"><div class="tbl-scroll"><table class="tbl" id="oncall-table"><thead><tr><th>技能组</th>${days.map(x => `<th style="${U.ymd(x) === U.ymd(today) ? 'color:var(--primary)' : ''}">${x.getMonth() + 1}/${x.getDate()} 周${'日一二三四五六'[x.getDay()]}</th>`).join('')}</tr></thead><tbody>
    ${d.groups.map(g => `<tr><td><b>${U.esc(g.name)}</b></td>${days.map(x => { const o = cell(g, x), can = isLeadOf(u, g.id); return `<td class="${can ? 'clickable' : ''}" data-g="${g.id}" data-d="${U.ymd(x)}" style="${U.ymd(x) === U.ymd(today) ? 'background:var(--primary-l)' : ''}">${o ? `<div>${name(o.primary)}</div><div class="small muted">备：${o.backup ? name(o.backup) : '-'}</div>` : '<span class="muted small">未排班</span>'}</td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div><div class="card-b small muted">组长可点击单元格调整本组排班；管理员可调整全部。触发器动作「分配给今日值班工程师」会使用这里的排班（主值班离线时自动转给备班）。</div></div>`;
    el.querySelectorAll('td[data-g]').forEach(td => td.onclick = () => {
      const g = Store.group(td.dataset.g); if (!isLeadOf(u, g.id)) return U.toast('只有本组组长或管理员可以调整排班', 'err');
      const o = cell(g, new Date(td.dataset.d + 'T00:00:00')) || {};
      const ms = d.agents.filter(a => a.groups.includes(g.id) && a.role !== 'admin' && !a.disabled).map(a => ({ value: a.id, label: `${a.name}（${a.title}）` }));
      U.modal({ title: `${g.name} · ${td.dataset.d} 值班`, body: `<div class="form-row"><label>主值班 *</label><select id="oc-primary">${U.opts(ms, o.primary, '请选择')}</select></div><div class="form-row"><label>备班</label><select id="oc-backup">${U.opts(ms, o.backup, '无')}</select></div>`,
        onMount(m, close) { m.querySelector('[data-ok]').onclick = () => {
          const p = m.querySelector('#oc-primary').value, b = m.querySelector('#oc-backup').value;
          if (!p) return U.toast('请选择主值班', 'err'); if (p === b) return U.toast('主值班与备班不能是同一人', 'err');
          d.oncall = d.oncall.filter(x => !(x.groupId === g.id && x.date === td.dataset.d)); d.oncall.push({ date: td.dataset.d, groupId: g.id, primary: p, backup: b });
          Store.notify(p, `你被安排在 ${td.dataset.d} ${g.name}值班`); Store.save(); close(); U.toast('排班已更新', 'ok'); V.oncall(el, q);
        }; } });
    });
  };

  return { dashCards, ticketPanel, bindTicketPanel, myApprovals, onDuty, chgAction, CHG_ST };
})();
window.ITSM = ITSM;

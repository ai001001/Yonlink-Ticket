/* 第二阶段视图：报表、知识库、设置（SLA/触发器/快捷回复/字段/系统）、员工门户 */

/* ================= 数据报表 ================= */
V.reports = (el, q) => {
  const db = Store.db, days = Number(q.days || 30);
  const from = Date.now() - days * 86400000;
  const ts = db.tickets.filter(t => !t.mergedInto && !t.deleted && t.createdAt >= from);
  const solved = ts.filter(t => t.solvedAt);
  const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  const frt = avg(ts.filter(t => t.firstReplyAt).map(t => t.firstReplyAt - t.createdAt));
  const art = avg(solved.map(t => t.solvedAt - t.createdAt));
  const slaT = ts.filter(t => SLA.policy(t) && (t.solvedAt || ['solved', 'closed'].includes(t.status)));
  const slaRate = slaT.length ? Math.round(slaT.filter(t => !SLA.state(t).breached).length / slaT.length * 100) : 0;
  const rated = ts.filter(t => t.rating);
  const csat = rated.length ? Math.round(rated.filter(t => t.rating.score >= 4).length / rated.length * 100) : 0;
  const group = (key, labels) => { const m = {}; ts.forEach(t => { const k = labels ? labels[t[key]] : t[key]; m[k] = (m[k] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const hbars = rows => { const mx = Math.max(1, ...rows.map(r => r[1])); return rows.map(([l, n]) => `<div class="hbar"><div class="lbl" title="${U.esc(l)}">${U.esc(l)}</div><div class="track"><i style="width:${n / mx * 100}%"></i></div><div class="num">${n}</div></div>`).join('') || '<div class="empty">无数据</div>'; };
  // 每日趋势
  const buckets = Math.min(days, 30), step = days / buckets;
  const trend = [];
  for (let i = buckets - 1; i >= 0; i--) {
    const e = Date.now() - i * step * 86400000, s = e - step * 86400000, d = new Date(e);
    trend.push({ l: `${d.getMonth() + 1}/${d.getDate()}`, c: ts.filter(t => t.createdAt >= s && t.createdAt < e).length, s: db.tickets.filter(t => t.solvedAt >= s && t.solvedAt < e).length });
  }
  const tmax = Math.max(1, ...trend.map(x => Math.max(x.c, x.s)));
  const agents = db.agents.map(a => {
    const mine = ts.filter(t => t.assigneeId === a.id), sv = mine.filter(t => t.solvedAt), rt = mine.filter(t => t.rating);
    return { a, total: mine.length, solved: sv.length, open: mine.filter(t => ['new', 'open', 'pending'].includes(t.status)).length,
      frt: avg(mine.filter(t => t.firstReplyAt).map(t => t.firstReplyAt - t.createdAt)), art: avg(sv.map(t => t.solvedAt - t.createdAt)),
      csat: rt.length ? Math.round(rt.filter(t => t.rating.score >= 4).length / rt.length * 100) : null, rated: rt.length };
  }).filter(x => x.total).sort((a, b) => b.solved - a.solved);
  const dist = [5, 4, 3, 2, 1].map(s => ['★'.repeat(s), rated.filter(t => t.rating.score === s).length]);
  el.innerHTML = `
  <div class="page-head"><h2>数据报表</h2><div class="actions">
    <select id="rep-days">${U.opts([{ value: 7, label: '近 7 天' }, { value: 30, label: '近 30 天' }, { value: 90, label: '近 90 天' }], days)}</select>
    <button class="btn" id="rep-export">导出工程师绩效</button></div></div>
  <div class="grid g4 mb16" id="rep-kpis">
    <div class="card kpi"><div class="label">新建工单</div><div class="value" id="rep-created">${ts.length}</div><div class="sub">已解决 ${solved.length} · 解决率 ${ts.length ? Math.round(solved.length / ts.length * 100) : 0}%</div></div>
    <div class="card kpi"><div class="label">平均首次响应</div><div class="value">${frt ? U.dur(frt) : '-'}</div><div class="sub">平均解决时长 ${art ? U.dur(art) : '-'}</div></div>
    <div class="card kpi"><div class="label">SLA 达标率</div><div class="value" style="color:${slaRate >= 80 ? 'var(--green)' : 'var(--orange)'}">${slaRate}%</div><div class="sub">统计已解决工单 ${slaT.length} 张</div></div>
    <div class="card kpi"><div class="label">员工满意度</div><div class="value">${csat}%</div><div class="sub">共 ${rated.length} 条评价 · 4 星及以上为满意</div></div>
  </div>
  <div class="card mb16"><div class="card-h"><h3>工单趋势</h3><span class="muted small" style="margin-left:auto">■ 新建 <span style="color:var(--green)">■ 解决</span></span></div><div class="card-b">
    <div class="bars" style="height:200px">${trend.map(d => `<div class="bar"><b>${d.c || ''}</b><div style="display:flex;gap:2px;align-items:flex-end;height:160px;width:100%;justify-content:center"><i style="height:${d.c / tmax * 100}%"></i><i style="height:${d.s / tmax * 100}%;background:var(--green)"></i></div><span>${d.l}</span></div>`).join('')}</div></div></div>
  <div class="card mb16"><div class="card-h"><h3>技能组工单量</h3></div><div class="card-b" id="rep-groups">${hbars(group('groupId', Object.fromEntries(db.groups.map(g => [g.id, g.name]))))}</div></div>
  <div class="grid g3 mb16">
    <div class="card"><div class="card-h"><h3>渠道分布</h3></div><div class="card-b">${hbars(group('channel'))}</div></div>
    <div class="card"><div class="card-h"><h3>类型分布</h3></div><div class="card-b">${hbars(group('type'))}</div></div>
    <div class="card"><div class="card-h"><h3>满意度评分分布</h3></div><div class="card-b">${hbars(dist)}</div></div>
  </div>
  <div class="card"><div class="card-h"><h3>工程师绩效</h3></div>
    <table class="tbl" id="agent-perf"><thead><tr><th>工程师</th><th>职级</th><th>技能组</th><th>受理工单</th><th>已解决</th><th>未解决</th><th>平均首次响应</th><th>平均解决时长</th><th>满意度</th></tr></thead><tbody>
    ${agents.map(x => `<tr><td><div class="flex">${U.avatar(x.a.name, 'sm')}${U.esc(x.a.name)}</div></td><td>${U.esc(x.a.title || '')}</td><td class="small">${x.a.role === 'admin' ? '全部' : x.a.groups.map(g => U.esc((Store.group(g) || {}).name)).join('、')}</td><td>${x.total}</td><td>${x.solved}</td><td>${x.open}</td><td>${x.frt ? U.dur(x.frt) : '-'}</td><td>${x.art ? U.dur(x.art) : '-'}</td><td>${x.csat == null ? '-' : x.csat + '%（' + x.rated + '）'}</td></tr>`).join('')}
    </tbody></table></div>`;
  el.querySelector('#rep-days').onchange = e => location.hash = '#/reports?days=' + e.target.value;
  el.querySelector('#rep-export').onclick = () => { U.downloadCSV(`工程师绩效_近${days}天.csv`, [['工程师', '职级', '受理工单', '已解决', '未解决', '平均首次响应(分钟)', '平均解决时长(分钟)', '满意度%'], ...agents.map(x => [x.a.name, x.a.title || '', x.total, x.solved, x.open, Math.round(x.frt / 60000), Math.round(x.art / 60000), x.csat == null ? '' : x.csat])]); U.toast('已导出', 'ok'); };
};

/* ================= 知识库 ================= */
const KB = {
  pick(cb) {
    const arts = Store.db.articles.filter(a => a.published);
    U.modal({ title: '插入知识库文章', footer: false,
      body: `<input id="kb-pick-q" placeholder="搜索文章" style="width:100%;margin-bottom:10px"><div id="kb-pick-list"></div>`,
      onMount(m, close) {
        const draw = () => { const kw = m.querySelector('#kb-pick-q').value.trim(); m.querySelector('#kb-pick-list').innerHTML = arts.filter(a => !kw || a.title.includes(kw) || a.body.includes(kw)).map(a => `<div class="flex between" style="padding:8px 0;border-bottom:1px solid var(--border)"><span>${U.esc(a.title)}</span><button class="btn sm" data-pick="${a.id}">插入</button></div>`).join('') || '<div class="empty">无匹配文章</div>'; m.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { cb(arts.find(a => a.id === b.dataset.pick)); close(); }); };
        m.querySelector('#kb-pick-q').oninput = draw; draw();
      } });
  }
};
window.KB = KB;
V.kb = (el, q, id) => {
  const db = Store.db;
  if (id === 'new' || (id && q.edit)) return V.kbEdit(el, id === 'new' ? null : db.articles.find(a => a.id === id));
  if (id) {
    const a = db.articles.find(x => x.id === id); if (!a) { el.innerHTML = '<div class="empty">文章不存在</div>'; return; }
    el.innerHTML = `<div class="page-head"><a href="#/kb" class="btn sm">← 返回</a><h2>${U.esc(a.title)}</h2>${a.published ? '<span class="st st-solved">已发布</span>' : '<span class="st st-closed">草稿</span>'}
      <div class="actions"><a class="btn" href="#/kb/${a.id}?edit=1">编辑</a><button class="btn danger" id="kb-del">删除</button></div></div>
      <div class="card"><div class="card-b kb-art">${U.md(a.body)}</div><div class="card-b muted small" style="border-top:1px solid var(--border)">分类：${U.esc((db.kbCategories.find(c => c.id === a.cat) || {}).name)} · 浏览 ${a.views} 次 · 更新于 ${U.fmt(a.updatedAt)}</div></div>`;
    el.querySelector('#kb-del').onclick = () => U.confirm('确定删除该文章？', () => { Store.remove('articles', a.id); U.toast('已删除', 'ok'); location.hash = '#/kb'; });
    return;
  }
  const kw = q.q || '', cat = q.cat || '';
  const list = db.articles.filter(a => (!cat || a.cat === cat) && (!kw || a.title.includes(kw) || a.body.includes(kw)));
  el.innerHTML = `<div class="page-head"><h2>知识库</h2><span class="muted">共 ${db.articles.length} 篇</span><div class="actions"><button class="btn" id="kb-cat">管理分类</button><a class="btn primary" href="#/kb/new" id="kb-new">＋ 新建文章</a></div></div>
    <div class="ticket-wrap" style="grid-template-columns:220px 1fr">
      <div class="card"><div class="card-b"><div class="nav" style="padding:0">
        <a href="#/kb" class="btn link" style="display:block;${!cat ? 'font-weight:600' : ''}">全部文章 (${db.articles.length})</a>
        ${db.kbCategories.map(c => `<a href="#/kb?cat=${c.id}" class="btn link" style="display:block;${cat === c.id ? 'font-weight:600' : ''}">${U.esc(c.name)} (${db.articles.filter(a => a.cat === c.id).length})</a>`).join('')}</div></div></div>
      <div class="card"><form class="toolbar" id="kb-search"><input name="q" value="${U.esc(kw)}" placeholder="搜索文章标题或内容" style="width:280px"><button class="btn primary sm">搜索</button></form>
        <table class="tbl" id="kb-table"><thead><tr><th>标题</th><th>分类</th><th>状态</th><th>浏览</th><th>更新时间</th></tr></thead><tbody>
        ${list.map(a => `<tr class="clickable" data-id="${a.id}"><td><b>${U.esc(a.title)}</b></td><td>${U.esc((db.kbCategories.find(c => c.id === a.cat) || {}).name)}</td><td>${a.published ? '<span class="st st-solved">已发布</span>' : '<span class="st st-closed">草稿</span>'}</td><td>${a.views}</td><td class="muted small">${U.fmt(a.updatedAt)}</td></tr>`).join('')}
        </tbody></table>${list.length ? '' : '<div class="empty">没有文章</div>'}</div></div>`;
  el.querySelector('#kb-search').onsubmit = e => { e.preventDefault(); location.hash = '#/kb?' + new URLSearchParams({ q: e.target.q.value, cat }); };
  el.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => location.hash = '#/kb/' + tr.dataset.id);
  el.querySelector('#kb-cat').onclick = () => U.modal({ title: '管理分类',
    body: `<div id="cat-list">${db.kbCategories.map(c => `<div class="flex mb8"><input data-cid="${c.id}" value="${U.esc(c.name)}" style="flex:1"></div>`).join('')}</div><div class="flex"><input id="cat-new" placeholder="新分类名称" style="flex:1"></div>`,
    onMount(m, close) { m.querySelector('[data-ok]').onclick = () => { m.querySelectorAll('[data-cid]').forEach(i => { const c = db.kbCategories.find(x => x.id === i.dataset.cid); if (i.value.trim()) c.name = i.value.trim(); }); const n = m.querySelector('#cat-new').value.trim(); if (n) db.kbCategories.push({ id: U.uid('k'), name: n }); Store.save(); close(); V.kb(el, q); }; } });
};
V.kbEdit = (el, a) => {
  const db = Store.db; a = a || { title: '', body: '', cat: db.kbCategories[0].id, published: true, views: 0 };
  el.innerHTML = `<div class="page-head"><a href="#/kb" class="btn sm">← 返回</a><h2>${a.id ? '编辑文章' : '新建文章'}</h2></div>
    <div class="card"><div class="card-b"><form id="kb-form">
      <div class="form-row"><label>标题 *</label><input name="title" id="kb-title" value="${U.esc(a.title)}"></div>
      <div class="form-grid"><div class="form-row"><label>分类</label><select name="cat">${U.opts(db.kbCategories.map(c => ({ value: c.id, label: c.name })), a.cat)}</select></div>
      <div class="form-row"><label>发布到员工门户</label><label class="switch"><input type="checkbox" name="published" id="kb-pub" ${a.published ? 'checked' : ''}><span></span></label></div></div>
      <div class="form-row"><label>正文（支持简易 Markdown：# 标题、**加粗**、- 列表、1. 编号）</label><textarea name="body" id="kb-body" rows="14">${U.esc(a.body)}</textarea></div>
      <button class="btn primary" id="kb-save">保存</button></form></div></div>`;
  el.querySelector('#kb-form').onsubmit = e => {
    e.preventDefault(); const d = U.formData(e.target);
    if (!d.title || !d.body) return U.toast('请填写标题和正文', 'err');
    const saved = Store.upsert('articles', Object.assign(a, d, { updatedAt: Date.now() }), 'art');
    U.toast('文章已保存', 'ok'); location.hash = '#/kb/' + saved.id;
  };
};

/* ================= 设置 ================= */
V.settings = (el, q, sub) => {
  const map = { sla: V.setSLA, triggers: V.setTriggers, macros: V.setMacros, fields: V.setFields, general: V.setGeneral, audit: V.setAudit, catalog: V.setCatalog };
  (map[sub] || V.setGeneral)(el, q);
};
V.setSLA = el => {
  const db = Store.db;
  const active = db.tickets.filter(t => !t.mergedInto);
  el.innerHTML = `<div class="page-head"><h2>SLA 策略</h2><span class="muted">按优先级设定首次响应与解决时效目标（分钟）</span></div>
    <div class="card"><table class="tbl" id="sla-table"><thead><tr><th>策略名称</th><th>适用优先级</th><th>计时方式</th><th>首次响应目标</th><th>解决目标</th><th>达标率</th><th>启用</th><th></th></tr></thead><tbody>
    ${db.slaPolicies.map(p => { const ts = active.filter(t => t.priority === p.priority && ['solved', 'closed'].includes(t.status)); const ok = ts.filter(t => !SLA.state(t).breached).length;
      return `<tr data-id="${p.id}"><td><input data-k="name" value="${U.esc(p.name)}"></td><td>${H.prio(p.priority)}</td><td><select data-k="calendar">${U.opts([{ value: '24x7', label: '7×24 小时' }, { value: 'business', label: '工作时间' }], p.calendar || '24x7')}</select></td><td><input data-k="firstResponse" type="number" min="1" value="${p.firstResponse}" style="width:90px"> 分钟</td><td><input data-k="resolve" type="number" min="1" value="${p.resolve}" style="width:90px"> 分钟</td>
      <td>${ts.length ? Math.round(ok / ts.length * 100) + '%' : '-'}</td><td><label class="switch"><input type="checkbox" data-k="enabled" ${p.enabled ? 'checked' : ''}><span></span></label></td><td class="muted small">${U.dur(p.firstResponse * 60000)} / ${U.dur(p.resolve * 60000)}</td></tr>`; }).join('')}
    </tbody></table><div class="card-b"><button class="btn primary" id="sla-save">保存 SLA 策略</button></div></div>`;
  el.querySelector('#sla-save').onclick = () => {
    for (const tr of el.querySelectorAll('tr[data-id]')) {
      const p = db.slaPolicies.find(x => x.id === tr.dataset.id);
      const fr = +tr.querySelector('[data-k=firstResponse]').value, rs = +tr.querySelector('[data-k=resolve]').value;
      if (!(fr > 0 && rs > 0) || fr > rs) return U.toast(`「${p.name}」时效无效：需大于 0 且响应时效不大于解决时效`, 'err');
      Object.assign(p, { name: tr.querySelector('[data-k=name]').value, firstResponse: fr, resolve: rs, enabled: tr.querySelector('[data-k=enabled]').checked, calendar: tr.querySelector('[data-k=calendar]').value });
    }
    Store.audit('修改 SLA 策略'); Store.save(); U.toast('SLA 策略已保存', 'ok'); V.setSLA(el);
  };
};
V.setTriggers = el => {
  const db = Store.db, A = Automation;
  el.innerHTML = `<div class="page-head"><h2>触发器</h2><span class="muted">满足条件时自动执行动作，按顺序执行</span><div class="actions"><button class="btn primary" id="trg-new">＋ 新建触发器</button></div></div>
    <div class="card"><table class="tbl" id="trg-table"><thead><tr><th>名称</th><th>触发时机</th><th>条件</th><th>动作</th><th>执行次数</th><th>启用</th><th></th></tr></thead><tbody>
    ${db.triggers.map(r => `<tr data-id="${r.id}"><td><b>${U.esc(r.name)}</b></td><td>${A.EVENTS[r.event]}</td>
      <td class="small">${r.conditions.map(c => `${A.FIELDS[c.field].label} ${A.OPS[c.op]} “${U.esc(label(c.field, c.value))}”`).join('<br>')}</td>
      <td class="small">${r.actions.map(a => A.ACTIONS[a.type].label + (a.value ? `：${U.esc(alabel(a))}` : '')).join('<br>')}</td>
      <td>${r.runs || 0}</td><td><label class="switch"><input type="checkbox" class="trg-toggle" ${r.enabled ? 'checked' : ''}><span></span></label></td>
      <td><button class="btn sm link trg-edit">编辑</button><button class="btn sm link danger trg-del">删除</button></td></tr>`).join('')}
    </tbody></table></div>`;
  function label(field, v) { const f = A.FIELDS[field]; if (!f.options) return v; const o = f.options().find(x => (x.value || x) === v); return o ? (o.label || o) : v; }
  function alabel(a) { const o = A.ACTIONS[a.type].options; if (!o) return a.value; const x = o().find(y => (y.value || y) === a.value); return x ? (x.label || x) : a.value; }
  el.querySelectorAll('.trg-toggle').forEach(c => c.onchange = () => { const r = db.triggers.find(x => x.id === c.closest('tr').dataset.id); r.enabled = c.checked; Store.audit(r.enabled ? '启用触发器' : '停用触发器', r.name); Store.save(); U.toast(r.enabled ? '已启用' : '已停用', 'ok'); });
  el.querySelectorAll('.trg-del').forEach(b => b.onclick = () => U.confirm('确定删除该触发器？', () => { Store.remove('triggers', b.closest('tr').dataset.id); V.setTriggers(el); }));
  el.querySelectorAll('.trg-edit').forEach(b => b.onclick = () => edit(db.triggers.find(x => x.id === b.closest('tr').dataset.id)));
  el.querySelector('#trg-new').onclick = () => edit();
  function valInput(opts, v, cls) { return opts ? `<select class="${cls}">${U.opts(opts(), v)}</select>` : `<input class="${cls}" value="${U.esc(v || '')}" placeholder="值">`; }
  function condRow(c = { field: 'subject', op: 'contains', value: '' }) { return `<div class="cond-row"><select class="c-field">${U.opts(Object.entries(A.FIELDS).map(([value, f]) => ({ value, label: f.label })), c.field)}</select><select class="c-op">${U.opts(Object.entries(A.OPS).map(([value, label]) => ({ value, label })), c.op)}</select>${valInput(A.FIELDS[c.field].options, c.value, 'c-val')}<button type="button" class="btn sm link danger rm">删除</button></div>`; }
  function actRow(a = { type: 'add_tag', value: '' }) { return `<div class="cond-row"><select class="a-type">${U.opts(Object.entries(A.ACTIONS).map(([value, x]) => ({ value, label: x.label })), a.type)}</select>${A.ACTIONS[a.type].options || !['auto_assign', 'assign_oncall'].includes(a.type) ? valInput(A.ACTIONS[a.type].options, a.value, 'a-val') : '<input class="a-val" disabled placeholder="无需填写">'}<button type="button" class="btn sm link danger rm">删除</button></div>`; }
  function edit(r) {
    r = r || { name: '', event: 'create', enabled: true, conditions: [{ field: 'subject', op: 'contains', value: '' }], actions: [{ type: 'add_tag', value: '' }], runs: 0 };
    U.modal({ title: r.id ? '编辑触发器' : '新建触发器', size: 'lg',
      body: `<div class="form-row"><label>名称 *</label><input id="trg-name" value="${U.esc(r.name)}"></div>
        <div class="form-row"><label>触发时机</label><select id="trg-event">${U.opts(Object.entries(A.EVENTS).map(([value, label]) => ({ value, label })), r.event)}</select></div>
        <div class="form-row"><label>满足以下全部条件</label><div id="conds">${r.conditions.map(condRow).join('')}</div><button type="button" class="btn sm" id="add-cond">＋ 添加条件</button></div>
        <div class="form-row"><label>执行以下动作</label><div id="acts">${r.actions.map(actRow).join('')}</div><button type="button" class="btn sm" id="add-act">＋ 添加动作</button></div>`,
      onMount(m, close) {
        const bind = () => {
          m.querySelectorAll('.rm').forEach(b => b.onclick = () => b.parentElement.remove());
          m.querySelectorAll('.c-field').forEach(s => s.onchange = () => { s.parentElement.outerHTML = condRow({ field: s.value, op: 'is', value: '' }); bind(); });
          m.querySelectorAll('.a-type').forEach(s => s.onchange = () => { s.parentElement.outerHTML = actRow({ type: s.value, value: '' }); bind(); });
        };
        bind();
        m.querySelector('#add-cond').onclick = () => { m.querySelector('#conds').insertAdjacentHTML('beforeend', condRow()); bind(); };
        m.querySelector('#add-act').onclick = () => { m.querySelector('#acts').insertAdjacentHTML('beforeend', actRow()); bind(); };
        m.querySelector('[data-ok]').onclick = () => {
          const name = m.querySelector('#trg-name').value.trim();
          const conditions = [...m.querySelectorAll('#conds .cond-row')].map(row => ({ field: row.querySelector('.c-field').value, op: row.querySelector('.c-op').value, value: row.querySelector('.c-val').value.trim() }));
          const actions = [...m.querySelectorAll('#acts .cond-row')].map(row => ({ type: row.querySelector('.a-type').value, value: row.querySelector('.a-val').value.trim() }));
          if (!name) return U.toast('请填写名称', 'err');
          if (!conditions.length || conditions.some(c => !c.value)) return U.toast('请至少设置一个完整条件', 'err');
          if (!actions.length) return U.toast('请至少设置一个动作', 'err');
          Store.audit(r.id ? '编辑触发器' : '新建触发器', name); Store.upsert('triggers', Object.assign(r, { name, event: m.querySelector('#trg-event').value, conditions, actions }), 'r');
          close(); U.toast('触发器已保存', 'ok'); V.setTriggers(el);
        };
      } });
  }
};
V.setMacros = el => {
  const db = Store.db, A = Automation;
  el.innerHTML = `<div class="page-head"><h2>快捷回复</h2><span class="muted">支持变量 {{ticket.id}} {{ticket.subject}} {{customer.name}} {{agent.name}}</span><div class="actions"><button class="btn primary" id="mac-new">＋ 新建快捷回复</button></div></div>
    <div class="card"><table class="tbl" id="mac-table"><thead><tr><th>名称</th><th>回复内容</th><th>附带动作</th><th></th></tr></thead><tbody>
    ${db.macros.map(m => `<tr data-id="${m.id}"><td><b>${U.esc(m.name)}</b></td><td class="small" style="max-width:420px;white-space:pre-wrap">${U.esc(m.body)}</td><td class="small">${(m.actions || []).map(a => A.ACTIONS[a.type].label + '：' + U.esc(a.type === 'set_status' ? Store.STATUS[a.value] : a.type === 'set_group' ? (Store.group(a.value) || {}).name : a.value)).join('<br>') || '-'}</td>
      <td><button class="btn sm link mac-edit">编辑</button><button class="btn sm link danger mac-del">删除</button></td></tr>`).join('')}</tbody></table></div>`;
  const edit = (m = { name: '', body: '', actions: [] }) => {
    const st = (m.actions.find(a => a.type === 'set_status') || {}).value || '', tag = (m.actions.find(a => a.type === 'add_tag') || {}).value || '', gp = (m.actions.find(a => a.type === 'set_group') || {}).value || '';
    U.modal({ title: m.id ? '编辑快捷回复' : '新建快捷回复',
      body: `<div class="form-row"><label>名称 *</label><input id="mac-name" value="${U.esc(m.name)}"></div><div class="form-row"><label>回复内容 *</label><textarea id="mac-body" rows="6">${U.esc(m.body)}</textarea></div>
        <div class="form-grid"><div class="form-row"><label>设置状态</label><select id="mac-status">${U.opts([{ value: '', label: '不修改' }, { value: 'open', label: '处理中' }, { value: 'pending', label: '待回复' }, { value: 'solved', label: '已解决' }], st)}</select></div>
        <div class="form-row"><label>转技能组</label><select id="mac-group">${H.groupOpts(gp, '不修改')}</select></div><div class="form-row"><label>添加标签</label><input id="mac-tag" value="${U.esc(tag)}"></div></div>`,
      onMount(w, close) { w.querySelector('[data-ok]').onclick = () => {
        const name = w.querySelector('#mac-name').value.trim(), body = w.querySelector('#mac-body').value.trim();
        if (!name || !body) return U.toast('请填写名称和内容', 'err');
        const actions = []; const s = w.querySelector('#mac-status').value, g = w.querySelector('#mac-group').value, t = w.querySelector('#mac-tag').value.trim();
        if (s) actions.push({ type: 'set_status', value: s }); if (g) actions.push({ type: 'set_group', value: g }); if (t) actions.push({ type: 'add_tag', value: t });
        Store.upsert('macros', Object.assign(m, { name, body, actions }), 'm'); close(); U.toast('快捷回复已保存', 'ok'); V.setMacros(el);
      }; } });
  };
  el.querySelector('#mac-new').onclick = () => edit();
  el.querySelectorAll('.mac-edit').forEach(b => b.onclick = () => edit(db.macros.find(x => x.id === b.closest('tr').dataset.id)));
  el.querySelectorAll('.mac-del').forEach(b => b.onclick = () => U.confirm('确定删除？', () => { Store.remove('macros', b.closest('tr').dataset.id); V.setMacros(el); }));
};
V.setFields = el => {
  const db = Store.db;
  el.innerHTML = `<div class="page-head"><h2>工单字段</h2></div>
    <div class="card mb16"><div class="card-h"><h3>自定义字段</h3><button class="btn sm primary" id="cf-new" style="margin-left:auto">＋ 新增字段</button></div>
    <table class="tbl" id="cf-table"><thead><tr><th>字段名称</th><th>标识</th><th>类型</th><th>选项</th><th>必填</th><th></th></tr></thead><tbody>
    ${db.customFields.map(f => `<tr data-key="${f.key}"><td>${U.esc(f.label)}</td><td class="muted">${f.key}</td><td>${f.type === 'select' ? '下拉选择' : '文本'}</td><td class="small">${U.esc((f.options || []).join('、')) || '-'}</td><td><label class="switch"><input type="checkbox" class="cf-req" ${f.required ? 'checked' : ''}><span></span></label></td><td><button class="btn sm link danger cf-del">删除</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="grid g2"><div class="card"><div class="card-h"><h3>工单类型</h3></div><div class="card-b"><textarea id="types-ta" rows="6">${U.esc(db.types.join('\n'))}</textarea><div class="muted small mt8">每行一个</div></div></div>
      <div class="card"><div class="card-h"><h3>常用标签</h3></div><div class="card-b"><textarea id="tags-ta" rows="6">${U.esc(db.tagPool.join('\n'))}</textarea><div class="muted small mt8">每行一个</div></div></div></div>
    <div class="mt16"><button class="btn primary" id="fields-save">保存类型与标签</button></div>`;
  el.querySelectorAll('.cf-req').forEach(c => c.onchange = () => { db.customFields.find(f => f.key === c.closest('tr').dataset.key).required = c.checked; Store.save(); U.toast('已更新', 'ok'); });
  el.querySelectorAll('.cf-del').forEach(b => b.onclick = () => U.confirm('删除字段不会清除已有工单中的数据，确定删除？', () => { db.customFields = db.customFields.filter(f => f.key !== b.closest('tr').dataset.key); Store.save(); V.setFields(el); }));
  el.querySelector('#fields-save').onclick = () => {
    const types = el.querySelector('#types-ta').value.split('\n').map(s => s.trim()).filter(Boolean);
    if (!types.length) return U.toast('至少保留一个工单类型', 'err');
    db.types = [...new Set(types)]; db.tagPool = [...new Set(el.querySelector('#tags-ta').value.split('\n').map(s => s.trim()).filter(Boolean))];
    Store.save(); U.toast('已保存', 'ok');
  };
  el.querySelector('#cf-new').onclick = () => U.modal({ title: '新增自定义字段',
    body: `<div class="form-row"><label>字段名称 *</label><input id="cf-label"></div><div class="form-row"><label>类型</label><select id="cf-type"><option value="text">文本</option><option value="select">下拉选择</option></select></div><div class="form-row"><label>选项（下拉类型，每行一个）</label><textarea id="cf-opts" rows="4"></textarea></div>`,
    onMount(m, close) { m.querySelector('[data-ok]').onclick = () => {
      const label = m.querySelector('#cf-label').value.trim(), type = m.querySelector('#cf-type').value, options = m.querySelector('#cf-opts').value.split('\n').map(s => s.trim()).filter(Boolean);
      if (!label) return U.toast('请填写字段名称', 'err'); if (type === 'select' && !options.length) return U.toast('请填写选项', 'err');
      db.customFields.push({ key: 'cf' + Date.now().toString(36), label, type, options, required: false }); Store.save(); close(); U.toast('字段已添加', 'ok'); V.setFields(el);
    }; } });
};
V.setGeneral = el => {
  const db = Store.db, s = db.settings;
  el.innerHTML = `<div class="page-head"><h2>系统设置</h2></div>
    <div class="card mb16"><div class="card-b"><form id="gen-form" style="max-width:560px">
      <div class="form-row"><label>公司名称</label><input name="companyName" value="${U.esc(s.companyName)}"></div>
      <div class="form-row"><label>员工门户标题</label><input name="portalTitle" id="gen-portal-title" value="${U.esc(s.portalTitle)}"></div>
      <div class="form-row"><label>已解决工单自动关闭（天，0 为不自动关闭）</label><input name="autoCloseDays" type="number" min="0" value="${s.autoCloseDays}"></div>
      <div class="form-row"><label>登录页测试账号点击填充（演示环境使用；生产环境请关闭）</label><label class="switch"><input type="checkbox" name="demoQuickLogin" id="gen-quick" ${s.demoQuickLogin !== false ? 'checked' : ''}><span></span></label></div>
      <div class="form-grid"><div class="form-row"><label>密码有效期（天）</label><input name="pwdExpireDays" type="number" min="0" value="${s.pwdExpireDays || 90}"></div>
      <div class="form-row"><label>连续失败锁定次数</label><input name="maxLoginFails" type="number" min="3" max="10" value="${s.maxLoginFails || 5}"></div></div>
      <div class="form-row"><label>工单解决后邀请员工评价满意度</label><label class="switch"><input type="checkbox" name="csatEnabled" ${s.csatEnabled ? 'checked' : ''}><span></span></label></div>
      <button class="btn primary" id="gen-save">保存设置</button></form></div></div>
    <div class="card"><div class="card-h"><h3>数据管理</h3></div><div class="card-b flex wrap">
      <button class="btn" id="data-export">导出全部数据 (JSON)</button>
      <label class="btn">导入数据<input type="file" id="data-import" accept=".json" hidden></label>
      <button class="btn danger" id="data-reset">重置为演示数据</button>
      <span class="muted small">演示版数据保存在当前浏览器的 localStorage 中</span></div></div>`;
  el.querySelector('#gen-form').onsubmit = e => { e.preventDefault(); const d = U.formData(e.target); d.autoCloseDays = Math.max(0, Number(d.autoCloseDays) || 0); d.pwdExpireDays = Math.max(0, Number(d.pwdExpireDays) || 0); d.maxLoginFails = Math.min(10, Math.max(3, Number(d.maxLoginFails) || 5)); const before = JSON.stringify(s); Object.assign(s, d); Store.audit('修改系统设置', Object.keys(d).filter(k => JSON.parse(before)[k] !== s[k]).join('、') || '无变化'); Store.save(); U.toast('设置已保存', 'ok'); };
  el.querySelector('#data-export').onclick = () => { Store.audit('导出全部数据'); Store.save(); U.saveBlob(`yonlink-ticket-backup-${U.fmt(Date.now(), false)}.json`, new Blob([JSON.stringify(db, null, 1)], { type: 'application/json' })); };
  el.querySelector('#data-import').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(txt => { try { const d = JSON.parse(txt); if (!d.tickets || !d.agents) throw new Error('格式不正确'); localStorage.setItem('yonlink-ticket-db', txt); Store.load(); Store.audit('导入数据', f.name); Store.save(); U.toast('导入成功', 'ok'); App.rebuild(); } catch (err) { U.toast('导入失败：' + err.message, 'err'); } }); };
  el.querySelector('#data-reset').onclick = () => U.confirm('将清除所有改动并恢复演示数据，确定继续？', () => { Store.reset(); Store.audit('重置演示数据', '', ''); U.toast('已重置', 'ok'); App.rebuild(); });
};

/* ================= 员工自助门户 ================= */
V.portal = (parts, q) => {
  const db = Store.db, s = db.settings, app = document.getElementById('app');
  const [p0, p1] = parts;
  const shell = inner => `<div style="min-height:100vh;background:var(--bg)"><div style="background:var(--card);border-bottom:1px solid var(--border)"><div class="portal portal-top flex" style="padding:14px 20px"><div class="brand" style="color:var(--text);padding:0;border:0"><div class="logo" style="color:#fff">Y</div>${U.esc(s.portalTitle)}</div><span style="flex:1"></span><a href="#/portal">首页</a><a href="#/portal/kb">帮助中心</a><a href="#/portal/catalog">服务目录</a><a href="#/portal/new">提交工单</a><a href="#/portal/my">我的工单</a><a id="pt-lang" class="small" data-noi18n onclick="I18n.toggle()">🌐 ${I18n.label()}</a><a href="#/login" class="muted small">工程师登录</a></div></div>${inner}<div class="muted small" style="text-align:center;padding:30px">© ${new Date().getFullYear()} ${U.esc(s.companyName)} · Powered by Yonlink-Ticket</div></div>`;
  const pub = db.articles.filter(a => a.published);
  document.querySelector('#app').innerHTML = '';
  const portalEmail = () => sessionStorage.getItem('yl-portal-email') || '';

  if (!p0) {
    app.innerHTML = shell(`<div class="portal-head"><h1>您好，有什么可以帮您？</h1><p style="opacity:.85">搜索帮助文章，或提交工单联系我们的工程师团队</p><form id="pt-search"><input name="q" placeholder="输入问题关键词，如：VPN、打印机、密码…" id="pt-q"></form></div>
      <div class="portal"><div class="grid g3 mb16">
        <a class="card kpi" href="#/portal/catalog" style="color:inherit"><div class="value" style="font-size:22px">▦ 服务目录</div><div class="sub">申请电脑、软件、VPN、权限等标准服务</div></a>
        <a class="card kpi" href="#/portal/new" style="color:inherit"><div class="value" style="font-size:22px">📝 提交工单</div><div class="sub">描述您的问题，我们会尽快回复</div></a>
        <a class="card kpi" href="#/portal/my" style="color:inherit"><div class="value" style="font-size:22px">🔎 查询工单</div><div class="sub">查看处理进度、补充信息、评价服务</div></a>
        <a class="card kpi" href="#/portal/kb" style="color:inherit"><div class="value" style="font-size:22px">📚 帮助中心</div><div class="sub">${pub.length} 篇常见问题与使用指南</div></a></div>
      <div class="card"><div class="card-h"><h3>热门文章</h3></div><div class="card-b">${pub.sort((a, b) => b.views - a.views).slice(0, 5).map(a => `<div class="mb8"><a href="#/portal/kb/${a.id}">${U.esc(a.title)}</a> <span class="muted small">${a.views} 次浏览</span></div>`).join('')}</div></div></div>`);
    app.querySelector('#pt-search').onsubmit = e => { e.preventDefault(); location.hash = '#/portal/kb?q=' + encodeURIComponent(e.target.q.value); };
    return;
  }
  if (p0 === 'catalog' && window.Catalog) { Catalog.portal(app, shell, p1, portalEmail()); return; }
  if (p0 === 'kb') {
    if (p1) {
      const a = pub.find(x => x.id === p1);
      if (!a) { app.innerHTML = shell('<div class="portal"><div class="empty">文章不存在或未发布</div></div>'); return; }
      a.views++; Store.save();
      app.innerHTML = shell(`<div class="portal"><a href="#/portal/kb">← 返回帮助中心</a><div class="card mt16"><div class="card-b kb-art"><h1 style="font-size:22px">${U.esc(a.title)}</h1><div class="muted small">更新于 ${U.fmt(a.updatedAt, false)} · ${a.views} 次浏览</div>${U.md(a.body)}</div>
        <div class="card-b" style="border-top:1px solid var(--border)">没有解决您的问题？<a href="#/portal/new">提交工单</a></div></div></div>`);
      return;
    }
    const kw = q.q || '';
    const list = pub.filter(a => !kw || a.title.includes(kw) || a.body.includes(kw));
    app.innerHTML = shell(`<div class="portal"><h2 class="mb16">帮助中心</h2><form id="pt-kbs" class="flex mb16"><input name="q" value="${U.esc(kw)}" placeholder="搜索文章" style="flex:1"><button class="btn primary">搜索</button></form>
      ${db.kbCategories.map(c => { const xs = list.filter(a => a.cat === c.id); return xs.length ? `<div class="card mb16"><div class="card-h"><h3>${U.esc(c.name)}</h3></div><div class="card-b">${xs.map(a => `<div class="mb8"><a href="#/portal/kb/${a.id}" class="pt-art">${U.esc(a.title)}</a></div>`).join('')}</div></div>` : ''; }).join('') || '<div class="empty">没有找到相关文章，<a href="#/portal/new">提交工单</a></div>'}</div>`);
    app.querySelector('#pt-kbs').onsubmit = e => { e.preventDefault(); location.hash = '#/portal/kb?q=' + encodeURIComponent(e.target.q.value); };
    return;
  }
  if (p0 === 'new') {
    app.innerHTML = shell(`<div class="portal"><h2 class="mb16">提交工单</h2><div class="card"><div class="card-b"><form id="pt-form">
      <div class="form-grid"><div class="form-row"><label>您的姓名 <span class="req">*</span></label><input name="name" id="pt-name"></div><div class="form-row"><label>邮箱 <span class="req">*</span></label><input name="email" id="pt-email" value="${U.esc(portalEmail())}"></div>
      <div class="form-row"><label>电话/分机</label><input name="phone"></div><div class="form-row"><label>所属部门 <span class="req">*</span></label><select name="dept" id="pt-dept">${U.opts(db.depts, '', '请选择部门')}</select></div>
      <div class="form-row"><label>问题类型</label><select name="type">${U.opts(db.types, db.types[0])}</select></div>
      ${db.customFields.filter(f => f.type === 'select').map(cf => `<div class="form-row"><label>${U.esc(cf.label)}</label><select name="cf_${cf.key}">${U.opts(cf.options, '', '请选择')}</select></div>`).join('')}</div>
      <div class="form-row"><label>标题 <span class="req">*</span></label><input name="subject" id="pt-subject"></div>
      <div class="form-row"><label>问题描述 <span class="req">*</span></label><textarea name="description" id="pt-desc" rows="6"></textarea></div>
      <div id="pt-suggest"></div><button class="btn primary" id="pt-submit">提交</button></form></div></div></div>`);
    const sub = app.querySelector('#pt-subject');
    sub.oninput = () => { const kw = sub.value.trim(); const hits = kw.length >= 2 ? pub.filter(a => a.title.includes(kw) || kw.split('').filter(ch => a.title.includes(ch)).length >= Math.min(3, kw.length)).slice(0, 3) : [];
      app.querySelector('#pt-suggest').innerHTML = hits.length ? `<div class="card-b mb16" style="background:var(--primary-l);border-radius:6px">这些文章或许能帮到您：${hits.map(a => `<div><a href="#/portal/kb/${a.id}" target="_blank">${U.esc(a.title)}</a></div>`).join('')}</div>` : ''; };
    app.querySelector('#pt-form').onsubmit = e => {
      e.preventDefault(); const d = U.formData(e.target);
      if (!d.name || !d.email || !d.dept || !d.subject || !d.description) return U.toast('请填写必填项', 'err');
      if (!/@yonlink\.com$/i.test(d.email)) return U.toast('请使用公司邮箱（@yonlink.com）', 'err');
      if (!/^\S+@\S+\.\S+$/.test(d.email)) return U.toast('邮箱格式不正确', 'err');
      let c = db.customers.find(x => x.email.toLowerCase() === d.email.toLowerCase());
      if (!c) c = Store.upsert('customers', { name: d.name, email: d.email, phone: d.phone, dept: d.dept || '未填写部门', level: '普通员工', tags: ['门户注册'], note: '通过员工门户注册', createdAt: Date.now() }, 'c');
      const fields = {}; db.customFields.forEach(cf => fields[cf.key] = d['cf_' + cf.key] || '');
      const t = Store.createTicket({ customerId: c.id, subject: d.subject, description: d.description, type: d.type, channel: '网页表单', fields });
      sessionStorage.setItem('yl-portal-email', c.email);
      app.querySelector('.portal').innerHTML = `<div class="card"><div class="card-b" style="text-align:center;padding:50px"><div style="font-size:40px">✅</div><h2 class="mt16">提交成功</h2><p>您的工单号为 <b id="pt-ticket-no">#${t.id}</b>，我们会尽快处理并通过邮件 ${U.esc(c.email)} 通知您。</p><a class="btn primary" href="#/portal/t/${t.id}">查看工单</a></div></div>`;
    };
    return;
  }
  if (p0 === 'my') {
    const email = q.email || portalEmail();
    const c = email && db.customers.find(x => x.email.toLowerCase() === email.toLowerCase());
    if (c) sessionStorage.setItem('yl-portal-email', c.email);
    const ts = c ? db.tickets.filter(t => t.customerId === c.id && !t.mergedInto && !t.deleted).sort((a, b) => b.createdAt - a.createdAt) : [];
    const pstat = st => ({ new: '待受理', open: '处理中', pending: '待您回复', solved: '已解决', closed: '已关闭' })[st];
    app.innerHTML = shell(`<div class="portal"><h2 class="mb16">我的工单</h2><form id="pt-my" class="flex mb16"><input name="email" value="${U.esc(email)}" placeholder="输入提交工单时使用的邮箱" style="flex:1" id="pt-my-email"><button class="btn primary">查询</button></form>
      ${email && !c ? '<div class="empty">未找到该邮箱对应的工单</div>' : ''}
      ${c ? `<div class="card"><table class="tbl" id="pt-my-table"><thead><tr><th>工单号</th><th>标题</th><th>状态</th><th>提交时间</th><th>最近更新</th></tr></thead><tbody>${ts.map(t => `<tr class="clickable" data-id="${t.id}"><td>#${t.id}</td><td>${U.esc(t.subject)}</td><td><span class="st st-${t.status}">${pstat(t.status)}</span></td><td class="small muted">${U.fmt(t.createdAt)}</td><td class="small muted">${U.ago(t.updatedAt)}</td></tr>`).join('')}</tbody></table>${ts.length ? '' : '<div class="empty">暂无工单</div>'}</div>` : ''}</div>`);
    app.querySelector('#pt-my').onsubmit = e => { e.preventDefault(); location.hash = '#/portal/my?email=' + encodeURIComponent(e.target.email.value.trim()); };
    app.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => location.hash = '#/portal/t/' + tr.dataset.id);
    return;
  }
  if (p0 === 't') {
    const t = Store.ticket(p1), c = t && Store.customer(t.customerId);
    if (!t || !c || c.email.toLowerCase() !== portalEmail().toLowerCase()) { app.innerHTML = shell(`<div class="portal"><div class="empty">无权查看该工单，请先在 <a href="#/portal/my">我的工单</a> 中输入您的邮箱</div></div>`); return; }
    const msgs = Store.messagesOf(t.id).filter(m => !m.internal);
    const canRate = s.csatEnabled && ['solved', 'closed'].includes(t.status) && !t.rating;
    app.innerHTML = shell(`<div class="portal"><a href="#/portal/my">← 我的工单</a>
      <div class="flex mt16 mb16"><h2>#${t.id} ${U.esc(t.subject)}</h2><span class="st st-${t.status}" id="pt-status">${Store.STATUS[t.status]}</span></div>
      <div class="card mb16"><div class="timeline">${msgs.map(m => { const isAgent = m.authorType === 'agent'; const name = isAgent ? '工程师 ' + (Store.agent(m.authorId) || {}).name : c.name;
        return `<div class="msg">${U.avatar(name)}<div class="body"><div class="meta"><b>${U.esc(name)}</b> · ${U.fmt(m.createdAt)}</div><div class="text">${U.esc(m.body)}</div>${window.Attach ? Attach.render(m.attachments) : ''}</div></div>`; }).join('')}</div>
      ${t.status !== 'closed' ? `<div class="composer"><textarea id="pt-reply" rows="3" placeholder="补充信息或回复工程师…"></textarea><div class="flex mt8">${window.Attach ? Attach.input('pt-files') : ''}<span style="flex:1"></span>${t.status === 'solved' ? '<button class="btn" id="pt-confirm">确认已解决并关闭</button>' : ''}<button class="btn primary" id="pt-send">发送</button></div></div>` : ''}</div>
      ${canRate ? `<div class="card" id="pt-rate-card"><div class="card-h"><h3>请为本次服务评分</h3></div><div class="card-b"><div id="pt-stars" style="font-size:30px;cursor:pointer;color:#f5a623">${[1, 2, 3, 4, 5].map(i => `<span data-s="${i}">☆</span>`).join('')}</div><textarea id="pt-rate-comment" rows="2" placeholder="说说您的感受（选填）" class="mt8"></textarea><button class="btn primary mt8" id="pt-rate">提交评价</button></div></div>` : ''}
      ${t.rating ? `<div class="card"><div class="card-b">您的评价：<span class="stars">${'★'.repeat(t.rating.score)}${'☆'.repeat(5 - t.rating.score)}</span> ${U.esc(t.rating.comment || '')}</div></div>` : ''}</div>`);
    const send = app.querySelector('#pt-send');
    const ptFiles = window.Attach ? Attach.bind(app, 'pt-files') : () => Promise.resolve([]);
    if (send) send.onclick = async () => { const v = app.querySelector('#pt-reply').value.trim(); let files; try { files = await ptFiles(); } catch (err) { return U.toast(err.message, 'err'); } if (!v && !files.length) return U.toast('请输入内容', 'err'); Store.customerReply(t.id, v || '（附件）'); if (files.length) { const ms = Store.messagesOf(t.id).filter(m => m.authorType === 'customer'); ms[ms.length - 1].attachments = files; Store.save(); } U.toast('已发送', 'ok'); App.render(); };
    const cf = app.querySelector('#pt-confirm');
    if (cf) cf.onclick = () => { Store.updateTicket(t.id, { status: 'closed' }, { by: '员工 ' + c.name, noAuto: true }); U.toast('工单已关闭，感谢您的反馈', 'ok'); App.render(); };
    if (canRate) {
      let score = 0; const stars = app.querySelectorAll('#pt-stars span');
      stars.forEach(sp => sp.onclick = () => { score = +sp.dataset.s; stars.forEach(x => x.textContent = +x.dataset.s <= score ? '★' : '☆'); });
      app.querySelector('#pt-rate').onclick = () => {
        if (!score) return U.toast('请选择评分', 'err');
        t.rating = { score, comment: app.querySelector('#pt-rate-comment').value.trim(), at: Date.now() };
        Store.sys(t.id, `员工评价：${score} 星 ${t.rating.comment}`);
        if (score <= 2) Store.notify(t.assigneeId, `工单 #${t.id} 收到 ${score} 星差评，请关注`, t.id);
        Store.save(); U.toast('感谢您的评价！', 'ok'); App.render();
      };
    }
    return;
  }
  app.innerHTML = shell('<div class="portal"><div class="empty">页面不存在</div></div>');
};

/* 第四阶段：服务目录与审批、附件、@提及、审计日志 */

/* ---------- 附件 ---------- */
const Attach = {
  MAX: 1024 * 1024, // 单个文件 1MB（演示版保存在浏览器本地）
  ACCEPT: '.png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.log,.csv,.docx,.xlsx,.zip',
  input(id) { return `<label class="btn sm" title="单个文件不超过 1MB">📎 附件<input type="file" id="${id}" multiple accept="${Attach.ACCEPT}" hidden></label><span class="small muted" id="${id}-list"></span>`; },
  bind(root, id) {
    const inp = root.querySelector('#' + id); if (!inp) return () => Promise.resolve([]);
    const list = root.querySelector('#' + id + '-list');
    inp.onchange = () => { list.textContent = [...inp.files].map(f => `${f.name}（${Attach.size(f.size)}）`).join('，'); };
    return () => Attach.read(inp.files);
  },
  size(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB'; },
  read(files) {
    const arr = [...(files || [])];
    const bad = arr.find(f => f.size > Attach.MAX); if (bad) return Promise.reject(new Error(`「${bad.name}」超过 1MB`));
    const okExt = Attach.ACCEPT.split(',');
    const badType = arr.find(f => !okExt.some(e => f.name.toLowerCase().endsWith(e))); if (badType) return Promise.reject(new Error(`不支持的文件类型：${badType.name}`));
    return Promise.all(arr.map(f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res({ name: f.name, size: f.size, type: f.type, data: r.result }); r.onerror = () => rej(new Error('读取失败：' + f.name)); r.readAsDataURL(f); })));
  },
  render(list) {
    if (!list || !list.length) return '';
    return `<div class="attach-list">${list.map(a => /^image\//.test(a.type) && /^data:image\//.test(a.data)
      ? `<a href="${a.data}" download="${U.esc(a.name)}" class="attach-img" title="${U.esc(a.name)}"><img src="${a.data}" alt="${U.esc(a.name)}"></a>`
      : `<a href="${/^data:/.test(a.data) ? a.data : '#'}" download="${U.esc(a.name)}" class="attach-file">📄 ${U.esc(a.name)} <span class="muted">${Attach.size(a.size)}</span></a>`).join('')}</div>`;
  }
};

/* ---------- @提及 ---------- */
const Mention = {
  select() { return `<select id="mention-sel" style="padding:4px 8px">${U.opts(Store.db.agents.filter(a => !a.disabled).map(a => ({ value: a.name, label: `@${a.name}（${(Store.group(a.groups[0]) || {}).name || ''}）` })), '', '@提及同事…')}</select>`; },
  parse(text) { const names = new Set((text.match(/@([一-龥A-Za-z0-9_]{2,10})/g) || []).map(x => x.slice(1))); return Store.db.agents.filter(a => names.has(a.name)); },
  highlight(html) { const names = Store.db.agents.map(a => a.name).sort((a, b) => b.length - a.length); if (!names.length) return html; return html.replace(new RegExp('@(' + names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'g'), '<span class="mention">@$1</span>'); },
  notify(t, text, internal) {
    const me = Store.me();
    Mention.parse(text).filter(a => a.id !== me.id).forEach(a => {
      Store.notify(a.id, `${me.name} 在工单 #${t.id} 的${internal ? '内部备注' : '回复'}中提到了你`, t.id);
      t.followers = t.followers || []; if (!t.followers.includes(a.id)) t.followers.push(a.id);
    });
  }
};

/* ---------- 服务目录 ---------- */
const Catalog = (() => {
  const db = () => Store.db;
  const item = id => (db().catalog || []).find(c => c.id === id);
  const parseFields = txt => txt.split('\n').map(l => l.trim()).filter(Boolean).map((l, i) => { const [label, type = 'text', opts = '', req = ''] = l.split('|').map(x => x.trim()); return { key: 'f' + (i + 1), label, type: ['text', 'textarea', 'select', 'date'].includes(type) ? type : 'text', options: opts ? opts.split(/[,，]/).map(x => x.trim()).filter(Boolean) : [], required: req === '必填' }; });
  const fieldsText = fs => fs.map(f => [f.label, f.type, f.options.join(','), f.required ? '必填' : ''].join('|')).join('\n');
  const approver = c => { const lead = db().agents.find(a => a.groups.includes(c.groupId) && a.role === 'supervisor' && !a.disabled); return lead || db().agents.find(a => a.role === 'admin'); };

  function fieldHtml(f) {
    const n = `name="${f.key}" data-label="${U.esc(f.label)}"`;
    const input = f.type === 'textarea' ? `<textarea ${n} rows="3"></textarea>` : f.type === 'select' ? `<select ${n}>${U.opts(f.options, '', '请选择')}</select>` : `<input ${n} type="${f.type === 'date' ? 'date' : 'text'}">`;
    return `<div class="form-row"><label>${U.esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}</label>${input}</div>`;
  }

  // 员工门户：服务目录
  function portal(app, shell, id, email) {
    const items = (db().catalog || []).filter(c => c.enabled);
    if (!id) {
      app.innerHTML = shell(`<div class="portal"><h2 class="mb16">服务目录</h2><p class="muted mb16">选择需要的 IT 服务，填写申请表单；标注「需审批」的服务由对应技能组组长审批后处理。</p>
        <div class="grid g3" id="catalog-grid">${items.map(c => `<a class="card kpi" href="#/portal/catalog/${c.id}" style="color:inherit;text-decoration:none"><div style="font-size:26px">${c.icon || '▦'}</div><div class="value" style="font-size:17px">${U.esc(c.name)}</div><div class="sub">${U.esc(c.desc)}</div><div class="mt8 small">${H.groupName(c.groupId)}${c.needApproval ? ' · <span class="st st-pending">需审批</span>' : ''} · 承诺 ${c.slaHours} 小时内完成</div></a>`).join('')}</div></div>`);
      return;
    }
    const c = item(id);
    if (!c || !c.enabled) { app.innerHTML = shell('<div class="portal"><div class="empty">服务不存在或已下线</div></div>'); return; }
    app.innerHTML = shell(`<div class="portal"><a href="#/portal/catalog">← 服务目录</a><h2 class="mt16 mb8">${c.icon || ''} ${U.esc(c.name)}</h2><p class="muted mb16">${U.esc(c.desc)}${c.needApproval ? `（需 ${U.esc(approver(c).name)} 审批）` : ''}</p>
      <div class="card"><div class="card-b"><form id="cat-form">
        <div class="form-grid"><div class="form-row"><label>申请人姓名 <span class="req">*</span></label><input name="_name" id="cat-name"></div><div class="form-row"><label>公司邮箱 <span class="req">*</span></label><input name="_email" id="cat-email" value="${U.esc(email || '')}"></div>
        <div class="form-row"><label>所属部门 <span class="req">*</span></label><select name="_dept" id="cat-dept">${U.opts(db().depts, '', '请选择部门')}</select></div><div class="form-row"><label>电话/分机</label><input name="_phone"></div></div>
        ${c.fields.map(fieldHtml).join('')}
        <div class="form-row"><label>补充说明</label><textarea name="_note" rows="3"></textarea></div>
        <div class="form-row">${Attach.input('cat-files')}</div>
        <button class="btn primary" id="cat-submit">提交申请</button></form></div></div></div>`);
    const getFiles = Attach.bind(app, 'cat-files');
    app.querySelector('#cat-form').onsubmit = async e => {
      e.preventDefault(); const d = U.formData(e.target);
      if (!d._name || !d._email || !d._dept) return U.toast('请填写申请人信息', 'err');
      if (!/^[^@\s]+@yonlink\.com$/i.test(d._email)) return U.toast('请使用公司邮箱（@yonlink.com）', 'err');
      for (const f of c.fields) if (f.required && !d[f.key]) return U.toast(`请填写「${f.label}」`, 'err');
      let files; try { files = await getFiles(); } catch (err) { return U.toast(err.message, 'err'); }
      let cu = db().customers.find(x => x.email.toLowerCase() === d._email.toLowerCase());
      if (!cu) cu = Store.upsert('customers', { name: d._name, email: d._email.toLowerCase(), phone: d._phone, dept: d._dept, level: '普通员工', tags: ['门户注册'], note: '通过服务目录注册', createdAt: Date.now() }, 'c');
      const t = submit(c, cu, d, files);
      sessionStorage.setItem('yl-portal-email', cu.email);
      app.querySelector('.portal').innerHTML = `<div class="card"><div class="card-b" style="text-align:center;padding:50px"><div style="font-size:40px">✅</div><h2 class="mt16">申请已提交</h2><p>工单号 <b id="cat-ticket-no">#${t.id}</b>${c.needApproval ? `，正在等待 ${U.esc(approver(c).name)} 审批` : '，工程师会尽快处理'}。</p><a class="btn primary" href="#/portal/t/${t.id}">查看进度</a></div></div>`;
    };
  }
  function submit(c, cu, d, files) {
    const form = c.fields.map(f => ({ label: f.label, value: d[f.key] || '' }));
    const desc = `【服务申请】${c.name}\n` + form.map(f => `${f.label}：${f.value || '-'}`).join('\n') + (d._note ? `\n补充说明：${d._note}` : '');
    const t = Store.createTicket({ customerId: cu.id, subject: `${c.name} - ${cu.name}`, description: desc, type: c.type || '服务请求', channel: '自助门户', groupId: c.groupId, priority: 'normal', tags: ['服务目录'], fields: {} });
    t.catalogId = c.id; t.form = form;
    if (files && files.length) { const first = Store.messagesOf(t.id)[0]; if (first) first.attachments = files; }
    if (c.needApproval) {
      const ap = approver(c);
      t.approval = { status: 'pending', approverId: ap.id, at: null, comment: '' };
      if (!t.tags.includes('待审批')) t.tags.push('待审批');
      Store.notify(ap.id, `服务申请 #${t.id}「${c.name}」待你审批`, t.id);
      Store.sys(t.id, `服务申请需审批，审批人：${ap.name}`);
    } else if (!t.assigneeId && window.Automation) {
      const ag = Automation.leastLoaded(c.groupId); if (ag) { t.assigneeId = ag.id; t.status = 'open'; Store.notify(ag.id, `服务申请 #${t.id} 已分配给你`, t.id); Store.sys(t.id, `服务申请自动分配给 ${ag.name}`); }
    }
    t.dueAt = Date.now() + (c.slaHours || 24) * 3600000;
    c.count = (c.count || 0) + 1;
    Store.save();
    return t;
  }
  function decide(t, ok, comment) {
    const me = Store.me();
    if (!t.approval || t.approval.status !== 'pending') return '该申请不在待审批状态';
    if (me.id !== t.approval.approverId && me.role !== 'admin') return '只有审批人或管理员可以审批';
    if (!ok && !comment) return '驳回时请填写原因';
    Object.assign(t.approval, { status: ok ? 'approved' : 'rejected', at: Date.now(), comment: comment || '', by: me.id });
    t.tags = t.tags.filter(x => x !== '待审批');
    Store.audit(ok ? '批准服务申请' : '驳回服务申请', `#${t.id} ${t.subject}`);
    if (ok) {
      Store.sys(t.id, `${me.name} 批准了服务申请${comment ? '：' + comment : ''}`);
      if (!t.assigneeId && window.Automation) { const ag = Automation.leastLoaded(t.groupId); if (ag) Store.updateTicket(t.id, { assigneeId: ag.id }, { by: '系统' }); }
      else Store.notify(t.assigneeId, `服务申请 #${t.id} 已审批通过，请处理`, t.id);
    } else {
      Store.reply(t.id, `您好，您的服务申请未通过审批，原因：${comment}\n如有疑问请联系审批人 ${me.name}。`, { status: 'closed' });
      Store.sys(t.id, `${me.name} 驳回了服务申请：${comment}`);
    }
    Store.save(); return '';
  }

  // 工单详情：申请表单 + 审批面板
  function panel(t) {
    if (!t.form && !t.approval) return '';
    const ap = t.approval, me = Store.me();
    const canDecide = ap && ap.status === 'pending' && (me.id === ap.approverId || me.role === 'admin');
    return `<div class="card mb16" id="catalog-panel"><div class="card-h"><h3>服务申请</h3>${ap ? `<span style="margin-left:auto" class="st st-${{ pending: 'pending', approved: 'solved', rejected: 'new' }[ap.status]}" id="approval-status">${{ pending: '待审批', approved: '已批准', rejected: '已驳回' }[ap.status]}</span>` : ''}</div><div class="card-b small">
      ${(t.form || []).map(f => `<div class="mb8"><span class="muted">${U.esc(f.label)}：</span>${U.esc(f.value || '-')}</div>`).join('')}
      ${t.dueAt ? `<div class="mb8"><span class="muted">承诺完成：</span>${U.fmt(t.dueAt)}</div>` : ''}
      ${ap ? `<div class="mb8"><span class="muted">审批人：</span>${U.esc((Store.agent(ap.approverId) || {}).name)}${ap.at ? ' · ' + U.fmt(ap.at) : ''}${ap.comment ? `<div class="muted">意见：${U.esc(ap.comment)}</div>` : ''}</div>` : ''}
      ${canDecide ? '<div class="flex mt8"><button class="btn sm danger" id="ap-reject">驳回</button><button class="btn sm primary" id="ap-approve">批准</button></div>' : ''}
    </div></div>`;
  }
  function bindPanel(el, t, rerender) {
    const go = ok => U.modal({ title: ok ? '批准服务申请' : '驳回服务申请', body: `<div class="form-row"><label>${ok ? '审批意见（选填）' : '驳回原因（必填）'}</label><textarea id="ap-text" rows="3"></textarea></div>`,
      onMount(m, close) { m.querySelector('[data-ok]').onclick = () => { const err = decide(t, ok, m.querySelector('#ap-text').value.trim()); if (err) return U.toast(err, 'err'); close(); U.toast(ok ? '已批准' : '已驳回', 'ok'); App.refreshNav(); rerender(); }; } });
    const a = el.querySelector('#ap-approve'), r = el.querySelector('#ap-reject');
    if (a) a.onclick = () => go(true); if (r) r.onclick = () => go(false);
  }
  function myPending() { const me = Store.me(); return me ? Store.db.tickets.filter(t => t.approval && t.approval.status === 'pending' && (t.approval.approverId === me.id)) : []; }

  // 设置：服务目录管理
  V.setCatalog = el => {
    const d = db(), me = Store.me();
    const list = d.catalog || [];
    el.innerHTML = `<div class="page-head"><h2>服务目录</h2><span class="muted">员工在自助门户中可申请的标准 IT 服务</span><div class="actions">${me.role === 'admin' ? '<button class="btn primary" id="cat-new">＋ 新增服务</button>' : ''}</div></div>
      ${myPending().length ? `<div class="card mb16"><div class="card-h"><h3>待我审批的服务申请（${myPending().length}）</h3></div><div class="tbl-scroll"><table class="tbl" id="cat-pending"><tbody>${myPending().map(t => `<tr class="clickable" data-t="${t.id}"><td>#${t.id}</td><td>${U.esc(t.subject)}</td><td class="small muted">${U.fmt(t.createdAt)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
      <div class="card"><div class="tbl-scroll"><table class="tbl" id="cat-table"><thead><tr><th>服务</th><th>负责技能组</th><th>审批</th><th>承诺时效</th><th>表单字段</th><th>申请次数</th><th>上架</th>${me.role === 'admin' ? '<th></th>' : ''}</tr></thead><tbody>
      ${list.map(c => `<tr data-id="${c.id}"><td>${c.icon || ''} <b>${U.esc(c.name)}</b><div class="small muted">${U.esc(c.desc)}</div></td><td>${H.groupName(c.groupId)}</td><td>${c.needApproval ? '组长审批' : '免审批'}</td><td>${c.slaHours} 小时</td><td class="small">${c.fields.map(f => U.esc(f.label) + (f.required ? '*' : '')).join('、')}</td><td>${c.count || 0}</td>
        <td>${me.role === 'admin' ? `<label class="switch"><input type="checkbox" class="cat-toggle" ${c.enabled ? 'checked' : ''}><span></span></label>` : (c.enabled ? '是' : '否')}</td>${me.role === 'admin' ? '<td><button class="btn sm link cat-edit">编辑</button></td>' : ''}</tr>`).join('')}</tbody></table></div></div>`;
    el.querySelectorAll('tr[data-t]').forEach(tr => tr.onclick = () => location.hash = '#/tickets/' + tr.dataset.t);
    el.querySelectorAll('.cat-toggle').forEach(c => c.onchange = () => { const it = item(c.closest('tr').dataset.id); it.enabled = c.checked; Store.audit(it.enabled ? '上架服务' : '下架服务', it.name); Store.save(); U.toast('已更新', 'ok'); });
    const edit = (c = { name: '', icon: '▦', desc: '', groupId: 'g1', needApproval: false, slaHours: 24, enabled: true, type: '服务请求', fields: [] }) => U.modal({ title: c.id ? '编辑服务' : '新增服务', size: 'lg',
      body: `<form><div class="form-grid"><div class="form-row"><label>服务名称 *</label><input name="name" id="cat-e-name" value="${U.esc(c.name)}"></div><div class="form-row"><label>图标（一个符号）</label><input name="icon" value="${U.esc(c.icon || '')}" maxlength="2"></div>
        <div class="form-row"><label>负责技能组</label><select name="groupId">${U.opts(d.groups.map(g => ({ value: g.id, label: g.name })), c.groupId)}</select></div><div class="form-row"><label>承诺时效（小时）</label><input name="slaHours" type="number" min="1" value="${c.slaHours}"></div>
        <div class="form-row"><label>工单类型</label><select name="type">${U.opts(d.types, c.type || '服务请求')}</select></div><div class="form-row"><label>需组长审批</label><label class="switch"><input type="checkbox" name="needApproval" ${c.needApproval ? 'checked' : ''}><span></span></label></div></div>
        <div class="form-row"><label>服务说明</label><input name="desc" value="${U.esc(c.desc)}"></div>
        <div class="form-row"><label>表单字段（每行一个：名称|类型(text/textarea/select/date)|选项(逗号分隔)|必填）</label><textarea name="fieldsText" id="cat-e-fields" rows="6" placeholder="软件名称|text||必填&#10;使用期限|select|1 个月,3 个月,长期|必填">${U.esc(fieldsText(c.fields))}</textarea></div></form>`,
      onMount(m, close) { m.querySelector('[data-ok]').onclick = () => {
        const f = U.formData(m.querySelector('form'));
        if (!f.name) return U.toast('请填写服务名称', 'err');
        const fields = parseFields(f.fieldsText); if (fields.some(x => x.type === 'select' && !x.options.length)) return U.toast('下拉字段需要填写选项', 'err');
        delete f.fieldsText; f.slaHours = Math.max(1, Number(f.slaHours) || 24);
        Store.audit(c.id ? '编辑服务目录' : '新增服务目录', f.name);
        Object.assign(c, f, { fields }); if (!c.id) { c.id = U.uid('cat'); c.count = 0; d.catalog.push(c); }
        Store.save(); close(); U.toast('服务已保存', 'ok'); V.setCatalog(el);
      }; } });
    const nb = el.querySelector('#cat-new'); if (nb) nb.onclick = () => edit();
    el.querySelectorAll('.cat-edit').forEach(b => b.onclick = () => edit(item(b.closest('tr').dataset.id)));
  };
  return { portal, panel, bindPanel, myPending, decide, submit };
})();

/* ---------- 审计日志 ---------- */
V.setAudit = (el, q) => {
  const d = Store.db, kw = (q.q || '').toLowerCase();
  const actions = [...new Set((d.audit || []).map(a => a.action))];
  const list = (d.audit || []).filter(a => (!q.action || a.action === q.action) && (!q.by || a.by === q.by) && (!kw || (a.detail + a.action).toLowerCase().includes(kw)));
  const page = Math.max(1, Number(q.page) || 1), pages = Math.max(1, Math.ceil(list.length / 30));
  const link = p => '#/settings/audit?' + new URLSearchParams(Object.assign({}, q, { page: p }));
  el.innerHTML = `<div class="page-head"><h2>审计日志</h2><span class="muted">记录登录、密码、账号、配置、审批等安全相关操作，共 ${list.length} 条</span><div class="actions"><button class="btn" id="audit-export">导出 CSV</button></div></div>
    <div class="card"><form class="toolbar" id="audit-filter"><input name="q" value="${U.esc(q.q || '')}" placeholder="搜索详情"><select name="action">${U.opts(actions, q.action, '全部操作')}</select><select name="by">${U.opts(d.agents.map(a => ({ value: a.id, label: a.name })), q.by, '全部人员')}</select><button class="btn primary sm">筛选</button><a class="btn sm" href="#/settings/audit">重置</a></form>
    <div class="tbl-scroll"><table class="tbl" id="audit-table"><thead><tr><th>时间</th><th>操作人</th><th>操作</th><th>详情</th></tr></thead><tbody>
    ${list.slice((page - 1) * 30, page * 30).map(a => `<tr><td class="small muted">${U.fmt(a.at)}:${U.pad(new Date(a.at).getSeconds())}</td><td>${a.by ? U.esc((Store.agent(a.by) || {}).name || a.by) : '<span class="muted">系统/未知</span>'}</td><td><span class="tag ${/失败|锁定|驳回|停用|重置/.test(a.action) ? 'audit-warn' : ''}">${U.esc(a.action)}</span></td><td class="small">${U.esc(a.detail)}</td></tr>`).join('')}</tbody></table></div>
    ${list.length ? '' : '<div class="empty">暂无记录</div>'}
    <div class="pager"><span class="muted small">第 ${page} / ${pages} 页</span><a class="btn sm" href="${link(Math.max(1, page - 1))}">上一页</a><a class="btn sm" href="${link(Math.min(pages, page + 1))}" id="audit-next">下一页</a></div></div>`;
  el.querySelector('#audit-filter').onsubmit = e => { e.preventDefault(); location.hash = '#/settings/audit?' + new URLSearchParams(U.formData(e.target)); };
  el.querySelector('#audit-export').onclick = () => { U.downloadCSV(`审计日志_${U.ymd(Date.now())}.csv`, [['时间', '操作人', '操作', '详情'], ...list.map(a => [U.fmt(a.at), (Store.agent(a.by) || {}).name || '', a.action, a.detail])]); Store.audit('导出审计日志'); Store.save(); U.toast('已导出', 'ok'); };
};

/* ---------- 把服务申请面板挂进工单详情 ---------- */
(() => {
  const tp = ITSM.ticketPanel, bp = ITSM.bindTicketPanel;
  ITSM.ticketPanel = t => Catalog.panel(t) + tp(t);
  ITSM.bindTicketPanel = (el, t, rr) => { Catalog.bindPanel(el, t, rr); bp(el, t, rr); };
})();
window.Catalog = Catalog; window.Attach = Attach; window.Mention = Mention;

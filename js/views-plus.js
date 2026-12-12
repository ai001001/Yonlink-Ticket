/* 第六阶段：工作日历、父子工单、工单模板、资产批量导入 */
(() => {
  const db = () => Store.db;
  const OPEN = ['new', 'open', 'pending'];

  /* ---------- 工作日历（挂在 SLA 策略页） ---------- */
  const origSLA = V.setSLA;
  V.setSLA = el => {
    origSLA(el);
    const c = db().settings.businessHours || (db().settings.businessHours = { start: '09:00', end: '18:00', workdays: [1, 2, 3, 4, 5], holidays: [], extraWorkdays: [] });
    const lines = list => (list || []).map(x => `${x.date} ${x.name || ''}`.trim()).join('\n');
    el.insertAdjacentHTML('beforeend', `<div class="card mt16" id="biz-cal"><div class="card-h"><h3>工作日历</h3><span class="small muted" style="margin-left:auto">「工作时间」计时的 SLA 只在工作日的工作时段内计时</span></div><div class="card-b">
      <div class="form-grid"><div class="form-row"><label>每日上班时间</label><input type="time" id="bh-start" value="${c.start}"></div><div class="form-row"><label>每日下班时间</label><input type="time" id="bh-end" value="${c.end}"></div></div>
      <div class="form-row"><label>每周工作日</label>${['日', '一', '二', '三', '四', '五', '六'].map((n, i) => `<label class="flex" style="display:inline-flex;margin-right:12px;color:var(--text)"><input type="checkbox" class="bh-wd" value="${i}" ${(c.workdays || []).includes(i) ? 'checked' : ''}> 周${n}</label>`).join('')}</div>
      <div class="form-grid"><div class="form-row"><label>法定节假日（每行：日期 名称）</label><textarea id="bh-hol" rows="7" placeholder="2027-01-01 元旦">${U.esc(lines(c.holidays))}</textarea></div>
      <div class="form-row"><label>调休上班日（每行：日期 名称）</label><textarea id="bh-extra" rows="7" placeholder="2027-02-20 春节调休">${U.esc(lines(c.extraWorkdays))}</textarea></div></div>
      <div class="small muted mb8">预置节假日为示例，请按国务院当年发布的放假安排维护。</div>
      <div class="flex wrap"><button class="btn primary" id="bh-save">保存工作日历</button><span class="small muted" id="bh-preview"></span></div></div></div>`);
    const preview = () => {
      const p = { calendar: 'business' }, now = Date.now();
      el.querySelector('#bh-preview').textContent = `示例：现在提交的普通工单（2 小时响应 / 24 小时解决），按工作时间计算，响应截止 ${U.fmt(SLA.due(now, 120, p))}，解决截止 ${U.fmt(SLA.due(now, 1440, p))}`;
    };
    preview();
    el.querySelector('#bh-save').onclick = () => {
      const parse = (txt, label) => { const out = []; for (const l of txt.split('\n').map(x => x.trim()).filter(Boolean)) { const [date, ...rest] = l.split(/\s+/); if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date))) throw new Error(`${label}日期格式错误：${l}`); out.push({ date, name: rest.join(' ') }); } return out; };
      try {
        const start = el.querySelector('#bh-start').value, end = el.querySelector('#bh-end').value;
        if (!start || !end || start >= end) throw new Error('下班时间必须晚于上班时间');
        const workdays = [...el.querySelectorAll('.bh-wd:checked')].map(x => +x.value);
        if (!workdays.length) throw new Error('至少选择一个工作日');
        Object.assign(c, { start, end, workdays, holidays: parse(el.querySelector('#bh-hol').value, '节假日'), extraWorkdays: parse(el.querySelector('#bh-extra').value, '调休') });
      } catch (e) { return U.toast(e.message, 'err'); }
      Store.audit('修改工作日历'); Store.save(); U.toast('工作日历已保存', 'ok'); preview();
    };
  };

  /* ---------- 父子工单 ---------- */
  const children = t => db().tickets.filter(x => x.parentId === t.id && !x.deleted);
  const origUpdate = Store.updateTicket;
  Store.updateTicket = (id, patch, opts = {}) => {
    const t = Store.ticket(id);
    if (t && patch.status && ['solved', 'closed'].includes(patch.status) && !opts.force) {
      const open = children(t).filter(c => OPEN.includes(c.status));
      if (open.length) { U.toast(`还有 ${open.length} 个子工单未解决（${open.map(c => '#' + c.id).join('、')}），请先处理子工单`, 'err'); return null; }
    }
    const before = t && t.status;
    const r = origUpdate(id, patch, opts);
    if (r && r.parentId && patch.status && ['solved', 'closed'].includes(r.status) && before !== r.status) {
      const p = Store.ticket(r.parentId);
      if (p && children(p).every(c => !OPEN.includes(c.status))) { Store.sys(p.id, `全部 ${children(p).length} 个子工单已完成，可以解决主工单`); Store.notify(p.assigneeId, `工单 #${p.id} 的子工单已全部完成`, p.id); Store.save(); }
    }
    return r;
  };
  function splitModal(t, rerender) {
    U.modal({ title: `拆分子工单（主工单 #${t.id}）`, size: 'lg',
      body: `<form><div class="form-row"><label>子工单标题 *</label><input name="subject" id="sub-subject" value="${U.esc(t.subject)} - "></div>
        <div class="form-grid"><div class="form-row"><label>技能组 *</label><select name="groupId" id="sub-group">${U.opts(db().groups.map(g => ({ value: g.id, label: g.name })), '')}</select></div>
        <div class="form-row"><label>受理人</label><select name="assigneeId" id="sub-assignee">${H.agentOpts('', '组内自动分配')}</select></div>
        <div class="form-row"><label>优先级</label><select name="priority">${H.prioOpts(t.priority)}</select></div></div>
        <div class="form-row"><label>任务说明 *</label><textarea name="description" id="sub-desc" rows="4"></textarea></div></form>`,
      onMount(m, close) { m.querySelector('[data-ok]').onclick = () => {
        const d = U.formData(m.querySelector('form'));
        if (!d.subject || !d.groupId || !d.description) return U.toast('请填写标题、技能组和任务说明', 'err');
        let assignee = d.assigneeId;
        if (!assignee && window.Automation) { const a = Automation.leastLoaded(d.groupId); if (a) assignee = a.id; }
        const c = Store.createTicket({ customerId: t.customerId, subject: d.subject, description: `【子任务，来自主工单 #${t.id}】\n${d.description}`, type: t.type, priority: d.priority, channel: t.channel, groupId: d.groupId, assigneeId: assignee, tags: ['子工单'], fields: Object.assign({}, t.fields) }, { byAgent: true });
        c.parentId = t.id; c.assetId = t.assetId;
        Store.sys(t.id, `拆分子工单 #${c.id}「${d.subject}」→ ${(Store.group(d.groupId) || {}).name}${assignee ? ' / ' + Store.agent(assignee).name : ''}`);
        Store.save(); close(); U.toast(`子工单 #${c.id} 已创建`, 'ok'); rerender();
      }; } });
  }
  function subPanel(t) {
    const cs = children(t), p = t.parentId && Store.ticket(t.parentId);
    return `<div class="card mb16" id="sub-panel"><div class="card-h"><h3>父子工单</h3>${!t.parentId && !['closed'].includes(t.status) ? '<button class="btn sm" id="btn-split" style="margin-left:auto">＋ 拆分子工单</button>' : ''}</div><div class="card-b small">
      ${p ? `<div class="mb8">主工单：<a href="#/tickets/${p.id}">#${p.id}</a> ${U.esc(p.subject)} ${H.status(p.status)}</div>` : ''}
      ${cs.length ? `<div class="mb8 muted">子工单（${cs.filter(c => !OPEN.includes(c.status)).length}/${cs.length} 已完成）</div><div class="sub-progress"><i style="width:${cs.length ? cs.filter(c => !OPEN.includes(c.status)).length / cs.length * 100 : 0}%"></i></div>
        ${cs.map(c => `<div class="mt8" data-child="${c.id}"><a href="#/tickets/${c.id}">#${c.id}</a> ${U.esc(c.subject)} ${H.status(c.status)}<div class="muted">${H.groupName(c.groupId)} · ${H.agentName(c.assigneeId)}</div></div>`).join('')}` : (p ? '' : '<span class="muted">无子工单。复杂问题可拆分给多个技能组并行处理。</span>')}
    </div></div>`;
  }
  const tp = ITSM.ticketPanel, bp = ITSM.bindTicketPanel;
  ITSM.ticketPanel = t => subPanel(t) + tp(t);
  ITSM.bindTicketPanel = (el, t, rr) => { const b = el.querySelector('#btn-split'); if (b) b.onclick = () => splitModal(t, rr); bp(el, t, rr); };

  /* ---------- 工单模板 ---------- */
  const origNew = V.newTicketModal;
  V.newTicketModal = (preset = {}) => {
    origNew(preset);
    const form = document.getElementById('new-ticket-form'); if (!form) return;
    const tpls = db().ticketTemplates || []; if (!tpls.length) return;
    form.insertAdjacentHTML('afterbegin', `<div class="form-row"><label>使用工单模板</label><select id="nt-template">${U.opts(tpls.map(x => ({ value: x.id, label: x.name })), '', '不使用模板')}</select></div>`);
    form.querySelector('#nt-template').onchange = e => {
      const x = tpls.find(y => y.id === e.target.value); if (!x) return;
      const set = (sel, v) => { const n = form.querySelector(sel); if (n && v !== undefined && v !== '') n.value = v; };
      set('#nt-subject', x.subject); set('#nt-desc', x.description); set('#nt-type', x.type); set('#nt-priority', x.priority); set('#nt-group', x.groupId);
      set('#nt-tags', (x.tags || []).join(','));
      U.toast(`已套用模板「${x.name}」`, 'ok');
    };
  };
  V.setTemplates = el => {
    const list = db().ticketTemplates || (db().ticketTemplates = []);
    el.innerHTML = `<div class="page-head"><h2>工单模板</h2><span class="muted">新建工单时一键填入标题、描述、类型、优先级、技能组和标签</span><div class="actions"><button class="btn primary" id="tpl-new">＋ 新建模板</button></div></div>
      <div class="card"><div class="tbl-scroll"><table class="tbl" id="tpl-table"><thead><tr><th>模板名称</th><th>标题前缀</th><th>类型</th><th>优先级</th><th>技能组</th><th>标签</th><th></th></tr></thead><tbody>
      ${list.map(x => `<tr data-id="${x.id}"><td><b>${U.esc(x.name)}</b></td><td>${U.esc(x.subject)}</td><td>${U.esc(x.type)}</td><td>${H.prio(x.priority)}</td><td>${H.groupName(x.groupId)}</td><td>${H.tags(x.tags)}</td><td><button class="btn sm link tpl-edit">编辑</button><button class="btn sm link danger tpl-del">删除</button></td></tr>`).join('')}</tbody></table></div>${list.length ? '' : '<div class="empty">暂无模板</div>'}</div>`;
    const edit = (x = { name: '', subject: '', description: '', type: db().types[0], priority: 'normal', groupId: '', tags: [] }) => U.modal({ title: x.id ? '编辑模板' : '新建模板', size: 'lg',
      body: `<form><div class="form-grid"><div class="form-row"><label>模板名称 *</label><input name="name" id="tpl-name" value="${U.esc(x.name)}"></div><div class="form-row"><label>标题前缀</label><input name="subject" value="${U.esc(x.subject)}"></div>
        <div class="form-row"><label>类型</label><select name="type">${U.opts(db().types, x.type)}</select></div><div class="form-row"><label>优先级</label><select name="priority">${H.prioOpts(x.priority)}</select></div>
        <div class="form-row"><label>技能组</label><select name="groupId">${H.groupOpts(x.groupId, '不指定')}</select></div><div class="form-row"><label>标签（逗号分隔）</label><input name="tags" value="${U.esc((x.tags || []).join(','))}"></div></div>
        <div class="form-row"><label>描述模板 *</label><textarea name="description" id="tpl-desc" rows="5">${U.esc(x.description)}</textarea></div></form>`,
      onMount(m, close) { m.querySelector('[data-ok]').onclick = () => {
        const d = U.formData(m.querySelector('form')); if (!d.name || !d.description) return U.toast('请填写模板名称和描述', 'err');
        if (list.some(y => y.name === d.name && y.id !== x.id)) return U.toast('模板名称已存在', 'err');
        d.tags = d.tags ? d.tags.split(/[,，]/).map(s => s.trim()).filter(Boolean) : [];
        Object.assign(x, d); if (!x.id) { x.id = U.uid('tpl'); list.push(x); }
        Store.save(); close(); U.toast('模板已保存', 'ok'); V.setTemplates(el);
      }; } });
    el.querySelector('#tpl-new').onclick = () => edit();
    el.querySelectorAll('.tpl-edit').forEach(b => b.onclick = () => edit(list.find(x => x.id === b.closest('tr').dataset.id)));
    el.querySelectorAll('.tpl-del').forEach(b => b.onclick = () => U.confirm('确定删除该模板？', () => { db().ticketTemplates = list.filter(x => x.id !== b.closest('tr').dataset.id); Store.save(); V.setTemplates(el); }));
  };
  const origSettings = V.settings;
  V.settings = (el, q, sub) => sub === 'templates' ? V.setTemplates(el, q) : origSettings(el, q, sub);

  /* ---------- 资产批量导入（CSV，可由 Excel「另存为 CSV」得到） ---------- */
  const COLS = ['名称', '类型', '型号/配置', '使用人邮箱', 'IP', '位置', '维护组', '状态', '保修到期', '备注'];
  function parseCSV(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',' || ch === '\t') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => c.trim()));
  }
  function decode(buf) {
    const b = new Uint8Array(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^﻿/, ''); }
    catch (e) { return new TextDecoder('gbk').decode(b); } // 中文 Windows 版 Excel 默认 GBK 编码
  }
  function validate(rows) {
    const d = db(), head = rows[0].map(h => h.trim()), idx = n => head.indexOf(n);
    if (idx('名称') < 0 || idx('类型') < 0) return { error: '表头缺少「名称」或「类型」列，请使用导入模板' };
    const ips = new Set(d.assets.map(a => a.ip).filter(Boolean));
    const out = rows.slice(1).map((r, i) => {
      const g = n => (idx(n) >= 0 ? (r[idx(n)] || '').trim() : '');
      const errs = [], a = { name: g('名称'), type: g('类型'), model: g('型号/配置'), ip: g('IP'), location: g('位置'), status: g('状态') || '在用', note: g('备注') };
      if (!a.name) errs.push('名称为空');
      if (!d.assetTypes.includes(a.type)) errs.push(`类型「${a.type}」无效`);
      if (!['在用', '库存', '维修中', '报废'].includes(a.status)) errs.push(`状态「${a.status}」无效`);
      if (a.ip) { if (!/^(\d{1,3})(\.\d{1,3}){3}$/.test(a.ip) || a.ip.split('.').some(x => +x > 255)) errs.push('IP 格式错误'); else if (ips.has(a.ip)) errs.push('IP 已被占用'); else ips.add(a.ip); }
      const em = g('使用人邮箱'); if (em) { const c = d.customers.find(x => x.email.toLowerCase() === em.toLowerCase()); if (c) { a.ownerId = c.id; a.dept = c.dept; } else errs.push(`未找到员工 ${em}`); } else { a.ownerId = ''; a.dept = ''; }
      const gn = g('维护组'); const grp = gn ? d.groups.find(x => x.name === gn) : null; if (gn && !grp) errs.push(`技能组「${gn}」不存在`); a.groupId = grp ? grp.id : 'g1';
      const w = g('保修到期'); if (w) { const t = new Date(w.replace(/\//g, '-')).getTime(); if (isNaN(t)) errs.push('保修日期格式错误'); else a.warrantyEnd = t; }
      return { line: i + 2, a, errs };
    });
    return { rows: out };
  }
  function importModal(rerender) {
    U.modal({ title: '批量导入资产', size: 'lg',
      body: `<ol class="small" style="padding-left:18px;line-height:1.9"><li><a id="imp-tpl">下载导入模板（CSV）</a>，用 Excel 填写</li><li>在 Excel 中选择「另存为 → CSV（逗号分隔）」，UTF-8 或 GBK 编码均可</li><li>选择文件，检查预览无误后导入</li></ol>
        <div class="form-row"><input type="file" id="imp-file" accept=".csv,.txt"></div><div id="imp-preview"></div>`,
      footer: '<button class="btn" data-close>取消</button><button class="btn primary" id="imp-ok" disabled>导入</button>',
      onMount(m, close) {
        let valid = [];
        m.querySelector('#imp-tpl').onclick = () => U.downloadCSV('资产导入模板.csv', [COLS, ['张三的笔记本', '笔记本', 'ThinkPad T14', 'emp001@yonlink.com', '10.20.9.11', '总部 A 座 5F', '桌面支持组', '在用', '2029-12-31', ''], ['测试服务器-01', '服务器', '16C/64G', '', '10.0.30.11', '数据中心', '虚拟化组', '在用', '', '']]);
        m.querySelector('#imp-file').onchange = async e => {
          const f = e.target.files[0]; if (!f) return;
          if (f.size > 2 * 1024 * 1024) return U.toast('文件不能超过 2MB', 'err');
          const rows = parseCSV(decode(await f.arrayBuffer()));
          if (rows.length < 2) return U.toast('文件中没有数据行', 'err');
          const r = validate(rows); if (r.error) return U.toast(r.error, 'err');
          valid = r.rows.filter(x => !x.errs.length);
          m.querySelector('#imp-preview').innerHTML = `<div class="small mb8">共 ${r.rows.length} 行：<b style="color:var(--green)" id="imp-valid">${valid.length}</b> 行可导入，<b style="color:var(--red)" id="imp-bad">${r.rows.length - valid.length}</b> 行有错误</div>
            <div class="tbl-scroll" style="max-height:300px;overflow:auto"><table class="tbl" id="imp-table"><thead><tr><th>行</th><th>名称</th><th>类型</th><th>IP</th><th>维护组</th><th>校验结果</th></tr></thead><tbody>${r.rows.map(x => `<tr><td>${x.line}</td><td>${U.esc(x.a.name)}</td><td>${U.esc(x.a.type)}</td><td>${U.esc(x.a.ip)}</td><td>${U.esc((Store.group(x.a.groupId) || {}).name)}</td><td class="small">${x.errs.length ? `<span style="color:var(--red)">${U.esc(x.errs.join('；'))}</span>` : '<span style="color:var(--green)">✓</span>'}</td></tr>`).join('')}</tbody></table></div>`;
          m.querySelector('#imp-ok').disabled = !valid.length;
        };
        m.querySelector('#imp-ok').onclick = () => {
          const d = db(); let n = d.assets.reduce((mx, x) => Math.max(mx, +x.id.split('-')[1]), 0);
          valid.forEach(({ a }) => { n++; d.assets.push(Object.assign({ id: 'AS-' + String(n).padStart(4, '0'), purchasedAt: Date.now(), warrantyEnd: null, history: [{ at: Date.now(), by: Store.me().id, text: '批量导入' }] }, a)); });
          Store.audit('批量导入资产', `${valid.length} 项`); Store.save(); close(); U.toast(`已导入 ${valid.length} 项资产`, 'ok'); rerender();
        };
      } });
  }
  const origAssets = V.assets;
  V.assets = (el, q, id) => {
    origAssets(el, q, id);
    if (id) return;
    const acts = el.querySelector('.page-head .actions');
    if (acts && !el.querySelector('#as-import')) { acts.insertAdjacentHTML('afterbegin', '<button class="btn" id="as-import">批量导入</button>'); el.querySelector('#as-import').onclick = () => importModal(() => V.assets(el, q)); }
  };
  window.AssetImport = { parseCSV, validate, decode };
})();

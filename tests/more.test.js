/* 服务目录与审批、附件、@提及、审计日志、密码策略 */
const fs = require('fs'), path = require('path'), os = require('os');
module.exports = async ({ page, base, T, assert, loginAs }) => {
  const go = async h => { await page.goto(base + h); await page.waitForTimeout(150); };
  const text = s => page.locator(s).first().innerText();
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('yonlink-ticket-db')));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yl-'));
  const png = path.join(tmp, '截图.png'); fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  const log = path.join(tmp, 'error.log'); fs.writeFileSync(log, '2026-12-12 ERROR timeout');
  const big = path.join(tmp, 'big.log'); fs.writeFileSync(big, Buffer.alloc(1100 * 1024, 65));
  const exe = path.join(tmp, 'tool.exe'); fs.writeFileSync(exe, 'MZ');

  await loginAs('admin@yonlink.com');

  await T('密码策略：拒绝连续字符、弱口令词、重复字符', async () => {
    const r = await page.evaluate(() => ['Abcd@9xQ!mL7', 'Qwer#7mK!pL2', 'Admin#7mK!pL2', 'Xx@1234mK!pL', 'Zaaa#7mK!pL2', 'Hn5&tW8^cR3!jB6q'].map(p => U.checkPwd(p, 'zhangsan@yonlink.com')));
    assert(r.slice(0, 5).every(Boolean) && r[5] === '', JSON.stringify(r));
  });

  await T('服务目录：8 项预置服务，门户可浏览', async () => {
    assert((await db()).catalog.length === 8);
    await go('#/portal/catalog'); assert((await page.locator('#catalog-grid .card').count()) === 8);
  });

  let tid;
  await T('门户提交需审批的服务（必填校验 + 附件）', async () => {
    await go('#/portal/catalog/cat3');
    await page.fill('#cat-name', '目录测试'); await page.fill('#cat-email', 'cat.tester@yonlink.com'); await page.selectOption('#cat-dept', '销售部');
    await page.click('#cat-submit'); await page.waitForSelector('.toast.err');
    await page.selectOption('select[name=f1]', '3 个月'); await page.fill('textarea[name=f2]', 'CRM、ERP');
    await page.setInputFiles('#cat-files', exe); await page.click('#cat-submit');
    assert((await page.locator('.toast.err').last().innerText()).includes('不支持'));
    await page.setInputFiles('#cat-files', big); await page.click('#cat-submit');
    assert((await page.locator('.toast.err').last().innerText()).includes('1MB'));
    await page.setInputFiles('#cat-files', [png, log]); await page.click('#cat-submit');
    await page.waitForSelector('#cat-ticket-no'); tid = +(await text('#cat-ticket-no')).replace('#', '');
    const t = (await db()).tickets.find(x => x.id === tid);
    assert(t.approval.status === 'pending' && t.approval.approverId === 'a5' && t.tags.includes('待审批') && t.groupId === 'g2', JSON.stringify(t.approval));
    assert(t.form.find(f => f.label === '使用期限').value === '3 个月');
    const m = (await db()).messages.find(x => x.ticketId === tid && x.authorType === 'customer');
    assert(m.attachments.length === 2 && m.attachments[0].data.startsWith('data:image/png'));
  });

  await T('非审批人看不到审批按钮；审批人有待办角标', async () => {
    await loginAs('wuhaotian@yonlink.com'); await go('#/tickets/' + tid);
    assert(!(await page.$('#ap-approve')));
    assert((await text('#timeline')).includes('截图.png') || (await page.locator('.attach-img').count()) === 1, '应显示附件');
    await loginAs('chensiyuan@yonlink.com');
    assert((await page.locator('#nav a[data-nav="settings/catalog"] .badge').innerText()) === '1');
    await go('#/settings/catalog'); assert((await text('#cat-pending')).includes('#' + tid));
  });

  await T('审批通过 → 自动分配给网络组工程师', async () => {
    await go('#/tickets/' + tid);
    await page.click('#ap-approve'); await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.ok');
    const t = (await db()).tickets.find(x => x.id === tid);
    assert(t.approval.status === 'approved' && !t.tags.includes('待审批') && ['a5', 'a6', 'a7'].includes(t.assigneeId) && t.status === 'open', JSON.stringify([t.approval, t.assigneeId, t.status]));
  });

  await T('驳回服务申请须填原因，驳回后工单关闭并通知员工', async () => {
    await go('#/portal/catalog/cat6');
    await page.fill('#cat-name', '目录测试'); await page.fill('#cat-email', 'cat.tester@yonlink.com'); await page.selectOption('#cat-dept', '销售部');
    await page.selectOption('select[name=f1]', 'ERP 生产库'); await page.selectOption('select[name=f2]', '读写'); await page.fill('textarea[name=f3]', '月结');
    await page.click('#cat-submit'); await page.waitForSelector('#cat-ticket-no');
    const id2 = +(await text('#cat-ticket-no')).replace('#', '');
    await loginAs('majun@yonlink.com'); await go('#/tickets/' + id2);
    await page.click('#ap-reject'); await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.err');
    await page.fill('#ap-text', '生产库不开放读写权限，请申请只读'); await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.ok');
    const d = await db(); const t = d.tickets.find(x => x.id === id2);
    assert(t.approval.status === 'rejected' && t.status === 'closed', t.status);
    assert(d.messages.some(m => m.ticketId === id2 && !m.internal && m.body.includes('未通过审批')));
  });

  await T('免审批服务直接分配', async () => {
    await go('#/portal/catalog/cat5');
    await page.fill('#cat-name', '目录测试'); await page.fill('#cat-email', 'cat.tester@yonlink.com'); await page.selectOption('#cat-dept', '销售部');
    await page.selectOption('select[name=f1]', 'VPN'); await page.click('#cat-submit'); await page.waitForSelector('#cat-ticket-no');
    const no = +(await text('#cat-ticket-no')).replace('#', ''); const t = (await db()).tickets.find(x => x.id === no);
    assert(!t.approval && t.groupId === 'g3' && ['a8', 'a9'].includes(t.assigneeId) && t.dueAt > Date.now(), JSON.stringify(t));
  });

  await T('管理员新增服务（字段定义解析）并在门户上架', async () => {
    await loginAs('admin@yonlink.com'); await go('#/settings/catalog'); await page.click('#cat-new');
    await page.fill('#cat-e-name', '打印机耗材申领'); await page.fill('#cat-e-fields', '耗材类型|select|硒鼓,墨盒,纸张|必填\n数量|text||必填');
    await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.ok');
    const c = (await db()).catalog.find(x => x.name === '打印机耗材申领');
    assert(c.fields.length === 2 && c.fields[0].options.length === 3 && c.fields[0].required);
    await go('#/portal/catalog'); assert((await page.locator('#catalog-grid .card').count()) === 9);
  });

  await T('工程师回复带附件；员工门户可见并可回传附件', async () => {
    await go('#/tickets/' + tid);
    await page.fill('#reply-body', '请按附件步骤配置'); await page.setInputFiles('#reply-files', log); await page.click('#btn-send'); await page.waitForSelector('.toast.ok');
    assert((await page.locator('#timeline .attach-file', { hasText: 'error.log' }).count()) >= 1);
    await go('#/portal/my?email=cat.tester@yonlink.com'); await go('#/portal/t/' + tid);
    assert((await page.locator('.timeline .attach-file', { hasText: 'error.log' }).count()) >= 1);
    await page.fill('#pt-reply', '这是我的截图'); await page.setInputFiles('#pt-files', png); await page.click('#pt-send'); await page.waitForTimeout(150);
    const m = (await db()).messages.filter(x => x.ticketId === tid && x.authorType === 'customer').pop();
    assert(m.attachments && m.attachments[0].name === '截图.png');
  });

  await T('@提及同事：高亮、通知并自动关注', async () => {
    await loginAs('admin@yonlink.com'); await go('#/tickets/' + tid);
    await page.click('[data-mode=internal]'); await page.selectOption('#mention-sel', '马骏');
    assert((await page.inputValue('#reply-body')).includes('@马骏'));
    await page.type('#reply-body', '请协助确认数据库连接'); await page.click('#btn-send'); await page.waitForSelector('.toast.ok');
    assert((await page.locator('#timeline .mention', { hasText: '@马骏' }).count()) >= 1);
    const d = await db();
    assert(d.notifications.some(n => n.agentId === 'a14' && n.text.includes('提到了你') && n.ticketId === tid));
    assert(d.tickets.find(t => t.id === tid).followers.includes('a14'));
  });

  await T('审计日志：记录登录/锁定/审批/配置，可筛选导出', async () => {
    await go('#/settings/general'); await page.click('#gen-save'); await page.waitForSelector('.toast.ok');
    await go('#/settings/audit');
    const all = await text('#audit-table');
    for (const k of ['登录成功', '批准服务申请', '驳回服务申请', '新增服务目录', '修改系统设置']) assert(all.includes(k) || (await db()).audit.some(a => a.action === k), '缺少 ' + k);
    await go('#/settings/audit?action=' + encodeURIComponent('驳回服务申请'));
    const rows = await page.locator('#audit-table tbody tr').allInnerTexts();
    assert(rows.length >= 1 && rows.every(r => r.includes('驳回服务申请')));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#audit-export')]);
    assert((await dl.suggestedFilename()).includes('审计日志'));
  });

  await T('非管理员无法看到审计日志菜单', async () => {
    await loginAs('chensiyuan@yonlink.com');
    assert(!(await text('#nav')).includes('审计日志'));
  });

  await T('关闭快捷登录后，测试账号只填邮箱', async () => {
    await loginAs('admin@yonlink.com'); await go('#/settings/general');
    await page.locator('#gen-quick').evaluate(e => { e.checked = false; }); await page.click('#gen-save'); await page.waitForSelector('.toast.ok');
    await page.click('#user-chip'); await page.click('#btn-logout'); await page.waitForSelector('#login-form');
    await page.selectOption('#login-pick', 'chensiyuan@yonlink.com');
    assert((await page.inputValue('#login-pwd')) === '' && (await text('.login-box')).includes('向管理员索取'));
    await loginAs('admin@yonlink.com'); await go('#/settings/general');
    await page.locator('#gen-quick').evaluate(e => { e.checked = true; }); await page.click('#gen-save'); await page.waitForSelector('.toast.ok');
  });
};

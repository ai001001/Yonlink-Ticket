/* 扩展功能测试：SLA、触发器、快捷回复、知识库、报表、门户、设置 */
module.exports = async ({ page, base, T, assert, loginAs }) => {
  const go = async h => { await page.goto(base + h); await page.waitForTimeout(150); };
  const text = s => page.locator(s).first().innerText();
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('yonlink-ticket-db')));
  const loginAdmin = async () => { await go('#/dashboard'); if (!(await page.$('#kpi-mine'))) await loginAs('admin@yonlink.com'); };
  await loginAdmin();

  await T('导航显示扩展菜单（知识库/报表/SLA/触发器…）', async () => {
    const nav = await text('#nav');
    for (const k of ['知识库', '数据报表', 'SLA 策略', '触发器', '快捷回复', '工单字段', '系统设置']) assert(nav.includes(k), '缺少 ' + k);
    await go('#/reports'); assert((await text('#rep-groups')).includes('虚拟化组'));
  });

  await T('工单列表显示 SLA 状态，超时视图有数据', async () => {
    await go('#/tickets?view=open');
    assert((await page.locator('#ticket-table .sla-chip').count()) > 0);
    await go('#/tickets?view=breach');
    const chips = await page.locator('#ticket-table .sla-chip').allInnerTexts();
    assert(chips.length > 0 && chips.every(c => c.includes('超时')), chips.slice(0, 3).join(','));
  });

  await T('工单详情显示 SLA 截止时间', async () => {
    await go('#/tickets/10003');
    assert((await text('#props')).includes('首次响应') && (await text('#props')).includes('解决'));
  });

  await T('修改 SLA 策略（校验 + 保存）', async () => {
    await go('#/settings/sla');
    const fr = page.locator('#sla-table tr[data-id=s3] [data-k=firstResponse]');
    await fr.fill('99999'); await page.click('#sla-save'); await page.waitForSelector('.toast.err');
    await fr.fill('120'); await page.click('#sla-save'); await page.waitForSelector('.toast.ok');
    assert((await db()).slaPolicies.find(p => p.id === 's3').firstResponse === 120);
  });

  const normalCust = async () => (await db()).customers.find(c => c.level === '普通员工').id;
  await T('预置触发器：病毒报障 → 安全组 + 紧急 + 安全事件标签', async () => {
    await go('#/tickets'); await page.click('#btn-new');
    await page.selectOption('#nt-customer', await normalCust());
    await page.fill('#nt-subject', '电脑提示发现病毒，已断网'); await page.fill('#nt-desc', '测试');
    await page.click('#nt-submit'); await page.waitForURL(/tickets\/\d+/); await page.waitForTimeout(100);
    const id = +page.url().match(/tickets\/(\d+)/)[1];
    const t = (await db()).tickets.find(x => x.id === id);
    assert(t.groupId === 'g5' && t.priority === 'urgent' && t.tags.includes('安全事件'), JSON.stringify(t));
    assert((await text('#timeline')).includes('触发器「'));
  });

  await T('预置触发器：网络组工单负载均衡自动分配', async () => {
    await go('#/tickets'); await page.click('#btn-new');
    await page.selectOption('#nt-customer', await normalCust()); await page.selectOption('#nt-group', 'g2');
    await page.fill('#nt-subject', '工位网口不通'); await page.fill('#nt-desc', '测试');
    await page.click('#nt-submit'); await page.waitForURL(/tickets\/\d+/); await page.waitForTimeout(100);
    const id = +page.url().match(/tickets\/(\d+)/)[1];
    const t = (await db()).tickets.find(x => x.id === id);
    assert(['a5', 'a6', 'a7'].includes(t.assigneeId) && t.status === 'open', '应分配给网络组成员: ' + t.assigneeId);
  });

  await T('预置触发器：高管报障自动高优先级', async () => {
    const vip = (await db()).customers.find(c => c.level === '高管').id;
    await go('#/tickets'); await page.click('#btn-new');
    await page.selectOption('#nt-customer', vip); await page.fill('#nt-subject', '会议室投屏无法使用'); await page.fill('#nt-desc', 'x');
    await page.click('#nt-submit'); await page.waitForURL(/tickets\/\d+/); await page.waitForTimeout(100);
    const id = +page.url().match(/tickets\/(\d+)/)[1];
    const t = (await db()).tickets.find(x => x.id === id);
    assert(t.priority === 'high' && t.tags.includes('高管'), JSON.stringify(t));
  });

  await T('新建自定义触发器并生效（标题含“发票”→ 账务标签 + 低优先级）', async () => {
    await go('#/settings/triggers'); await page.click('#trg-new');
    await page.fill('#trg-name', '发票类工单打标签');
    await page.selectOption('#conds .c-op', 'contains'); await page.fill('#conds .c-val', '发票');
    await page.fill('#acts .a-val', '账务');
    await page.click('#add-act'); await page.locator('#acts .a-type').nth(1).selectOption('set_priority');
    await page.locator('#acts .a-val').nth(1).selectOption('low');
    await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.ok');
    assert((await text('#trg-table')).includes('发票类工单打标签'));
    await go('#/tickets'); await page.click('#btn-new');
    await page.selectOption('#nt-customer', await normalCust()); await page.fill('#nt-subject', '申请补开发票'); await page.fill('#nt-desc', 'x');
    await page.click('#nt-submit'); await page.waitForURL(/tickets\/\d+/);
    const id = +page.url().match(/tickets\/(\d+)/)[1];
    const t = (await db()).tickets.find(x => x.id === id);
    assert(t.tags.includes('账务'), JSON.stringify(t.tags));
  });

  await T('停用触发器后不再执行', async () => {
    await go('#/settings/triggers');
    const row = page.locator('#trg-table tr', { hasText: '发票类工单打标签' });
    await row.locator('.switch').click(); await page.waitForSelector('.toast.ok');
    const r = (await db()).triggers.find(x => x.name === '发票类工单打标签');
    assert(r.enabled === false && r.runs === 1, JSON.stringify(r));
  });

  const openIds = async () => (await db()).tickets.filter(t => t.status === 'open' && !t.mergedInto).map(t => t.id);
  await T('快捷回复：变量替换 + 自动设置状态', async () => {
    const tid = (await openIds())[0];
    await go('#/tickets/' + tid);
    await page.selectOption('#macro-sel', 'm3'); await page.waitForTimeout(100);
    const body = await page.inputValue('#reply-body');
    const d = await db(); const cname = d.customers.find(c => c.id === d.tickets.find(t => t.id === tid).customerId).name;
    assert(body.includes(cname) && !body.includes('{{'), body);
    assert((await page.inputValue('#reply-status')) === 'solved');
    await page.click('#btn-send'); await page.waitForTimeout(100);
    assert((await text('.page-head .st')) === '已解决');
  });

  await T('快捷回复附带动作：转技术支持组 + 已升级标签', async () => {
    const d0 = await db(); const target = d0.tickets.find(t => t.status === 'open' && t.groupId !== 'g2' && !t.tags.includes('已升级'));
    await go('#/tickets/' + target.id);
    await page.selectOption('#macro-sel', 'm4'); await page.waitForTimeout(100);
    const t = (await db()).tickets.find(x => x.id === target.id);
    assert(t.groupId === 'g2' && t.tags.includes('已升级'), JSON.stringify(t));
  });

  await T('新建快捷回复', async () => {
    await go('#/settings/macros'); await page.click('#mac-new');
    await page.fill('#mac-name', '测试宏'); await page.fill('#mac-body', '您好 {{customer.name}}，工单 {{ticket.id}} 处理中');
    await page.selectOption('#mac-status', 'pending'); await page.click('.modal [data-ok]');
    await page.waitForSelector('.toast.ok'); assert((await text('#mac-table')).includes('测试宏'));
  });

  await T('知识库：新建文章 → 列表 → 搜索', async () => {
    await go('#/kb'); await page.click('#kb-new'); await page.waitForSelector('#kb-title');
    await page.fill('#kb-title', '如何重置登录密码'); await page.fill('#kb-body', '## 步骤\n1. 点击忘记密码\n2. 输入邮箱');
    await page.click('#kb-save'); await page.waitForURL(/kb\/art/);
    assert((await page.locator('.kb-art h2').innerText()) === '步骤');
    await go('#/kb?q=' + encodeURIComponent('如何重置'));
    assert((await page.locator('#kb-table tbody tr').count()) === 1);
  });

  await T('工单回复中插入知识库文章', async () => {
    await go('#/tickets/' + (await openIds())[2]);
    await page.click('#btn-kb-insert'); await page.locator('[data-pick]').first().click();
    assert((await page.inputValue('#reply-body')).includes('参考文章《'));
  });

  await T('数据报表：KPI、趋势、工程师绩效、时间范围切换、导出', async () => {
    await go('#/reports?days=30');
    const c30 = Number(await text('#rep-created'));
    assert(c30 > 100, 'c30 ' + c30);
    assert((await page.locator('#agent-perf tbody tr').count()) >= 5, 'agent rows');
    await page.selectOption('#rep-days', '7'); await page.waitForTimeout(150);
    const c7 = Number(await text('#rep-created'));
    assert(c7 <= c30 && c7 > 0, c7 + ' vs ' + c30);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#rep-export')]);
    const fn = await dl.suggestedFilename(); assert(fn.includes('工程师绩效'), fn);
  });

  await T('工单字段：新增下拉自定义字段并出现在新建工单表单', async () => {
    await go('#/settings/fields'); await page.click('#cf-new');
    await page.fill('#cf-label', '影响范围'); await page.selectOption('#cf-type', 'select'); await page.fill('#cf-opts', '单用户\n部分用户\n全部用户');
    await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.ok');
    await go('#/tickets'); await page.click('#btn-new');
    assert((await text('.modal')).includes('影响范围')); await page.click('.modal [data-close]');
  });

  await T('系统设置：修改门户标题', async () => {
    await go('#/settings/general'); await page.fill('#gen-portal-title', '永联服务中心-测试'); await page.click('#gen-save');
    await page.waitForSelector('.toast.ok');
  });

  let portalTicket;
  await T('员工门户：首页 + 知识库搜索 + 文章浏览计数', async () => {
    await go('#/portal');
    assert((await page.locator('body').innerText()).includes('永联服务中心-测试'));
    await page.fill('#pt-q', 'VPN'); await page.press('#pt-q', 'Enter'); await page.waitForTimeout(150);
    const before = (await db()).articles.find(a => a.id === 'art4').views;
    await page.locator('.pt-art', { hasText: 'VPN 连接失败' }).click(); await page.waitForTimeout(150);
    assert((await db()).articles.find(a => a.id === 'art4').views === before + 1);
  });

  await T('员工门户：提交工单（仅限公司邮箱，新员工自动建档）', async () => {
    await go('#/portal/new');
    await page.click('#pt-submit'); await page.waitForSelector('.toast.err');
    await page.fill('#pt-name', '门户访客'); await page.fill('#pt-email', 'visitor@gmail.com'); await page.selectOption('#pt-dept', '财务部');
    await page.fill('#pt-subject', 'x'); await page.fill('#pt-desc', 'x'); await page.click('#pt-submit');
    assert((await page.locator('.toast.err').last().innerText()).includes('公司邮箱'));
    await page.fill('#pt-email', 'visitor@yonlink.com');
    await page.fill('#pt-subject', '门户提交：系统登录后白屏'); await page.fill('#pt-desc', '一直白屏');
    await page.click('#pt-submit'); await page.waitForSelector('#pt-ticket-no');
    portalTicket = (await text('#pt-ticket-no')).replace('#', '');
    const d = await db(); const c = d.customers.find(x => x.email === 'visitor@yonlink.com'); assert(c.dept === '财务部');
    const t = d.tickets.find(x => x.id === +portalTicket);
    assert(c && t.customerId === c.id && t.channel === '网页表单', JSON.stringify(t));
  });

  await T('员工门户：查询我的工单', async () => {
    await go('#/portal/my?email=visitor@yonlink.com');
    assert((await page.locator('#pt-my-table tbody tr').count()) === 1);
    await go('#/portal/my?email=nobody@x.cn');
    assert((await page.locator('body').innerText()).includes('未找到'));
  });

  await T('工程师回复 → 员工门户可见（内部备注不可见）', async () => {
    await loginAdmin();
    await go('#/tickets/' + portalTicket);
    await page.click('[data-mode=internal]'); await page.fill('#reply-body', '机密备注XYZ'); await page.click('#btn-send'); await page.waitForTimeout(100);
    await page.click('[data-mode=public]'); await page.fill('#reply-body', '请清除缓存后重试'); await page.selectOption('#reply-status', 'solved'); await page.click('#btn-send'); await page.waitForTimeout(100);
    await go('#/portal/my?email=visitor@yonlink.com'); await go('#/portal/t/' + portalTicket);
    const body = await page.locator('.timeline').innerText();
    assert(body.includes('请清除缓存后重试') && !body.includes('机密备注XYZ'), body);
  });

  await T('员工门户：满意度评价（差评通知受理人）', async () => {
    await page.click('#pt-rate'); await page.waitForSelector('.toast.err');
    await page.locator('#pt-stars span[data-s="2"]').click(); await page.fill('#pt-rate-comment', '还是有问题');
    await page.click('#pt-rate'); await page.waitForTimeout(150);
    const d = await db(); const t = d.tickets.find(x => x.id === +portalTicket);
    assert(t.rating.score === 2, JSON.stringify(t.rating));
    assert(d.notifications.some(n => n.ticketId === t.id && n.text.includes('差评')));
  });

  await T('客户回复已解决工单 → 触发器重新打开', async () => {
    await page.fill('#pt-reply', '问题又出现了'); await page.click('#pt-send'); await page.waitForTimeout(150);
    assert((await text('#pt-status')) === '处理中', await text('#pt-status'));
  });

  await T('客户确认关闭工单', async () => {
    await loginAdmin(); await go('#/tickets/' + portalTicket); await page.click('#btn-solve'); await page.waitForTimeout(100);
    await go('#/portal/t/' + portalTicket); await page.click('#pt-confirm'); await page.waitForTimeout(150);
    assert((await text('#pt-status')) === '已关闭' && !(await page.$('#pt-reply')));
  });

  await T('门户越权访问他人工单被拒绝', async () => {
    await go('#/portal/t/10020');
    assert((await page.locator('body').innerText()).includes('无权查看'));
  });

  await T('已解决工单超期自动关闭', async () => {
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('yonlink-ticket-db')); const t = d.tickets.find(x => x.status === 'solved'); t.solvedAt = Date.now() - 10 * 86400000; window.__autoId = t.id; localStorage.setItem('yonlink-ticket-db', JSON.stringify(d)); sessionStorage.setItem('autoId', t.id); });
    await page.reload(); await page.waitForTimeout(200);
    const id = +(await page.evaluate(() => sessionStorage.getItem('autoId')));
    assert((await db()).tickets.find(x => x.id === id).status === 'closed');
  });

  await T('数据导出 JSON / 重置演示数据', async () => {
    await loginAdmin(); await go('#/settings/general');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#data-export')]);
    assert((await dl.suggestedFilename()).endsWith('.json'));
    await page.click('#data-reset'); await page.click('.modal [data-ok]'); await page.waitForTimeout(200);
    assert((await db()).tickets.length === 180);
    assert(await page.$('#login-form'), '重置后应要求重新登录');
  });

  await T('停用账号后会话立即失效', async () => {
    await loginAs('admin@yonlink.com');
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('yonlink-ticket-db')); d.agents.find(a => a.id === 'a1').disabled = true; localStorage.setItem('yonlink-ticket-db', JSON.stringify(d)); });
    await page.reload(); await page.waitForTimeout(150);
    assert(await page.$('#login-form'));
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('yonlink-ticket-db')); d.agents.find(a => a.id === 'a1').disabled = false; localStorage.setItem('yonlink-ticket-db', JSON.stringify(d)); });
    await page.reload();
  });

  await T('普通工程师看不到管理类菜单', async () => {
    await loginAs('limingzhe@yonlink.com');
    const nav = await text('#nav');
    assert(!nav.includes('SLA 策略') && !nav.includes('系统设置') && nav.includes('快捷回复'), nav);
  });
};

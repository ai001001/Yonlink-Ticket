/* 核心功能测试 */
module.exports = async ({ page, base, T, assert, PWD, loginAs }) => {
  const go = async h => { await page.goto(base + h); await page.waitForTimeout(150); };
  const text = s => page.locator(s).first().innerText();
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('yonlink-ticket-db')));

  await T('测试数据已生成（9 技能组/23 工程师/60 员工/180 工单）', async () => {
    const d = await db();
    assert(d.agents.length === 23 && d.groups.length === 9 && d.customers.length === 60 && d.tickets.length === 180, `${d.agents.length}/${d.customers.length}/${d.tickets.length}`);
    assert(d.messages.length > 400, 'messages ' + d.messages.length);
  });

  await T('登录页不显示任何密码，输入框为空', async () => {
    const html = await page.content();
    assert(!html.includes(PWD) && !html.includes('123456') && !/密码均为/.test(html), '页面含密码');
    assert((await page.inputValue('#login-pwd')) === '', '密码框应为空');
  });

  await T('数据中不保存明文密码，仅保存加盐散列', async () => {
    const raw = await page.evaluate(() => localStorage.getItem('yonlink-ticket-db'));
    const d = JSON.parse(raw);
    assert(!raw.includes(PWD) && d.agents.every(a => !('password' in a) && /^[0-9a-f]{64}$/.test(a.pwdHash)));
    assert(await page.evaluate(() => U.HASH_ROUNDS >= 500), '迭代散列');
    assert(new Set(d.agents.map(a => a.pwdHash)).size === d.agents.length, '相同密码不同账号散列应不同');
  });

  await T('工程师职级与技能组覆盖完整', async () => {
    const d = await db();
    for (const t of ['初级工程师', '中级工程师', '高级工程师', '副高级工程师', '资深工程师', '专家', '资深专家', '架构师', '资深架构师']) assert(d.agents.some(a => a.title === t), '缺少职级 ' + t);
    for (const g of ['桌面支持组', '呼叫中心组', '账号组', '网络组', '安全组', '数据库组', '软件开发组', '大数据组', '虚拟化组']) assert(d.groups.some(x => x.name === g), '缺少 ' + g);
    assert(d.customers.every(c => c.dept && !('company' in c)), '员工应只有部门，无公司');
  });

  await T('测试账号点击填充：只填随机占位符，不含明文密码', async () => {
    await page.selectOption('#login-pick', 'chensiyuan@yonlink.com');
    const v = await page.inputValue('#login-pwd');
    assert((await page.inputValue('#login-email')) === 'chensiyuan@yonlink.com' && v.length === 16 && v !== PWD, '占位符: ' + v);
    assert((await text('#login-hint')).includes('安全填充'));
    const html = await page.content(); assert(!html.includes(PWD));
    await page.selectOption('#login-pick', 'zhouting@yonlink.com');
    assert((await page.inputValue('#login-pwd')) !== v, '每次占位符随机');
    await page.fill('#login-email', ''); assert((await page.inputValue('#login-pwd')) === '', '修改邮箱后清空占位');
  });

  await T('错误密码登录失败并提示剩余次数', async () => {
    await page.fill('#login-email', 'admin@yonlink.com'); await page.fill('#login-pwd', 'wrong'); await page.click('#login-btn');
    await page.waitForSelector('.toast.err'); assert((await page.locator('.toast.err').last().innerText()).includes('还可尝试'));
    assert(!(await page.$('.layout')));
  });

  await T('连续 5 次错误锁定账号（正确密码也无法登录）', async () => {
    for (let i = 0; i < 5; i++) { await page.fill('#login-email', 'luochen@yonlink.com'); await page.fill('#login-pwd', 'Bad#Pass' + i); await page.click('#login-btn'); await page.waitForTimeout(60); }
    await page.fill('#login-email', 'luochen@yonlink.com'); await page.fill('#login-pwd', PWD); await page.click('#login-btn'); await page.waitForTimeout(100);
    assert((await page.locator('.toast.err').last().innerText()).includes('锁定'));
    assert(!(await page.$('.layout')));
  });

  await T('点击填充后可直接登录，并写入审计日志', async () => {
    await page.selectOption('#login-pick', 'zhouting@yonlink.com'); await page.click('#login-btn');
    await page.waitForSelector('#kpi-mine');
    assert((await text('.page-head h2')).includes('周婷'));
    const d = await db(); assert(d.audit.some(a => a.action === '登录成功' && a.by === 'a10' && a.detail.includes('快捷')));
    await page.click('#user-chip'); await page.click('#btn-logout'); await page.waitForSelector('#login-form');
  });

  await T('手动修改占位密码后按输入的密码校验', async () => {
    await page.selectOption('#login-pick', 'zhouting@yonlink.com'); await page.fill('#login-pwd', 'Wrong#Pwd9x7');
    await page.click('#login-btn'); await page.waitForSelector('.toast.err'); assert(!(await page.$('.layout')));
  });

  await T('管理员登录进入工作台', async () => {
    await page.fill('#login-email', 'admin@yonlink.com'); await page.fill('#login-pwd', PWD); await page.click('#login-btn');
    await page.waitForSelector('#kpi-mine');
    assert((await text('.page-head h2')).includes('系统管理员'));
    assert(Number(await text('#kpi-unassigned')) > 0, '未分配数应 > 0');
    assert((await text('#user-chip')).includes('资深架构师'));
  });

  await T('工单列表分页展示 20 条', async () => {
    await go('#/tickets?view=all');
    assert(await page.locator('#ticket-table tbody tr').count() === 20);
    await page.click('#pg-next'); await page.waitForTimeout(100);
    assert((await text('.pager')).includes('第 2 /'));
  });

  await T('按优先级筛选：紧急', async () => {
    await go('#/tickets?view=all');
    await page.selectOption('#filter-form select[name=priority]', 'urgent');
    await page.click('#filter-form button.primary'); await page.waitForTimeout(150);
    const prs = await page.locator('#ticket-table tbody .pr').allInnerTexts();
    assert(prs.length > 0 && prs.every(p => p === '紧急'), prs.join(','));
  });

  await T('排序：按编号升序', async () => {
    await go('#/tickets?view=all&sort=id&dir=asc');
    const first = await page.locator('#ticket-table tbody tr').first().getAttribute('data-id');
    assert(first === '10001', first);
  });

  await T('全局搜索工单编号直接跳转', async () => {
    await page.fill('#global-q', '10005'); await page.press('#global-q', 'Enter');
    await page.waitForURL(/tickets\/10005/); await page.waitForSelector('.page-head h2:has-text("#10005")', { timeout: 3000 });
  });

  await T('关键字搜索', async () => {
    await go('#/tickets?view=all&q=' + encodeURIComponent('VPN'));
    const s = await page.locator('#ticket-table .subject').allInnerTexts();
    assert(s.length > 0 && s.every(x => x.includes('VPN')), s.join(','));
  });

  let newId;
  await T('新建工单（必填校验 + 创建成功）', async () => {
    await go('#/tickets'); await page.click('#btn-new');
    await page.click('#nt-submit'); await page.waitForSelector('.toast.err');
    const norm = (await db()).customers.find(c => c.level === '普通员工').id;
    await page.selectOption('#nt-customer', norm);
    await page.fill('#nt-subject', '自动化测试：系统无法导出报表');
    await page.fill('#nt-desc', '点击导出按钮无响应');
    await page.selectOption('#nt-priority', 'high');
    await page.fill('#nt-tags', '测试,需回访');
    await page.click('#nt-submit');
    await page.waitForURL(/tickets\/\d+/);
    newId = page.url().match(/tickets\/(\d+)/)[1];
    assert(newId === '10181', newId);
    assert((await text('.st')) === '新建');
    assert((await page.locator('#tag-box .tag').count()) === 2);
  });

  await T('回复客户：首次响应 + 状态变为处理中 + 自动分配', async () => {
    await page.fill('#reply-body', '您好，已收到，正在排查。'); await page.click('#btn-send');
    await page.waitForSelector('.toast.ok');
    const t = (await db()).tickets.find(x => x.id === +newId);
    assert(t.status === 'open' && t.firstReplyAt && t.assigneeId === 'a1', JSON.stringify(t));
    assert((await page.locator('#timeline').innerText()).includes('已收到，正在排查'));
  });

  await T('内部备注', async () => {
    await page.click('[data-mode=internal]'); await page.fill('#reply-body', '内部：需技术确认'); await page.click('#btn-send');
    await page.waitForSelector('.msg.internal');
    assert((await page.locator('.msg.internal .text').last().innerText()).includes('需技术确认'));
    await page.click('[data-mode=public]');
  });

  await T('修改受理人与优先级，生成操作日志', async () => {
    await page.selectOption('#p-assignee', 'a5'); await page.waitForTimeout(100);
    await page.selectOption('#p-priority', 'urgent'); await page.waitForTimeout(100);
    const tl = await page.locator('#timeline').innerText();
    assert(tl.includes('受理人：系统管理员 → 陈思远') && tl.includes('优先级：高 → 紧急'), tl.slice(-300));
    const d = await db();
    assert(d.notifications.some(n => n.agentId === 'a5' && n.ticketId === +newId), '受理人应收到通知');
  });

  await T('添加/删除标签', async () => {
    await page.fill('#tag-input', 'Bug'); await page.click('#tag-add'); await page.waitForTimeout(100);
    assert((await page.locator('#tag-box').innerText()).includes('Bug'));
    await page.click('[data-rmtag="测试"]'); await page.waitForTimeout(100);
    assert(!(await page.locator('#tag-box').innerText()).includes('测试'));
  });

  await T('回复并设为待回复 → 模拟客户回复自动转处理中', async () => {
    await page.fill('#reply-body', '请提供截图'); await page.selectOption('#reply-status', 'pending'); await page.click('#btn-send');
    await page.waitForTimeout(100); assert((await text('.page-head .st')) === '待回复');
    await page.click('#btn-sim-cust'); await page.click('.modal [data-ok]'); await page.waitForTimeout(100);
    assert((await text('.page-head .st')) === '处理中');
  });

  await T('标记已解决 / 关闭 / 重新打开', async () => {
    await page.click('#btn-solve'); await page.waitForTimeout(100);
    assert((await text('.page-head .st')) === '已解决');
    await page.click('#btn-close'); await page.click('.modal [data-ok]'); await page.waitForTimeout(100);
    assert((await text('.page-head .st')) === '已关闭' && !(await page.$('#reply-body')));
    await page.click('#btn-reopen'); await page.waitForTimeout(100);
    assert((await text('.page-head .st')) === '处理中');
  });

  await T('关注工单并出现在「我关注的」视图', async () => {
    await page.click('#btn-follow'); await go('#/tickets?view=following');
    assert((await page.locator('#ticket-table tbody tr').count()) === 1);
  });

  await T('批量分配未分配工单', async () => {
    await go('#/tickets?view=unassigned');
    const cnt = async () => Number(await page.locator('.views a[data-view=unassigned] .cnt').innerText());
    const before = await cnt();
    await page.locator('.row-chk').nth(0).check(); await page.waitForTimeout(80);
    await page.locator('.row-chk').nth(1).check(); await page.waitForTimeout(80);
    await page.selectOption('#bulk-assignee', 'a3'); await page.waitForTimeout(150);
    const after = await cnt();
    assert(after === before - 2, `${before} -> ${after}`);
    const d = await db(); assert(d.tickets.filter(t => t.assigneeId === 'a3').length > 0);
  });

  await T('合并工单', async () => {
    await go('#/tickets?view=all&sort=id&dir=asc');
    await page.locator('.row-chk').nth(0).check(); await page.waitForTimeout(80);
    await page.locator('.row-chk').nth(1).check(); await page.waitForTimeout(80);
    await page.click('#bulk-merge'); await page.click('.modal [data-ok]');
    await page.waitForURL(/tickets\/10001/);
    assert((await page.locator('#timeline').innerText()).includes('已合并工单 #10002'));
    const t2 = (await db()).tickets.find(x => x.id === 10002);
    assert(t2.mergedInto === 10001 && t2.status === 'closed');
  });

  await T('导出 CSV', async () => {
    await go('#/tickets?view=all');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-export')]);
    const p = await dl.path(); const c = require('fs').readFileSync(p, 'utf8');
    assert(c.includes('编号') && c.split('\n').length > 150, 'lines ' + c.split('\n').length);
  });

  await T('新建客户（校验邮箱重复）并查看详情', async () => {
    await go('#/customers'); await page.click('#btn-new-cust');
    await page.fill('#cu-name', '测试客户'); await page.fill('#cu-email', 'emp001@yonlink.com');
    await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.err');
    await page.fill('#cu-email', 'tester@example.org'); await page.selectOption('#cu-dept', '法务部');
    await page.click('.modal [data-ok]'); await page.waitForURL(/customers\/c/);
    assert((await text('.page-head h2')) === '测试客户');
  });

  await T('从客户详情新建工单', async () => {
    await page.click('#btn-cust-ticket');
    assert((await page.inputValue('#nt-customer')).startsWith('c'));
    await page.fill('#nt-subject', '客户详情页建单'); await page.fill('#nt-desc', '测试'); await page.click('#nt-submit');
    await page.waitForURL(/tickets\/\d+/);
    assert((await page.locator('.card-b b').filter({ hasText: '测试客户' }).count()) > 0);
  });

  await T('客户搜索', async () => {
    await go('#/customers?q=' + encodeURIComponent('tester@example'));
    assert((await page.locator('.tbl tbody tr').count()) === 1);
  });

  await T('团队：密码复杂度校验 + 新建工程师', async () => {
    await go('#/team'); await page.click('#btn-new-agent');
    await page.fill('#ag-name', '测试客服'); await page.fill('#ag-email', 'qa@yonlink.com');
    await page.selectOption('#ag-title', '副高级工程师');
    await page.locator('.modal .grp').first().check();
    for (const weak of ['qa123', 'Qa@Lm7v!K2', 'Abcd@1234xyZ', 'Qa@aaa1x2y3Z', 'Qa@Lm7v K92x', 'Password@123x', 'Qa@Yonlink9x!', 'Qa@1a1a1a1a!']) {
      await page.fill('#ag-pwd', weak); await page.click('.modal [data-ok]'); await page.waitForTimeout(60);
      assert(await page.$('.modal'), '弱密码不应保存：' + weak);
    }
    await page.fill('#ag-pwd', 'Qa#Lm7v!Kp92'); await page.click('.modal [data-ok]');
    await page.waitForSelector('.toast.ok');
    assert((await page.locator('#agent-table').innerText()).includes('qa@yonlink.com'));
  });

  await T('按技能组 / 职级筛选工程师', async () => {
    await go('#/team?group=g5'); const t = await page.locator('#agent-table tbody').innerText();
    assert(t.includes('林峰') && t.includes('何静') && !t.includes('陈思远'), t);
    await go('#/team?title=' + encodeURIComponent('资深专家'));
    assert((await page.locator('#agent-table tbody tr').count()) === 1);
  });

  await T('新账号首次登录强制修改密码', async () => {
    await loginAs('qa@yonlink.com', 'Qa#Lm7v!Kp92');
    await page.waitForSelector('#pwd-form');
    await page.mouse.click(5, 5); await page.waitForTimeout(80); assert(await page.$('#pwd-form'), '强制改密弹窗不可关闭');
    await page.fill('#pwd-old', 'Qa#Lm7v!Kp92'); await page.fill('#pwd-new', 'short'); await page.fill('#pwd-new2', 'short'); await page.click('#pwd-save');
    await page.waitForSelector('.toast.err');
    await page.fill('#pwd-new', 'Nq@Secure2027'); await page.fill('#pwd-new2', 'Nq@Secure2027'); await page.click('#pwd-save');
    await page.waitForSelector('.toast.ok'); assert(!(await page.$('#pwd-form')));
    assert((await text('.page-head h2')).includes('测试客服'));
    await go('#/team'); assert(!(await page.$('#btn-new-agent')), '普通工程师无团队编辑权限');
  });

  await T('用新密码重新登录，旧密码失效', async () => {
    await loginAs('qa@yonlink.com', 'Nq@Secure2027');
    assert(!(await page.$('#pwd-form')));
    await page.click('#user-chip'); await page.click('#btn-logout');
    await page.fill('#login-email', 'qa@yonlink.com'); await page.fill('#login-pwd', 'Qa#Lm7v!Kp92'); await page.click('#login-btn');
    await page.waitForSelector('.toast.err');
  });

  await T('用户菜单修改密码（校验当前密码与一致性）', async () => {
    await loginAs('qa@yonlink.com', 'Nq@Secure2027');
    await page.click('#user-chip'); await page.click('#btn-chpwd');
    await page.fill('#pwd-old', 'Wrong#Pass1'); await page.fill('#pwd-new', 'Zz@Change2028'); await page.fill('#pwd-new2', 'Zz@Change2028'); await page.click('#pwd-save');
    await page.waitForSelector('.toast.err');
    await page.fill('#pwd-old', 'Nq@Secure2027'); await page.fill('#pwd-new2', 'Zz@Change2029'); await page.click('#pwd-save');
    assert((await page.locator('.toast.err').last().innerText()).includes('不一致'));
    await page.fill('#pwd-new2', 'Zz@Change2028'); await page.click('#pwd-save'); await page.waitForSelector('.toast.ok');
  });

  await T('通知中心：查看并跳转', async () => {
    await loginAs('chensiyuan@yonlink.com');
    await page.click('#notif-btn'); await page.waitForSelector('.notif-list');
    await page.locator('.notif-list .item').first().click();
    await page.waitForURL(/tickets\/\d+/);
  });

  await T('切换在线状态', async () => {
    await page.click('#user-chip'); await page.click('[data-st=away]'); await page.waitForTimeout(100);
    assert((await page.locator('#user-chip').innerText()).includes('离开'));
    await loginAs('admin@yonlink.com');
  });
};

/* 工作日历 SLA、父子工单、工单模板、资产导入、多语言 */
const fs = require('fs'), path = require('path'), os = require('os');
module.exports = async ({ page, base, T, assert, loginAs }) => {
  const go = async h => { await page.goto(base + h); await page.waitForTimeout(150); };
  const text = s => page.locator(s).first().innerText();
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('yonlink-ticket-db')));
  const ok = () => page.waitForSelector('.toast.ok');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yl-imp-'));
  await loginAs('admin@yonlink.com');

  await T('工作时间 SLA：跨下班、周末、节假日、调休正确计时', async () => {
    const r = await page.evaluate(() => {
      const p = { calendar: 'business' }, f = s => new Date(s).getTime(), o = t => U.fmt(t);
      return [
        o(SLA.due(f('2026-12-14T10:00:00'), 120, p)),   // 周一 10:00 + 2h = 12:00
        o(SLA.due(f('2026-12-14T17:00:00'), 120, p)),   // 周一 17:00 + 2h → 周二 10:00
        o(SLA.due(f('2026-12-18T17:30:00'), 60, p)),    // 周五 17:30 + 1h → 周一 09:30
        o(SLA.due(f('2026-12-19T08:00:00'), 30, p)),    // 周六 → 周一 09:30
        o(SLA.due(f('2026-12-31T17:00:00'), 120, p)),   // 12/31 周四 17:00 + 2h：元旦 1/1 休 → 1/4 周一 10:00
        o(SLA.due(f('2027-02-19T17:00:00'), 120, p)),   // 周五 17:00 +2h → 2/20 周六调休上班 10:00
        o(SLA.due(f('2026-12-14T10:00:00'), 120, { calendar: '24x7' }))
      ];
    });
    const exp = ['2026-12-14 12:00', '2026-12-15 10:00', '2026-12-21 09:30', '2026-12-21 09:30', '2027-01-04 10:00', '2027-02-20 10:00', '2026-12-14 12:00'];
    assert(JSON.stringify(r) === JSON.stringify(exp), JSON.stringify(r));
  });

  await T('SLA 策略可切换计时方式；工作日历保存与校验', async () => {
    await go('#/settings/sla');
    assert((await page.inputValue('#sla-table tr[data-id=s1] [data-k=calendar]')) === '24x7' && (await page.inputValue('#sla-table tr[data-id=s3] [data-k=calendar]')) === 'business');
    await page.selectOption('#sla-table tr[data-id=s4] [data-k=calendar]', '24x7'); await page.click('#sla-save'); await ok();
    assert((await db()).slaPolicies.find(p => p.id === 's4').calendar === '24x7');
    await page.fill('#bh-end', '08:00'); await page.click('#bh-save'); await page.waitForSelector('.toast.err');
    await page.fill('#bh-end', '17:30'); await page.fill('#bh-hol', '2027-01-01 元旦\n2027/13/01 错误'); await page.click('#bh-save');
    assert((await page.locator('.toast.err').last().innerText()).includes('日期格式'));
    await page.fill('#bh-hol', '2027-01-01 元旦\n2027-10-01 国庆节'); await page.click('#bh-save'); await ok();
    const c = (await db()).settings.businessHours; assert(c.end === '17:30' && c.holidays.length === 2, JSON.stringify(c));
    assert((await text('#bh-preview')).includes('响应截止'));
  });

  let parent, c1, c2;
  await T('拆分子工单：自动分配到所选技能组', async () => {
    const d = await db(); parent = d.tickets.find(t => t.status === 'open' && !t.parentId && t.groupId === 'g1').id;
    await go('#/tickets/' + parent); await page.click('#btn-split');
    await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.err');
    await page.selectOption('#sub-group', 'g2'); await page.fill('#sub-desc', '检查交换机端口'); await page.click('.modal [data-ok]'); await ok();
    await page.click('#btn-split'); await page.selectOption('#sub-group', 'g3'); await page.fill('#sub-desc', '重置域账号'); await page.click('.modal [data-ok]'); await ok();
    const d2 = await db(); const cs = d2.tickets.filter(t => t.parentId === parent); [c1, c2] = cs.map(t => t.id);
    assert(cs.length === 2 && cs[0].groupId === 'g2' && ['a5', 'a6', 'a7'].includes(cs[0].assigneeId) && cs[1].groupId === 'g3', JSON.stringify(cs.map(t => [t.groupId, t.assigneeId])));
    assert((await text('#sub-panel')).includes('0/2'));
  });

  await T('子工单未完成时不能解决主工单', async () => {
    await page.click('#btn-solve'); await page.waitForTimeout(150);
    assert((await page.locator('.toast.err').last().innerText()).includes('子工单'));
    assert((await db()).tickets.find(t => t.id === parent).status !== 'solved');
  });

  await T('子工单显示主工单；全部完成后通知主工单', async () => {
    await go('#/tickets/' + c1); assert((await text('#sub-panel')).includes('#' + parent));
    await page.click('#btn-solve'); await ok();
    await go('#/tickets/' + c2); await page.click('#btn-solve'); await ok();
    const d = await db();
    assert(d.messages.some(m => m.ticketId === parent && m.body.includes('子工单已完成')), '主工单应有提示');
    await go('#/tickets/' + parent); assert((await text('#sub-panel')).includes('2/2'));
    await page.click('#btn-solve'); await ok();
    assert((await db()).tickets.find(t => t.id === parent).status === 'solved');
  });

  await T('工单模板：新建时套用', async () => {
    await go('#/tickets'); await page.click('#btn-new');
    await page.selectOption('#nt-template', 'tpl4');
    assert((await page.inputValue('#nt-subject')) === '安全事件：' && (await page.inputValue('#nt-priority')) === 'urgent' && (await page.inputValue('#nt-group')) === 'g5');
    assert((await page.inputValue('#nt-desc')).includes('事件类型'));
    await page.click('.modal [data-close]');
  });

  await T('工单模板：新增与名称重复校验', async () => {
    await go('#/settings/templates'); assert((await page.locator('#tpl-table tbody tr').count()) === 4);
    await page.click('#tpl-new'); await page.fill('#tpl-name', '网络故障'); await page.fill('#tpl-desc', 'x'); await page.click('.modal [data-ok]');
    assert((await page.locator('.toast.err').last().innerText()).includes('已存在'));
    await page.fill('#tpl-name', '打印机故障'); await page.fill('#tpl-desc', '打印机型号：\n故障现象：'); await page.click('.modal [data-ok]'); await ok();
    assert((await page.locator('#tpl-table tbody tr').count()) === 5);
  });

  await T('资产导入：UTF-8 CSV 校验与导入', async () => {
    const used = (await db()).assets.find(a => a.ip).ip;
    const csv = '\ufeff名称,类型,型号/配置,使用人邮箱,IP,位置,维护组,状态,保修到期,备注\n导入笔记本-01,笔记本,ThinkPad T14,emp001@yonlink.com,10.30.1.1,A 座 5F,桌面支持组,在用,2029-12-31,\n导入服务器-01,服务器,"16C/64G, SSD",,10.30.1.2,数据中心,虚拟化组,在用,,含逗号\n错误行,手机,,,999.1.1.1,,未知组,丢失,,\n重复IP,台式机,,nobody@yonlink.com,' + used + ',,,,,\n';
    const f = path.join(tmp, 'assets.csv'); fs.writeFileSync(f, csv);
    const before = (await db()).assets.length;
    await go('#/assets'); await page.click('#as-import');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#imp-tpl')]); assert((await dl.suggestedFilename()).includes('资产导入模板'));
    await page.setInputFiles('#imp-file', f); await page.waitForSelector('#imp-table');
    assert((await text('#imp-valid')) === '2' && (await text('#imp-bad')) === '2', await text('#imp-preview'));
    const t = await text('#imp-table'); assert(t.includes('类型「手机」无效') && t.includes('IP 已被占用') && t.includes('未找到员工'), t);
    await page.click('#imp-ok'); await ok();
    const d = await db(); assert(d.assets.length === before + 2);
    const a = d.assets.find(x => x.name === '导入服务器-01'); assert(a.model === '16C/64G, SSD' && a.groupId === 'g9' && a.note === '含逗号', JSON.stringify(a));
    assert(d.assets.find(x => x.name === '导入笔记本-01').ownerId === 'c1');
  });

  await T('资产导入：Excel 默认 GBK 编码的 CSV', async () => {
    const gbk = await page.evaluate(() => 0); // 用 Node 生成 GBK 字节
    const iconv = (() => { try { return require('iconv-lite'); } catch (e) { return null; } })();
    let buf;
    if (iconv) buf = iconv.encode('名称,类型\nGBK资产,打印机\n', 'gbk');
    else buf = Buffer.from([0xc3, 0xfb, 0xb3, 0xc6, 0x2c, 0xc0, 0xe0, 0xd0, 0xcd, 0x0a, 0x47, 0x42, 0x4b, 0xd7, 0xca, 0xb2, 0xfa, 0x2c, 0xb4, 0xf2, 0xd3, 0xa1, 0xbb, 0xfa, 0x0a]); // "名称,类型\nGBK资产,打印机\n"
    const f = path.join(tmp, 'gbk.csv'); fs.writeFileSync(f, buf);
    await go('#/assets'); await page.click('#as-import'); await page.setInputFiles('#imp-file', f); await page.waitForSelector('#imp-table');
    assert((await text('#imp-table')).includes('GBK资产') && (await text('#imp-valid')) === '1', await text('#imp-preview'));
    await page.click('.modal [data-close]');
  });

  await T('英文界面：菜单、按钮、状态翻译，业务数据保留原文，可切回中文', async () => {
    await go('#/tickets'); await page.click('#user-chip'); await page.click('#btn-lang'); await page.waitForLoadState('load'); await page.waitForTimeout(500);
    assert((await page.evaluate(() => document.documentElement.lang)) === 'en');
    const nav = await text('#nav');
    for (const k of ['Dashboard', 'Tickets', 'Change Management', 'Assets (CMDB)', 'Audit Log']) assert(nav.includes(k), '缺少 ' + k);
    const head = await text('.page-head'); assert(head.includes('Tickets') && head.includes('New ticket'), head);
    assert((await text('#ticket-table thead')).includes('Subject'));
    const st = await page.locator('#ticket-table .st').first().innerText(); assert(['New', 'In progress', 'Pending', 'Solved', 'Closed'].includes(st), st);
    assert(/[\u4e00-\u9fa5]/.test(await page.locator('#ticket-table .subject').first().innerText()), '工单标题保持原文');
    await go('#/dashboard'); assert((await text('.page-head h2')).startsWith('Hi,'));
    await page.click('#user-chip'); await page.click('#btn-lang'); await page.waitForLoadState('load'); await page.waitForTimeout(400);
    assert((await page.evaluate(() => document.documentElement.lang)) === 'zh-CN' && (await text('#nav')).includes('工作台'));
  });

  await T('登录页与员工门户提供语言切换', async () => {
    await go('#/portal'); assert((await text('#pt-lang')).includes('English'));
    await page.evaluate(() => Store.logout()); await go('#/login'); assert((await text('#login-lang')).includes('English'));
    await loginAs('admin@yonlink.com');
  });
};

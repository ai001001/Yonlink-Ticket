/* ITSM（变更/问题/资产/值班）与界面（移动端/深色模式）测试 */
module.exports = async ({ page, base, T, assert, loginAs, PWD, browser }) => {
  const go = async h => { await page.goto(base + h); await page.waitForTimeout(150); };
  const text = s => page.locator(s).first().innerText();
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('yonlink-ticket-db')));
  const ok = async () => page.waitForSelector('.toast.ok');

  await loginAs('admin@yonlink.com');

  await T('ITSM 测试数据：资产/问题/变更/值班', async () => {
    const d = await db();
    assert(d.version >= 3 && d.assets.length > 80 && d.problems.length >= 5 && d.changes.length >= 8, `${d.assets.length}/${d.problems.length}/${d.changes.length}`);
    assert(d.oncall.length >= 9 * 28, 'oncall ' + d.oncall.length);
    assert(d.tickets.filter(t => t.assetId).length > 150, '工单应关联资产');
    for (const c of d.customers.filter(x => /^c\d+$/.test(x.id) && +x.id.slice(1) <= 60)) assert(d.assets.some(a => a.ownerId === c.id), '每位员工应有电脑');
    assert(d.assets.every(a => !a.name.includes('笔记本') || a.type === '笔记本'), '资产名称与类型一致');
  });

  await T('导航显示 ITSM 菜单，工作台显示待审批/问题/今日值班', async () => {
    const nav = await text('#nav');
    for (const k of ['变更管理', '问题管理', '资产 CMDB', '值班排班']) assert(nav.includes(k), k);
    await go('#/dashboard'); assert((await text('#dash-itsm')).includes('今日值班'));
  });

  /* ---------- 变更 ---------- */
  let chgId;
  await T('新建变更：必填校验 + 审批规则提示', async () => {
    await go('#/changes'); await page.click('#btn-new-chg');
    await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.err');
    await page.fill('#chg-title', '测试：网络组 DNS 服务器迁移');
    await page.selectOption('#chg-group', 'g2'); await page.selectOption('#chg-type', '普通'); await page.selectOption('#chg-risk', '高');
    assert((await text('#chg-rule')).includes('陈思远') && (await text('#chg-rule')).includes('系统管理员'), await text('#chg-rule'));
    await page.selectOption('#chg-risk', '中');
    assert(!(await text('#chg-rule')).includes('系统管理员'), '中风险普通变更只需组长');
    await page.selectOption('#chg-risk', '高');
    await page.fill('#chg-plan', '1. 新建 DNS\n2. 切换'); await page.fill('#chg-rollback', '切回旧 DNS');
    await page.click('.modal [data-ok]'); await page.waitForURL(/changes\/CHG-/);
    chgId = page.url().split('/').pop();
    assert(chgId === 'CHG-0010', chgId); assert((await text('#chg-status')) === '草稿');
  });

  await T('提交审批 → 生成组长 + CAB 审批人并通知', async () => {
    await page.click('[data-act=submit]'); await ok();
    assert((await text('#chg-status')) === '待审批');
    const c = (await db()).changes.find(x => x.id === chgId);
    assert(c.approvers.map(a => a.agentId).join() === 'a5,a1', JSON.stringify(c.approvers));
    assert((await db()).notifications.some(n => n.agentId === 'a5' && n.text.includes(chgId)));
  });

  await T('非审批人看不到审批按钮；驳回必须填写意见', async () => {
    await loginAs('wuhaotian@yonlink.com'); await go('#/changes/' + chgId);
    assert(!(await page.$('[data-act=approve]')), '普通工程师不应能审批');
    await loginAs('chensiyuan@yonlink.com'); await go('#/changes/' + chgId);
    await page.click('[data-act=reject]'); await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.err');
    await page.click('.modal [data-close]');
  });

  await T('组长批准后仍待管理员；管理员批准后变为已批准', async () => {
    await page.click('[data-act=approve]'); await page.click('.modal [data-ok]'); await ok();
    assert((await text('#chg-status')) === '待审批');
    await loginAs('admin@yonlink.com');
    assert(Number(await text('#kpi-approve')) >= 2, '管理员待审批数');
    await go('#/changes?view=approve'); assert((await page.locator('#chg-table').innerText()).includes(chgId));
    await go('#/changes/' + chgId); await page.click('[data-act=approve]'); await page.fill('#act-text', '同意，注意夜间实施'); await page.click('.modal [data-ok]'); await ok();
    assert((await text('#chg-status')) === '已批准');
  });

  await T('实施 → 失败回退须填原因 → 状态为失败已回退', async () => {
    await page.click('[data-act=start]'); await ok(); assert((await text('#chg-status')) === '实施中');
    await page.click('[data-act=fail]'); await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.err');
    await page.fill('#act-text', '新 DNS 解析异常，已切回'); await page.click('.modal [data-ok]'); await ok();
    assert((await text('#chg-status')) === '失败已回退');
    const c = (await db()).changes.find(x => x.id === chgId);
    assert(c.log.length >= 6 && c.result === '失败');
  });

  await T('标准变更提交后自动批准', async () => {
    await go('#/changes'); await page.click('#btn-new-chg');
    await page.fill('#chg-title', '标准变更：打印机驱动更新'); await page.selectOption('#chg-type', '标准'); await page.selectOption('#chg-group', 'g1');
    await page.fill('#chg-plan', '推送驱动'); await page.fill('#chg-rollback', '卸载驱动'); await page.click('.modal [data-ok]'); await page.waitForURL(/changes\/CHG-/);
    await page.click('[data-act=submit]'); await ok();
    assert((await text('#chg-status')) === '已批准');
  });

  await T('驳回后修改重新提交', async () => {
    await loginAs('liuzihan@yonlink.com');
    await go('#/changes'); await page.click('#btn-new-chg');
    await page.fill('#chg-title', '账号组：批量禁用离职账号'); await page.selectOption('#chg-group', 'g3'); await page.selectOption('#chg-risk', '中');
    await page.fill('#chg-plan', '脚本禁用'); await page.fill('#chg-rollback', '脚本启用'); await page.click('.modal [data-ok]'); await page.waitForURL(/changes\/CHG-/);
    const id = page.url().split('/').pop();
    await page.click('[data-act=submit]'); await ok();
    const c = (await db()).changes.find(x => x.id === id);
    assert(c.approvers.length === 1 && c.approvers[0].agentId === 'a1', '组长本人发起时由管理员审批: ' + JSON.stringify(c.approvers));
    await loginAs('admin@yonlink.com'); await go('#/changes/' + id);
    await page.click('[data-act=reject]'); await page.fill('#act-text', '请补充影响范围'); await page.click('.modal [data-ok]'); await ok();
    assert((await text('#chg-status')) === '已驳回');
    await loginAs('liuzihan@yonlink.com'); await go('#/changes/' + id);
    await page.click('[data-act=redo]'); await ok(); assert((await text('#chg-status')) === '草稿');
  });

  await T('变更日历显示计划变更', async () => {
    await go('#/changes?view=calendar');
    assert((await text('#content')).includes('变更日历') && (await page.locator('#content a[href^="#/changes/CHG-"]').count()) > 0);
  });

  /* ---------- 问题 ---------- */
  let prbId, tid;
  await T('从工单升级为问题并自动关联', async () => {
    await loginAs('admin@yonlink.com');
    const d = await db(); tid = d.tickets.find(t => t.status === 'open' && !t.problemId).id;
    await go('#/tickets/' + tid); await page.click('#btn-new-problem');
    await page.fill('#prb-title', '测试问题：多人反映系统卡顿'); await page.click('.modal [data-ok]');
    await page.waitForURL(/problems\/PRB-/); prbId = page.url().split('/').pop();
    assert(prbId === 'PRB-007', prbId); assert((await text('#prb-tickets')).includes('#' + tid));
    assert((await db()).tickets.find(t => t.id === tid).problemId === prbId);
  });

  await T('工单详情关联已有问题', async () => {
    const d = await db(); const t2 = d.tickets.find(t => t.status === 'open' && !t.problemId && t.id !== tid).id;
    await go('#/tickets/' + t2); await page.selectOption('#link-problem', prbId); await page.click('#btn-link-problem'); await ok();
    assert((await text('#itsm-panel')).includes(prbId));
    assert((await db()).problems.find(p => p.id === prbId).ticketIds.length === 2);
  });

  await T('填写根因 → 已知错误；生成知识库草稿', async () => {
    await go('#/problems/' + prbId); await page.click('#prb-edit');
    await page.fill('#prb-cause', '杀毒软件全盘扫描占用 CPU'); await page.fill('#prb-work', '调整扫描时间到夜间'); await page.click('.modal [data-ok]'); await ok();
    assert((await text('#prb-status')) === '已知错误');
    await page.click('#prb-kb'); await page.waitForURL(/kb\/art/);
    assert((await text('.kb-art')).includes('杀毒软件全盘扫描'));
  });

  await T('解决问题并批量解决关联工单', async () => {
    await go('#/problems/' + prbId); await page.click('#prb-resolve'); await page.click('.modal [data-ok]'); await ok();
    assert((await text('#prb-status')) === '已解决');
    const d = await db(); const p = d.problems.find(x => x.id === prbId);
    assert(p.ticketIds.every(id => d.tickets.find(t => t.id === id).status === 'solved'), '关联工单应已解决');
    assert(d.messages.some(m => m.ticketId === tid && m.body.includes(prbId)), '应回复员工');
  });

  /* ---------- 资产 ---------- */
  await T('资产列表筛选、搜索、分页', async () => {
    await go('#/assets?type=' + encodeURIComponent('网络设备'));
    assert((await page.locator('#asset-table tbody tr').count()) === 5);
    await go('#/assets?q=10.0.0.'); assert((await page.locator('#asset-table tbody tr').count()) >= 1);
    await go('#/assets'); assert((await page.locator('#asset-table tbody tr').count()) === 20);
    await page.click('#as-next'); await page.waitForTimeout(100); assert((await text('.pager')).includes('第 2 /'));
  });

  await T('新增资产：IP 格式与重复校验', async () => {
    await go('#/assets'); await page.click('#btn-new-asset');
    await page.fill('#as-name', '测试服务器'); await page.selectOption('#as-type', '服务器');
    await page.fill('#as-ip', '999.1'); await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.err');
    const used = (await db()).assets.find(a => a.ip).ip;
    await page.fill('#as-ip', used); await page.click('.modal [data-ok]'); await page.waitForTimeout(100);
    assert((await page.locator('.toast.err').allInnerTexts()).some(x => x.includes('占用')), '重复 IP 应被拒绝');
    await page.fill('#as-ip', '10.99.99.9'); await page.click('.modal [data-ok]'); await page.waitForURL(/assets\/AS-/);
    assert((await text('.page-head h2')).includes('测试服务器'));
  });

  await T('资产详情显示相关工单；工单可解除/关联资产', async () => {
    const d = await db(); const t = d.tickets.find(x => x.assetId && x.status === 'open');
    await go('#/assets/' + t.assetId); assert((await text('#asset-tickets')).includes('#' + t.id));
    await go('#/tickets/' + t.id); await page.click('[data-unlink=asset]'); await page.waitForTimeout(100);
    await page.selectOption('#link-asset', { index: 1 }); await page.click('#btn-link-asset'); await ok();
    assert((await db()).tickets.find(x => x.id === t.id).assetId, '应重新关联');
  });

  await T('工单发起变更并双向关联', async () => {
    const d = await db(); const t = d.tickets.find(x => x.status === 'open' && x.groupId === 'g9');
    await go('#/tickets/' + t.id); await page.click('#btn-new-change');
    await page.fill('#chg-title', '虚拟机扩容'); await page.fill('#chg-plan', '扩容'); await page.fill('#chg-rollback', '缩回');
    await page.click('.modal [data-ok]'); await page.waitForURL(/changes\/CHG-/);
    assert((await text('#content')).includes('#' + t.id));
    const d2 = await db(); assert(d2.tickets.find(x => x.id === t.id).changeIds.length >= 1);
  });

  /* ---------- 值班 ---------- */
  await T('值班表展示本周，可翻周', async () => {
    await go('#/oncall'); assert((await page.locator('#oncall-table tbody tr').count()) === 9);
    await page.click('text=下周 →'); await page.waitForTimeout(150); assert(page.url().includes('start='));
  });

  await T('组长只能调整本组排班，主备不能相同', async () => {
    await loginAs('chensiyuan@yonlink.com'); await go('#/oncall');
    const today = await page.evaluate(() => U.ymd(Date.now()));
    await page.click(`td[data-g=g1][data-d="${today}"]`); await page.waitForSelector('.toast.err');
    await page.click(`td[data-g=g2][data-d="${today}"]`);
    await page.selectOption('#oc-primary', 'a7'); await page.selectOption('#oc-backup', 'a7'); await page.click('.modal [data-ok]'); await page.waitForSelector('.toast.err');
    await page.selectOption('#oc-backup', 'a6'); await page.click('.modal [data-ok]'); await ok();
    const o = (await db()).oncall.find(x => x.groupId === 'g2' && x.date === today);
    assert(o.primary === 'a7' && o.backup === 'a6');
  });

  await T('触发器：监控告警工单分配给今日值班（主值班离线转备班）', async () => {
    await loginAs('admin@yonlink.com');
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('yonlink-ticket-db')); d.agents.find(a => a.id === 'a7').status = 'online'; localStorage.setItem('yonlink-ticket-db', JSON.stringify(d)); }); await page.reload();
    const create = async () => {
      await go('#/tickets'); await page.click('#btn-new');
      const cid = (await db()).customers.find(c => c.level === '普通员工').id;
      await page.selectOption('#nt-customer', cid); await page.selectOption('.modal select[name=channel]', '监控告警'); await page.selectOption('#nt-group', 'g2');
      await page.fill('#nt-subject', '核心交换机 CPU 告警'); await page.fill('#nt-desc', '监控自动创建'); await page.click('#nt-submit'); await page.waitForURL(/tickets\/\d+/);
      return (await db()).tickets.find(x => x.id === +page.url().match(/tickets\/(\d+)/)[1]);
    };
    const t1 = await create(); assert(t1.assigneeId === 'a7' && (await text('#timeline')).includes('值班分配→郑凯'), '应分配给主值班 a7: ' + t1.assigneeId);
    await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('yonlink-ticket-db')); d.agents.find(a => a.id === 'a7').status = 'offline'; localStorage.setItem('yonlink-ticket-db', JSON.stringify(d)); }); await page.reload();
    const t2 = await create(); const dd = await db(); assert(t2.assigneeId === 'a6', '主值班离线应转备班 a6: ' + t2.assigneeId + ' | ' + JSON.stringify(dd.oncall.filter(x => x.groupId === 'g2' && x.date === (new Date().toISOString().slice(0,10)))) + ' a7=' + dd.agents.find(a => a.id === 'a7').status + ' | ' + dd.messages.filter(m => m.ticketId === t2.id).map(m => m.body).join(' / '));
  });

  /* ---------- 界面 ---------- */
  await T('深色模式切换并记住选择', async () => {
    await go('#/dashboard');
    const before = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.click('#user-chip'); await page.click('#btn-theme'); await page.waitForTimeout(100);
    const after = await page.evaluate(() => document.documentElement.dataset.theme);
    assert(before !== after, before + '→' + after);
    await page.reload(); await page.waitForTimeout(100);
    assert((await page.evaluate(() => document.documentElement.dataset.theme)) === after, '刷新后保持');
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert(after === 'dark' ? bg === 'rgb(15, 20, 32)' : bg !== 'rgb(15, 20, 32)', bg);
    await page.click('#user-chip'); await page.click('#btn-theme');
  });

  await T('移动端（390px）：抽屉菜单、无横向溢出、可新建工单', async () => {
    const m = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errs = []; m.on('pageerror', e => errs.push(e.message));
    await m.goto(base + '#/login');
    await m.fill('#login-email', 'zhangjiaqi@yonlink.com'); await m.fill('#login-pwd', PWD); await m.click('#login-btn'); await m.waitForSelector('#kpi-mine');
    for (const r of ['#/dashboard', '#/tickets', '#/changes', '#/assets', '#/oncall', '#/team']) {
      await m.goto(base + r); await m.waitForTimeout(150);
      const ov = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(ov <= 1, `${r} 页面横向溢出 ${ov}px`);
    }
    assert(!(await m.locator('.sidebar').isVisible()) || (await m.evaluate(() => document.querySelector('.sidebar').getBoundingClientRect().right <= 0)), '侧边栏默认隐藏');
    await m.click('#nav-toggle'); await m.waitForTimeout(300);
    assert(await m.evaluate(() => document.querySelector('.sidebar').getBoundingClientRect().left >= 0), '抽屉打开');
    await m.click('#nav a[data-nav=customers]'); await m.waitForTimeout(300);
    assert(m.url().includes('customers') && await m.evaluate(() => !document.querySelector('.layout').classList.contains('nav-open')), '点击后关闭抽屉');
    await m.goto(base + '#/tickets'); await m.click('#btn-new');
    await m.selectOption('#nt-customer', 'c2'); await m.fill('#nt-subject', '手机端报障'); await m.fill('#nt-desc', '测试'); await m.click('#nt-submit');
    await m.waitForURL(/tickets\/\d+/);
    assert(errs.length === 0, errs.join('|'));
    await m.close();
  });
};

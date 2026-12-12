/* 移动客户端（PWA）测试 */
module.exports = async ({ base, T, assert, PWD, browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' });
  const m = await ctx.newPage(); const errs = [];
  m.on('pageerror', e => errs.push(e.message));
  const go = async h => { await m.goto(base + h); await m.waitForTimeout(200); };
  const text = s => m.locator(s).first().innerText();
  const db = () => m.evaluate(() => JSON.parse(localStorage.getItem('yonlink-ticket-db')));

  await T('PWA 清单：工程师端与员工端', async () => {
    for (const f of ['manifest.webmanifest', 'manifest-portal.webmanifest']) {
      const r = await m.request.get(base + f); assert(r.ok(), f);
      const j = await r.json(); assert(j.display === 'standalone' && j.start_url && j.icons.some(i => i.sizes === '512x512') && j.name.includes('永联'), f);
      for (const i of j.icons) assert((await m.request.get(base + i.src)).ok(), '图标缺失 ' + i.src);
    }
    await go('#/login'); assert((await m.getAttribute('#app-manifest', 'href')) === 'manifest.webmanifest');
    await go('#/portal'); assert((await m.getAttribute('#app-manifest', 'href')) === 'manifest-portal.webmanifest', '员工门户切换为员工端清单');
  });

  await T('Service Worker 注册并缓存应用外壳', async () => {
    await go('#/login');
    const ok = await m.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
    assert(ok, 'SW 未激活');
    await m.reload(); await m.waitForTimeout(300);
    assert(await m.evaluate(() => !!navigator.serviceWorker.controller), '页面应受 SW 控制');
    const keys = await m.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open(ks[0]); return (await c.keys()).length; });
    assert(keys >= 15, '缓存文件数 ' + keys);
  });

  await T('离线状态下仍可打开并登录', async () => {
    await ctx.setOffline(true);
    await m.reload(); await m.waitForSelector('#login-form', { timeout: 8000 });
    await m.selectOption('#login-pick', 'zhangjiaqi@yonlink.com'); await m.click('#login-btn'); await m.waitForSelector('#kpi-mine');
    assert((await text('.page-head h2')).includes('张佳琪'));
    await ctx.setOffline(false);
  });

  await T('底部导航：5 个标签，侧边栏隐藏，可切换页面', async () => {
    assert(await m.locator('#tabbar').isVisible(), 'tabbar 不可见');
    assert((await m.locator('#tabbar a').count()) === 5, 'tab 数');
    assert(await m.evaluate(() => document.querySelector('.sidebar').getBoundingClientRect().right <= 0), '侧边栏应隐藏');
    await m.click('#tabbar a[data-tab=tickets]'); await m.waitForTimeout(250);
    assert(m.url().includes('view=mine'), 'url ' + m.url());
    assert((await m.getAttribute('#tabbar a[data-tab=tickets]', 'class')).includes('on'), '高亮');
    await m.click('#tabbar a[data-tab=me]'); await m.waitForTimeout(200); assert(m.url().includes('#/me'));
  });

  await T('工单以卡片列表展示，点击进入详情', async () => {
    await go('#/tickets?view=open');
    assert(!(await m.locator('#ticket-table').isVisible()), '窄屏隐藏表格');
    const n = await m.locator('#m-ticket-list .m-card').count(); assert(n === 20, 'cards ' + n);
    const id = await m.locator('#m-ticket-list .m-card').first().getAttribute('data-id');
    await m.locator('#m-ticket-list .m-card').first().click(); await m.waitForURL(new RegExp('tickets/' + id));
  });

  await T('悬浮按钮与快捷方式新建工单', async () => {
    await go('#/tickets'); await m.click('#fab-new'); await m.waitForSelector('#new-ticket-form'); await m.click('.modal [data-close]');
    await go('#/tickets?new=1'); await m.waitForSelector('#new-ticket-form');
    await m.selectOption('#nt-customer', 'c3'); await m.fill('#nt-subject', '手机客户端报障'); await m.fill('#nt-desc', '移动端测试');
    await m.click('#nt-submit'); await m.waitForURL(/tickets\/\d+/);
  });

  await T('手机上回复工单（含附件区域）', async () => {
    await m.fill('#reply-body', '已远程处理'); await m.click('#btn-send'); await m.waitForSelector('.toast.ok');
    assert((await text('#timeline')).includes('已远程处理'));
    const ov = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(ov <= 1, '横向溢出 ' + ov);
  });

  await T('审批中心：合并变更与服务申请，可直接批准', async () => {
    await m.evaluate(() => { Store.logout(); }); await go('#/login');
    await m.selectOption('#login-pick', 'chensiyuan@yonlink.com'); await m.click('#login-btn'); await m.waitForSelector('#kpi-mine');
    const badge = await m.locator('#tabbar a[data-tab=approvals] .tb-badge').innerText().catch(() => '0');
    await m.click('#tabbar a[data-tab=approvals]'); await m.waitForTimeout(200);
    const cards = await m.locator('.ap-card').count(); assert(cards >= 1 && String(cards) === badge, `cards ${cards} badge ${badge}`);
    await m.locator('.ap-card [data-act=approve]').first().click(); await m.click('.modal [data-ok]'); await m.waitForSelector('.toast.ok');
    assert((await m.locator('.ap-card').count()) === cards - 1);
  });

  await T('通知页：未读标记、全部已读、角标清零', async () => {
    await m.evaluate(() => { Store.notify('a5', '测试通知：工单即将超时', 10003); Store.save(); App.refreshNav(); });
    assert(Number(await m.locator('#tabbar a[data-tab=notifications] .tb-badge').innerText()) >= 1);
    await m.click('#tabbar a[data-tab=notifications]'); await m.waitForTimeout(200);
    assert((await m.locator('.nt-item.unread').count()) >= 1);
    await m.click('#nt-readall'); await m.waitForTimeout(150);
    assert((await m.locator('.nt-item.unread').count()) === 0 && (await m.locator('#tabbar a[data-tab=notifications] .tb-badge').count()) === 0);
  });

  await T('我的：统计、切换状态、深色模式、安装引导', async () => {
    await go('#/me');
    assert((await text('#content')).includes('陈思远') && (await text('#content')).includes('安装手机客户端'));
    await m.click('#me-status [data-st=busy]'); await m.waitForTimeout(150);
    assert((await db()).agents.find(a => a.id === 'a5').status === 'busy');
    await go('#/me'); await m.click('#me-theme'); await m.waitForTimeout(100);
    const t = await m.evaluate(() => document.documentElement.dataset.theme); await m.click('#me-theme');
    assert(t === 'dark' || t === 'light');
    assert((await text('#me-sw')).includes('已启用'));
  });

  await T('系统通知：授权后在后台收到提醒', async () => {
    await ctx.grantPermissions(['notifications']);
    const r = await m.evaluate(async () => { await navigator.serviceWorker.ready; return Mobile.systemNotify('测试系统通知', 10001); });
    assert(r === true, '应能发送系统通知');
    await m.waitForTimeout(300);
    const n = await m.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).length);
    assert(n >= 1, '系统通知数量 ' + n);
  });

  await T('员工端：底部导航、安装卡片、提交报障', async () => {
    await go('#/portal');
    assert(await m.locator('#portal-tabbar').isVisible() && (await m.locator('#portal-tabbar a').count()) === 5);
    assert(await m.locator('#portal-install').isVisible());
    await m.click('#portal-tabbar a[href="#/portal/new"]'); await m.waitForTimeout(200);
    await m.fill('#pt-name', '手机员工'); await m.fill('#pt-email', 'mobile.user@yonlink.com'); await m.selectOption('#pt-dept', '市场部');
    await m.fill('#pt-subject', '手机端：打印机无法连接'); await m.fill('#pt-desc', '无法打印'); await m.click('#pt-submit');
    await m.waitForSelector('#pt-ticket-no');
    const ov = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(ov <= 1, '横向溢出 ' + ov);
  });

  await T('移动端全程无 JS 错误', async () => { assert(errs.length === 0, errs.join(' | ')); });
  await ctx.close();
};

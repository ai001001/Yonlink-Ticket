/* 端到端测试运行器：node tests/run.js [core|ext|all] */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, resp) => {
      let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) { resp.writeHead(404); return resp.end(); }
      resp.writeHead(200, { 'Content-Type': (MIME[path.extname(f)] || 'text/plain') + (path.extname(f) === '.png' ? '' : ';charset=utf-8') });
      fs.createReadStream(f).pipe(resp);
    }).listen(0, () => res(srv));
  });
}

(async () => {
  const suite = process.argv[2] || 'all';
  const srv = await serve();
  const base = `http://localhost:${srv.address().port}/`;
  const exe = process.env.CHROME_PATH; const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox'], env: { ...process.env, LC_ALL: 'C.UTF-8' } });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  const results = [];
  const T = async (name, fn) => {
    try { await fn(); results.push([true, name]); console.log('  ✔', name); }
    catch (e) { results.push([false, name, e.message]); console.log('  ✘', name, '\n     ', e.message.split('\n')[0]); await page.screenshot({ path: path.join(__dirname, 'fail-' + results.length + '.png') }); }
  };
  const assert = (c, m) => { if (!c) throw new Error(m || 'assert failed'); };
  const PWD = process.env.YL_TEST_PWD;
  if (!PWD) { console.error('请设置环境变量 YL_TEST_PWD（测试账号初始密码）'); process.exit(2); }
  const loginAs = async (email, pwd = PWD) => {
    await page.goto(base + '#/login'); await page.waitForTimeout(100);
    if (await page.$('#user-chip')) { await page.click('#user-chip'); await page.click('#btn-logout'); }
    await page.waitForSelector('#login-form');
    await page.fill('#login-email', email); await page.fill('#login-pwd', pwd); await page.click('#login-btn');
    await page.waitForSelector('#kpi-mine');
  };
  const ctxObj = { page, base, T, assert, errors, PWD, loginAs };

  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.goto(base + '#/login');

  if (suite === 'core' || suite === 'all') { console.log('\n[核心功能测试]'); await require('./core.test')(ctxObj); }
  if (suite === 'ext' || suite === 'all') { console.log('\n[扩展功能测试]'); await require('./ext.test')(ctxObj); }
  if (suite === 'more' || suite === 'all') { console.log('\n[服务目录/附件/@提及/审计测试]'); await require('./more.test')(ctxObj); }
  if (suite === 'plus' || suite === 'all') { console.log('\n[工作日历/父子工单/模板/导入/多语言测试]'); await require('./plus.test')(ctxObj); }
  if (suite === 'mobile' || suite === 'all') { console.log('\n[移动客户端测试]'); await require('./mobile.test')(Object.assign({ browser }, ctxObj)); }
  if (suite === 'itsm' || suite === 'all') { console.log('\n[ITSM 与界面测试]'); await require('./itsm.test')(Object.assign({ browser, ctx }, ctxObj)); }

  await T('全程无 JS 运行时错误', async () => assert(errors.length === 0, errors.join(' | ')));
  await page.screenshot({ path: path.join(__dirname, 'last.png') });
  await browser.close(); srv.close();
  const fail = results.filter(r => !r[0]);
  console.log(`\n结果：${results.length - fail.length}/${results.length} 通过`);
  process.exit(fail.length ? 1 : 0);
})();

/* 多语言：界面文字中英文切换（业务数据如工单内容、人名保持原文） */
const I18n = (() => {
  const KEY = 'yl-lang';
  let lang = 'zh'; try { lang = localStorage.getItem(KEY) || 'zh'; } catch (e) {}
  const RAW = `
服务台=Service Desk|工作台=Dashboard|工单=Tickets|员工=Employees|知识库=Knowledge Base|数据报表=Reports|审批中心=Approvals|ITSM 流程=ITSM|变更管理=Change Management|问题管理=Problem Management|资产 CMDB=Assets (CMDB)|值班排班=On-call Rota|管理=Admin|团队管理=Team|SLA 策略=SLA Policies|触发器=Triggers|快捷回复=Macros|工单模板=Ticket Templates|工单字段=Ticket Fields|服务目录=Service Catalog|审计日志=Audit Log|系统设置=Settings|通知=Notifications|我的=Me|审批=Approve
永联工单=Yonlink Ticket|永联 IT 服务台=Yonlink IT Service Desk|工程师登录=Engineer Sign-in|请使用公司邮箱和密码登录=Sign in with your company email and password|邮箱=Email|密码=Password|登 录=Sign in|选择测试账号…=Choose a test account…|→ 访问员工自助服务门户=→ Employee self-service portal|测试账号（点击即可填充，无需输入或查看密码）=Test accounts (click to fill — no password shown)|测试账号（选择后自动填入邮箱，密码请向管理员索取）=Test accounts (fills email only — ask an admin for the password)|🔒 已安全填充测试账号凭据（页面中不包含明文密码）=🔒 Test credentials filled securely (no plaintext password in page)|请输入密码=Enter password|登录成功=Signed in|退出登录=Sign out|修改密码=Change password|当前密码=Current password|新密码=New password|确认新密码=Confirm new password|确认修改=Confirm
＋ 新建工单=＋ New ticket|新建工单=New ticket|我的待处理=My open tickets|分配给我且未解决=Assigned to me, unresolved|未分配工单=Unassigned|需要尽快分派=Needs assignment|今日新建 / 今日解决=Created / solved today|全部渠道=All channels|SLA 已超时 / 满意度=SLA breached / CSAT|未解决中超时数 · 好评率=Breached open · positive rate|近 7 天工单趋势=7-day trend|工单状态分布=Status breakdown|我的待处理工单=My open tickets|查看全部 →=View all →|暂无待处理工单，干得漂亮！=Nothing pending — nice work!|待我审批的变更=Changes awaiting my approval|未关闭问题=Open problems|今日值班=On call today
所有未解决=All unresolved|未分配=Unassigned|待员工回复=Awaiting employee|SLA 超时=SLA breached|我关注的=Following|已解决/关闭=Solved/closed|全部工单=All tickets|导出 CSV=Export CSV|筛选=Filter|重置=Reset|上一页=Prev|下一页=Next|全部状态=All statuses|全部优先级=All priorities|全部受理人=All assignees|全部技能组=All skill groups|全部类型=All types|全部渠道=All channels|搜索编号/标题/员工/标签=Search ID/subject/employee/tag|没有符合条件的工单=No matching tickets
编号=ID|标题=Subject|状态=Status|优先级=Priority|受理人=Assignee|技能组=Skill group|创建时间=Created|更新时间=Updated|类型=Type|渠道=Channel|标签=Tags|部门=Department|级别=Level|电话/分机=Phone/Ext.|姓名=Name|职级=Rank|角色=Role|操作=Actions|处理中=In progress|已解决=Solved|密码状态=Password|名称=Name|描述=Description
新建=New|待回复=Pending|已关闭=Closed|紧急=Urgent|高=High|普通=Normal|低=Low|在线=Online|忙碌=Busy|离开=Away|离线=Offline|管理员=Admin|组长=Lead|工程师=Engineer
← 返回=← Back|☆ 关注=☆ Follow|★ 已关注=★ Following|领取工单=Take ticket|标记已解决=Mark solved|关闭工单=Close ticket|重新打开=Reopen|删除=Delete|回复员工=Reply to employee|内部备注=Internal note|使用快捷回复…=Use a macro…|插入知识库=Insert KB article|@提及同事…=@Mention a colleague…|提交后状态：=Status after send:|保持不变=Unchanged|模拟员工回复=Simulate employee reply|发送回复=Send reply|添加备注=Add note|📎 附件=📎 Attach|工单属性=Ticket properties|员工信息=Employee|详情=Details|历史工单=Past tickets|添加=Add|添加标签=Add tag|SLA 时效=SLA|ITSM 关联=ITSM links|关联资产=Asset|关联问题=Problem|关联变更=Changes|关联=Link|＋ 发起变更=＋ New change|＋ 升级为新问题=＋ Escalate to problem|父子工单=Parent / child|＋ 拆分子工单=＋ Split sub-ticket|服务申请=Service request|批准=Approve|驳回=Reject|取消=Cancel|确定=OK|保存=Save|编辑=Edit|无=None
使用工单模板=Use a template|不使用模板=No template|问题描述=Description|创建工单=Create ticket|请选择员工=Select employee|请选择=Select
＋ 新建变更=＋ New change|变更日历=Change calendar|全部变更=All changes|待我审批=Awaiting my approval|进行中=In progress|我发起的=Raised by me|草稿=Draft|待审批=Pending approval|已批准=Approved|实施中=Implementing|已完成=Completed|失败已回退=Failed / rolled back|已驳回=Rejected|已取消=Cancelled|提交审批=Submit for approval|撤回=Withdraw|开始实施=Start|实施完成=Complete|失败并回退=Fail & roll back|申请人=Requester|审批进度=Approvals|计划时间=Planned|风险=Risk|审批人=Approvers
＋ 新建问题=＋ New problem|调查中=Investigating|已知错误=Known error|负责人=Owner|关联工单=Linked tickets|根本原因=Root cause|临时解决方案=Workaround|解决问题=Resolve problem|生成知识库文章=Create KB article
＋ 新增资产=＋ New asset|批量导入=Bulk import|资产编号=Asset ID|型号/配置=Model / spec|使用人=User|位置=Location|维护组=Maintained by|全部维护组=All groups|在用=In use|库存=In stock|维修中=Under repair|报废=Retired|公共=Shared
← 上周=← Last week|本周=This week|下周 →=Next week →|未排班=Unscheduled
待我审批 =Awaiting me |变更审批=Change approvals|服务申请审批=Service request approvals|没有待审批事项 🎉=Nothing to approve 🎉|全部已读=Mark all read|暂无通知=No notifications|在线状态=Availability|▤ 我的待处理工单=▤ My open tickets|☎ 值班排班=☎ On-call rota|☾ 切换到深色模式=☾ Dark mode|☀ 切换到浅色模式=☀ Light mode|🔒 修改密码=🔒 Change password|↗ 打开员工自助门户=↗ Employee portal|安装手机客户端=Install the mobile app|安装到桌面=Install|好评率=Positive rate
首页=Home|帮助中心=Help Center|提交工单=Submit a ticket|我的工单=My tickets|报障=Report|帮助=Help|工程师登录=Engineer sign-in|您好，有什么可以帮您？=Hi, how can we help?|热门文章=Popular articles|查询工单=Track tickets|提交=Submit|查询=Search|提交申请=Submit request|需审批=Approval required|发送=Send
保存设置=Save settings|公司名称=Company name|导出全部数据 (JSON)=Export all data (JSON)|导入数据=Import data|重置为演示数据=Reset demo data|数据管理=Data management|保存 SLA 策略=Save SLA policies|工作日历=Work calendar|保存工作日历=Save calendar|每日上班时间=Work day starts|每日下班时间=Work day ends|每周工作日=Working days|策略名称=Policy|适用优先级=Priority|计时方式=Clock|首次响应目标=First response|解决目标=Resolution|达标率=Met|启用=Enabled|7×24 小时=24×7|工作时间=Business hours|＋ 新建触发器=＋ New trigger|＋ 新建快捷回复=＋ New macro|＋ 新建模板=＋ New template|模板名称=Template|＋ 新增服务=＋ New service|上架=Published|＋ 新建工程师=＋ New engineer|＋ 新建技能组=＋ New skill group|工程师绩效=Engineer performance|新建工单 =New tickets |平均首次响应=Avg first response|SLA 达标率=SLA compliance|员工满意度=Satisfaction|工单趋势=Ticket trend|渠道分布=By channel|类型分布=By type|技能组工单量=By skill group|满意度评分分布=Rating distribution|导出工程师绩效=Export performance|＋ 新建员工=＋ New employee|搜索=Search|全部级别=All levels|普通员工=Staff|部门经理=Manager|高管=Executive
故障报修=Incident|服务请求=Service request|权限申请=Access request|咨询求助=Question|变更申请=Change request|电话=Phone|邮件=Email|IM 即时通讯=IM|自助门户=Portal|现场报障=Walk-in|监控告警=Monitoring alert
桌面支持组=Desktop Support|网络组=Network|账号组=Accounts|呼叫中心组=Call Center|安全组=Security|数据库组=Database|软件开发组=Software Dev|大数据组=Big Data|虚拟化组=Virtualization
初级工程师=Junior Engineer|中级工程师=Engineer|高级工程师=Senior Engineer|副高级工程师=Associate Principal Engineer|资深工程师=Staff Engineer|专家=Expert|资深专家=Senior Expert|架构师=Architect|资深架构师=Senior Architect|系统管理员=System Admin
已更新=Updated|回复已发送=Reply sent|备注已添加=Note added|已领取=Taken|工单已解决=Ticket solved|工单已关闭=Ticket closed|操作成功=Done|已批准=Approved|已驳回=Rejected|已导出=Exported|请输入内容=Please enter content|请输入邮箱和密码=Enter email and password|确认=Confirm|搜索工单编号、标题、员工…=Search ticket ID, subject, employee…|员工门户 ↗=Employee portal ↗|全部=All|涉及系统/设备=System / device|输入回复内容，员工将收到通知…=Type a reply — the employee will be notified…|内部备注仅工程师可见…=Internal notes are visible to engineers only…|v1.0 · 演示版=v1.0 · Demo|员工门户=Employee portal|搜索姓名/邮箱/电话/部门=Search name/email/phone/department|搜索编号/名称/IP/使用人=Search ID/name/IP/user|办公电脑=Office PC|打印机=Printer|邮箱=Email|OA 系统=OA|ERP 系统=ERP|呼叫中心平台=Call center|数据库=Database|数据平台=Data platform|虚拟机/云桌面=VM / VDI`;
  const DICT = new Map(RAW.trim().split(/\||\n/).map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
  const PATTERNS = [
    [/^共 (\d+) 条$/, '$1 total'], [/^共 (\d+) 项$/, '$1 items'], [/^共 (\d+) 位$/, '$1 people'], [/^共 (\d+) 篇$/, '$1 articles'],
    [/^第 (\d+) \/ (\d+) 页$/, 'Page $1 / $2'], [/^你好，(.+) 👋$/, 'Hi, $1 👋'], [/^(\d+) 条未读$/, '$1 unread'],
    [/^(\d+) 分钟前$/, '$1 min ago'], [/^(\d+) 小时前$/, '$1 h ago'], [/^(\d+) 天前$/, '$1 d ago'], [/^刚刚$/, 'just now'],
    [/^响应 剩(.+)$/, 'Response due in $1'], [/^解决 剩(.+)$/, 'Resolve due in $1'], [/^响应 超时(.+)$/, 'Response overdue $1'], [/^解决 超时(.+)$/, 'Resolve overdue $1'], [/^响应已超时 · 解决 剩(.+)$/, 'Response missed · resolve in $1'],
    [/^(在线|忙碌|离开|离线) · (.+)$/, (m, a, b) => `${DICT.get(a) || a} · ${DICT.get(b) || b}`],
    [/^渠道：(.+?) · 类型：(.+?) · 创建于 (.+)$/, (m, a, b, c) => `Channel: ${DICT.get(a) || a} · Type: ${DICT.get(b) || b} · Created ${c}`],
    [/^首次响应：(.+) 完成$/, 'First response: done $1'], [/^解决：截止 (.+)$/, 'Resolve by $1'], [/^首次响应：截止 (.+)$/, 'First response by $1'],
    [/^(.+)工单 SLA$/, (m, a) => `${({ 紧急: 'Urgent', 高优先级: 'High', 普通: 'Normal', 低优先级: 'Low' })[a] || a} SLA`], [/^超时$/, 'Breached'], [/^已超时$/, 'Breached'],
    [/^达标$/, 'Met'], [/^未达标$/, 'Missed'], [/^待我审批 (\d+) 项$/, '$1 awaiting me'], [/^共 (\d+) 名工程师，(\d+) 个技能组$/, '$1 engineers, $2 skill groups']
  ];
  const CJK = /[一-龥]/;
  const tr = s => {
    const t = s.trim(); if (!t || !CJK.test(t)) return s;
    if (DICT.has(t)) return s.replace(t, DICT.get(t));
    for (const [re, rep] of PATTERNS) if (re.test(t)) return s.replace(t, t.replace(re, rep).replace(/(\d+)天(\d+)小时/, '$1d $2h').replace(/(\d+)小时(\d+)分/, '$1h $2m').replace(/(\d+)分钟/, '$1m'));
    return s;
  };
  let busy = false;
  function apply(root) {
    if (lang !== 'en' || busy) return; busy = true;
    try {
      const w = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement && !n.parentElement.closest('script,style,textarea,.text,.kb-art,[data-noi18n]') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
      const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
      nodes.forEach(n => { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; });
      (root || document.body).querySelectorAll('[placeholder],[title],[aria-label]').forEach(e => ['placeholder', 'title', 'aria-label'].forEach(a => { const v = e.getAttribute(a); if (v && CJK.test(v)) { const t = tr(v); if (t !== v) e.setAttribute(a, t); } }));
    } finally { busy = false; }
  }
  function start() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    if (lang !== 'en') return;
    let pending = false;
    new MutationObserver(() => { if (busy || pending) return; pending = true; requestAnimationFrame(() => { pending = false; apply(document.body); }); }).observe(document.body, { childList: true, subtree: true, characterData: true });
    apply(document.body);
  }
  function set(l) { try { localStorage.setItem(KEY, l); } catch (e) {} location.reload(); }
  document.addEventListener('DOMContentLoaded', start);
  return { get lang() { return lang; }, set, toggle: () => set(lang === 'en' ? 'zh' : 'en'), t: tr, apply, label: () => lang === 'en' ? '中文' : 'English' };
})();
window.I18n = I18n;

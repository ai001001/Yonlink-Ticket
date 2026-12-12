/* 测试数据生成（公司内部 IT 服务台，确定性随机，可重复） */
const Seed = (() => {
  let s = 20261211;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  // 初始密码只保存摘要，不在代码与页面中出现明文
  const INIT_DIGEST = 'a0f8a17ce4112d787866528b4c2c6042024d983b99fb784357bb83427817034c';

  const TITLES = ['初级工程师', '中级工程师', '高级工程师', '副高级工程师', '资深工程师', '专家', '资深专家', '架构师', '资深架构师'];

  function build() {
    s = 20261211;
    const now = Date.now();
    const groups = [
      { id: 'g1', name: '桌面支持组', desc: '办公电脑、打印机、外设及办公软件支持' },
      { id: 'g2', name: '网络组', desc: '有线/无线网络、VPN、防火墙策略' },
      { id: 'g3', name: '账号组', desc: '域账号、邮箱、各业务系统账号与权限' },
      { id: 'g4', name: '呼叫中心组', desc: '呼叫中心平台、坐席话机与录音系统' },
      { id: 'g5', name: '安全组', desc: '信息安全事件、终端安全与漏洞整改' },
      { id: 'g6', name: '数据库组', desc: '数据库运维、性能优化与数据恢复' },
      { id: 'g7', name: '软件开发组', desc: 'OA、ERP 等内部系统缺陷修复与需求开发' },
      { id: 'g8', name: '大数据组', desc: '数据平台、报表看板与数据服务' },
      { id: 'g9', name: '虚拟化组', desc: '虚拟机、云桌面与私有云资源' }
    ];
    // [id, 姓名, 邮箱前缀, 角色, 职级, 所属组]
    const A = [
      ['a1', '系统管理员', 'admin', 'admin', '资深架构师', ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9']],
      ['a2', '王晓雨', 'wangxiaoyu', 'supervisor', '高级工程师', ['g1']],
      ['a3', '李明哲', 'limingzhe', 'agent', '初级工程师', ['g1']],
      ['a4', '张佳琪', 'zhangjiaqi', 'agent', '中级工程师', ['g1']],
      ['a5', '陈思远', 'chensiyuan', 'supervisor', '资深工程师', ['g2']],
      ['a6', '吴昊天', 'wuhaotian', 'agent', '中级工程师', ['g2']],
      ['a7', '郑凯', 'zhengkai', 'agent', '初级工程师', ['g2']],
      ['a8', '刘子涵', 'liuzihan', 'supervisor', '副高级工程师', ['g3']],
      ['a9', '孙悦', 'sunyue', 'agent', '中级工程师', ['g3']],
      ['a10', '周婷', 'zhouting', 'supervisor', '高级工程师', ['g4']],
      ['a11', '赵一鸣', 'zhaoyiming', 'agent', '初级工程师', ['g4']],
      ['a12', '林峰', 'linfeng', 'supervisor', '专家', ['g5']],
      ['a13', '何静', 'hejing', 'agent', '高级工程师', ['g5']],
      ['a14', '马骏', 'majun', 'supervisor', '资深专家', ['g6']],
      ['a15', '罗晨', 'luochen', 'agent', '资深工程师', ['g6']],
      ['a16', '梁宇航', 'liangyuhang', 'supervisor', '架构师', ['g7']],
      ['a17', '唐浩然', 'tanghaoran', 'agent', '高级工程师', ['g7']],
      ['a18', '宋欣怡', 'songxinyi', 'agent', '中级工程师', ['g7']],
      ['a19', '韩梓涵', 'hanzihan', 'supervisor', '专家', ['g8']],
      ['a20', '冯雨桐', 'fengyutong', 'agent', '中级工程师', ['g8']],
      ['a21', '许志强', 'xuzhiqiang', 'supervisor', '资深架构师', ['g9']],
      ['a22', '邓思琪', 'dengsiqi', 'agent', '高级工程师', ['g9']],
      ['a23', '彭博', 'pengbo', 'agent', '初级工程师', ['g9', 'g1']]
    ];
    const st = ['online', 'online', 'online', 'busy', 'away', 'offline'];
    const agents = A.map(([id, name, user, role, title, gs]) => {
      const email = user + '@yonlink.com';
      return { id, name, email, role, title, groups: gs, status: id === 'a1' ? 'online' : pick(st), pwdHash: U.hashFromDigest(email, INIT_DIGEST), pwdChangedAt: now - 30 * DAY };
    });

    const depts = ['财务部', '人力资源部', '市场部', '销售部', '研发中心', '运营部', '法务部', '行政部', '采购部', '客服中心', '总裁办'];
    const surn = '张王李赵刘陈杨黄周吴徐孙胡朱高林何郭马罗梁宋郑谢韩唐冯于董萧程曹袁邓许傅沈曾彭吕苏卢蒋蔡贾丁魏薛叶阎余潘杜戴夏钟汪田任姜范方石姚谭廖邹熊金陆郝孔白崔康毛邱秦江史顾侯邵孟龙万段雷钱汤尹黎易常武乔贺赖龚文';
    const given = ['伟', '芳', '娜', '敏', '静', '磊', '强', '洋', '艳', '勇', '军', '杰', '娟', '涛', '明', '超', '秀英', '霞', '平', '刚', '桂英', '建华', '晨', '欣怡', '子轩', '浩然', '梓涵', '宇航', '雨桐', '思琪'];
    const levels = ['普通员工', '普通员工', '普通员工', '普通员工', '部门经理', '高管'];
    const customers = [];
    for (let i = 1; i <= 60; i++) {
      const dept = pick(depts);
      customers.push({
        id: 'c' + i, name: pick(surn.split('')) + pick(given),
        email: `emp${String(i).padStart(3, '0')}@yonlink.com`,
        phone: '分机 ' + ri(6000, 8999), dept,
        level: dept === '总裁办' ? '高管' : pick(levels),
        tags: rnd() > 0.7 ? [pick(['常用 VPN', '外勤', '新入职', '远程办公'])] : [],
        note: '', createdAt: now - ri(30, 900) * DAY
      });
    }

    const types = ['故障报修', '服务请求', '权限申请', '咨询求助', '变更申请'];
    const channels = ['电话', '邮件', 'IM 即时通讯', '自助门户', '现场报障', '监控告警'];
    const systems = ['办公电脑', '打印机', 'VPN', '邮箱', 'OA 系统', 'ERP 系统', '呼叫中心平台', '数据库', '数据平台', '虚拟机/云桌面'];
    // [标题, 类型, 客服组, 涉及系统]
    const SUBJ = [
      ['电脑无法开机，电源指示灯不亮', '故障报修', 'g1', '办公电脑'], ['打印机卡纸且无法打印', '故障报修', 'g1', '打印机'], ['申请更换显示器', '服务请求', 'g1', '办公电脑'], ['Office 激活失败', '故障报修', 'g1', '办公电脑'], ['电脑运行非常缓慢', '故障报修', 'g1', '办公电脑'], ['新员工电脑领用与环境安装', '服务请求', 'g1', '办公电脑'],
      ['会议室 Wi-Fi 无法连接', '故障报修', 'g2', 'VPN'], ['VPN 连接频繁断开', '故障报修', 'g2', 'VPN'], ['访问外网速度慢', '故障报修', 'g2', 'VPN'], ['申请开通防火墙端口', '变更申请', 'g2', 'VPN'],
      ['域账号被锁定无法登录', '故障报修', 'g3', 'OA 系统'], ['申请开通 OA 账号', '权限申请', 'g3', 'OA 系统'], ['邮箱密码重置', '服务请求', 'g3', '邮箱'], ['离职人员账号注销', '服务请求', 'g3', 'OA 系统'], ['申请 ERP 系统采购模块权限', '权限申请', 'g3', 'ERP 系统'],
      ['坐席电话无法外呼', '故障报修', 'g4', '呼叫中心平台'], ['来电无法弹屏', '故障报修', 'g4', '呼叫中心平台'], ['通话录音无法回放', '故障报修', 'g4', '呼叫中心平台'], ['新增 10 个坐席账号', '服务请求', 'g4', '呼叫中心平台'],
      ['收到疑似钓鱼邮件', '咨询求助', 'g5', '邮箱'], ['电脑提示发现病毒', '故障报修', 'g5', '办公电脑'], ['申请 USB 存储设备使用权限', '权限申请', 'g5', '办公电脑'], ['漏洞扫描结果整改咨询', '咨询求助', 'g5', 'ERP 系统'],
      ['财务报表查询超时', '故障报修', 'g6', '数据库'], ['申请生产库只读权限', '权限申请', 'g6', '数据库'], ['数据库连接数告警', '故障报修', 'g6', '数据库'], ['误删业务数据申请恢复', '服务请求', 'g6', '数据库'],
      ['OA 审批流程提交报错', '故障报修', 'g7', 'OA 系统'], ['ERP 导出 Excel 功能异常', '故障报修', 'g7', 'ERP 系统'], ['申请新增费用统计报表功能', '变更申请', 'g7', 'ERP 系统'], ['移动办公 App 闪退', '故障报修', 'g7', 'OA 系统'],
      ['经营看板数据未更新', '故障报修', 'g8', '数据平台'], ['申请数据集市访问权限', '权限申请', 'g8', '数据平台'], ['Hive 定时任务执行失败', '故障报修', 'g8', '数据平台'], ['销售指标数据口径咨询', '咨询求助', 'g8', '数据平台'],
      ['申请新建测试虚拟机', '服务请求', 'g9', '虚拟机/云桌面'], ['虚拟机磁盘扩容', '变更申请', 'g9', '虚拟机/云桌面'], ['云桌面登录卡顿', '故障报修', 'g9', '虚拟机/云桌面'], ['虚拟机无法远程连接', '故障报修', 'g9', '虚拟机/云桌面']
    ];
    const bodies = {
      '故障报修': '从今天上午开始出现这个问题，已经重启过电脑，仍然无法解决，影响正常办公，请尽快处理。',
      '服务请求': '因工作需要提交此服务请求，已获部门负责人同意，请协助办理，谢谢。',
      '权限申请': '因岗位职责需要申请相关权限，部门经理已审批，请协助开通。',
      '咨询求助': '想咨询一下这个问题应该怎么处理，麻烦给些指导，谢谢！',
      '变更申请': '计划本周内完成变更，变更方案与回退方案已附在审批单中，请评估并安排实施。'
    };
    const agentReplies = ['您好，已收到您的报障，正在为您核实处理，请稍候。', '您好，已远程协助处理，请重启后再试一下。', '您好，该问题需要后台进一步排查，预计 2 小时内给您答复。', '您好，权限已按审批单开通，请重新登录后确认。', '您好，问题已处理完毕，请您确认是否恢复正常。'];
    const custReplies = ['好的，谢谢！', '已经试过了，还是不行，麻烦再看看。', '确认已经恢复，非常感谢！', '请问大概什么时候能处理好？', '好的，我在工位，随时可以远程。'];
    const notes = ['已确认为已知问题，补丁预计本周发布。', '报障人为高管，注意响应时效。', '需要供应商协助排查，已提交厂商工单。', '已电话回访，用户表示认可。', '涉及生产环境，需走变更流程。'];
    const tagPool = ['紧急', '重复报障', '需回访', '硬件', '软件缺陷', '权限', '已升级', '高管', '安全事件'];
    const statusW = ['new', 'open', 'open', 'open', 'pending', 'pending', 'solved', 'solved', 'solved', 'closed', 'closed', 'closed'];
    const prioW = ['urgent', 'high', 'high', 'normal', 'normal', 'normal', 'normal', 'low', 'low'];

    const tickets = [], messages = [];
    let mid = 1;
    const N = 180;
    for (let i = 0; i < N; i++) {
      const id = 10001 + i;
      const [subject, type, groupId, system] = pick(SUBJ);
      const cust = pick(customers);
      const status = i < 6 ? 'new' : pick(statusW);
      const priority = cust.level === '高管' && rnd() > 0.4 ? 'high' : pick(prioW);
      const members = agents.filter(a => a.groups.includes(groupId) && a.role !== 'admin');
      const assigneeId = status === 'new' ? '' : (rnd() > 0.08 ? pick(members).id : '');
      const age = status === 'new' ? ri(5, 240) * MIN : status === 'open' || status === 'pending' ? ri(1, 72) * HOUR : ri(1, 30) * DAY;
      const createdAt = now - age;
      const t = {
        id, subject, status, priority, type,
        channel: pick(channels), customerId: cust.id, assigneeId, groupId,
        tags: rnd() > 0.6 ? [pick(['紧急', '重复报障', '需回访'])] : [], followers: [],
        fields: { system, assetNo: rnd() > 0.4 ? 'YL-' + ri(100000, 999999) : '' },
        createdAt, updatedAt: createdAt, firstReplyAt: null, solvedAt: null, closedAt: null, rating: null
      };
      if (cust.level === '高管' && !t.tags.includes('高管')) t.tags.push('高管');
      messages.push({ id: mid++, ticketId: id, authorType: 'customer', authorId: cust.id, body: bodies[type], internal: false, createdAt });
      if (status !== 'new') {
        let tcur = createdAt + ri(5, priority === 'urgent' ? 40 : 300) * MIN;
        if (tcur > now) tcur = now - MIN;
        const ag = assigneeId || pick(members).id;
        messages.push({ id: mid++, ticketId: id, authorType: 'system', authorId: '', body: `工单已分配给 ${agents.find(a => a.id === ag).name}`, internal: true, createdAt: tcur - MIN });
        messages.push({ id: mid++, ticketId: id, authorType: 'agent', authorId: ag, body: agentReplies[0], internal: false, createdAt: tcur });
        t.firstReplyAt = tcur;
        const rounds = ri(0, 3);
        for (let r = 0; r < rounds; r++) {
          tcur += ri(10, 600) * MIN; if (tcur > now) break;
          if (rnd() > 0.7) messages.push({ id: mid++, ticketId: id, authorType: 'agent', authorId: ag, body: pick(notes), internal: true, createdAt: tcur });
          else messages.push({ id: mid++, ticketId: id, authorType: 'customer', authorId: cust.id, body: pick(custReplies), internal: false, createdAt: tcur });
          tcur += ri(5, 240) * MIN; if (tcur > now) break;
          messages.push({ id: mid++, ticketId: id, authorType: 'agent', authorId: ag, body: pick(agentReplies.slice(1)), internal: false, createdAt: tcur });
        }
        if (tcur > now) tcur = now - MIN;
        t.updatedAt = tcur;
        if (status === 'solved' || status === 'closed') {
          t.solvedAt = tcur + ri(1, 60) * MIN;
          if (t.solvedAt > now) t.solvedAt = now - MIN;
          t.updatedAt = t.solvedAt;
          if (status === 'closed') t.closedAt = Math.min(now - MIN, t.solvedAt + ri(1, 3) * DAY);
          if (rnd() > 0.35) {
            const score = pick([5, 5, 5, 4, 4, 4, 3, 2, 1]);
            t.rating = { score, comment: score >= 4 ? pick(['响应很快，问题解决了', '工程师很专业', '远程处理很方便', '']) : pick(['等待时间太长', '没有彻底解决问题', '']), at: t.solvedAt + HOUR };
          }
        }
      }
      tickets.push(t);
    }

    const slaPolicies = [
      { id: 's1', name: '紧急工单 SLA', priority: 'urgent', firstResponse: 15, resolve: 240, enabled: true },
      { id: 's2', name: '高优先级 SLA', priority: 'high', firstResponse: 30, resolve: 480, enabled: true },
      { id: 's3', name: '普通工单 SLA', priority: 'normal', firstResponse: 120, resolve: 1440, enabled: true },
      { id: 's4', name: '低优先级 SLA', priority: 'low', firstResponse: 480, resolve: 4320, enabled: true }
    ];
    const triggers = [
      { id: 'r1', name: '高管报障自动设为高优先级并打标签', enabled: true, event: 'create', conditions: [{ field: 'customer.level', op: 'is', value: '高管' }], actions: [{ type: 'set_priority', value: 'high' }, { type: 'add_tag', value: '高管' }], runs: 14 },
      { id: 'r2', name: '标题含“密码”转账号组', enabled: true, event: 'create', conditions: [{ field: 'subject', op: 'contains', value: '密码' }], actions: [{ type: 'set_group', value: 'g3' }, { type: 'set_type', value: '服务请求' }], runs: 9 },
      { id: 'r3', name: '病毒类报障转安全组并升级为紧急', enabled: true, event: 'create', conditions: [{ field: 'subject', op: 'contains', value: '病毒' }], actions: [{ type: 'set_group', value: 'g5' }, { type: 'set_priority', value: 'urgent' }, { type: 'add_tag', value: '安全事件' }], runs: 4 },
      { id: 'r6', name: '网络组新工单自动分配（负载均衡）', enabled: true, event: 'create', conditions: [{ field: 'groupId', op: 'is', value: 'g2' }], actions: [{ type: 'auto_assign', value: '' }], runs: 22 },
      { id: 'r4', name: '员工回复已解决工单时重新打开', enabled: true, event: 'customer_reply', conditions: [{ field: 'status', op: 'is', value: 'solved' }], actions: [{ type: 'set_status', value: 'open' }], runs: 3 },
      { id: 'r5', name: '监控告警工单升级为紧急', enabled: false, event: 'create', conditions: [{ field: 'channel', op: 'is', value: '监控告警' }], actions: [{ type: 'set_priority', value: 'urgent' }], runs: 0 }
    ];
    const macros = [
      { id: 'm1', name: '首次响应-已受理', body: '您好，IT 服务台已受理您的报障，工单号 {{ticket.id}}，工程师会尽快与您联系。', actions: [{ type: 'set_status', value: 'open' }] },
      { id: 'm2', name: '请求补充信息', body: '您好，为便于定位问题，请补充：\n1. 问题出现时间\n2. 报错截图\n3. 资产编号（贴在主机侧面）\n感谢配合！', actions: [{ type: 'set_status', value: 'pending' }] },
      { id: 'm3', name: '问题已解决', body: '您好，{{customer.name}}，您报障的问题已处理完毕，如仍有异常请直接回复本工单。', actions: [{ type: 'set_status', value: 'solved' }] },
      { id: 'm4', name: '转网络组', body: '您好，您的问题需要网络组进一步排查，已为您转交，预计 2 小时内回复。', actions: [{ type: 'set_group', value: 'g2' }, { type: 'add_tag', value: '已升级' }] }
    ];
    const kbCategories = [{ id: 'k1', name: '新员工指南' }, { id: 'k2', name: '常见问题' }, { id: 'k3', name: '账号与权限' }, { id: 'k4', name: '故障自助排查' }];
    const articles = [
      { id: 'art1', cat: 'k1', title: '新员工 IT 入职指南', body: '# 欢迎加入永联\n\n## 第一天需要完成\n1. 领取办公电脑并登录域账号\n2. 首次登录后按提示修改密码\n3. 安装 VPN 客户端\n\n## 遇到问题\n通过 **员工自助门户** 提交工单，或拨打 IT 服务台分机 8000。', views: 1532, published: true, updatedAt: now - 10 * DAY },
      { id: 'art2', cat: 'k2', title: '工单状态说明', body: '## 工单状态\n- **新建**：刚提交，尚未受理\n- **处理中**：工程师正在处理\n- **待回复**：等待您补充信息\n- **已解决**：已处理，等待您确认\n- **已关闭**：工单结束', views: 864, published: true, updatedAt: now - 20 * DAY },
      { id: 'art3', cat: 'k3', title: '公司密码策略与重置方法', body: '## 密码要求\n- 至少 10 位\n- 同时包含大写字母、小写字母、数字和特殊字符\n- 不能包含账号名\n- 每 90 天需修改一次\n\n## 忘记密码\n通过员工自助门户提交「密码重置」工单，账号组会在 30 分钟内处理。', views: 421, published: true, updatedAt: now - 5 * DAY },
      { id: 'art4', cat: 'k4', title: 'VPN 连接失败怎么办？', body: '## 自助排查步骤\n1. 确认本地网络可以正常上网\n2. 退出 VPN 客户端后重新登录\n3. 检查账号是否被锁定\n4. 更新 VPN 客户端到最新版本\n\n以上方法无效时请提交工单，并附上客户端报错截图。', views: 2210, published: true, updatedAt: now - 2 * DAY },
      { id: 'art5', cat: 'k2', title: 'IT 服务时效（SLA）说明', body: '## 响应时效承诺\n- 紧急：15 分钟响应，4 小时内解决\n- 高：30 分钟响应，8 小时内解决\n- 普通：2 小时响应，24 小时内解决\n- 低：8 小时响应，3 天内解决', views: 312, published: true, updatedAt: now - 15 * DAY },
      { id: 'art6', cat: 'k4', title: '打印机常见故障处理（草稿）', body: '## 排查要点\n- 检查打印机是否在线\n- 清除打印队列', views: 0, published: false, updatedAt: now - DAY }
    ];
    const notifications = [
      { id: 'n1', agentId: 'a1', text: '工单 #10001 已创建，尚未分配', ticketId: 10001, read: false, at: now - 30 * MIN },
      { id: 'n2', agentId: 'a1', text: '工单 #10003 即将违反 SLA', ticketId: 10003, read: false, at: now - 2 * HOUR }
    ];
    return {
      version: 2,
      settings: { companyName: '永联科技', portalTitle: '永联 IT 服务台', csatEnabled: true, autoCloseDays: 3, pwdExpireDays: 90, maxLoginFails: 5, lockMinutes: 15 },
      groups, agents, customers, tickets, messages, nextMsgId: mid, nextTicketId: 10001 + N,
      slaPolicies, triggers, macros, kbCategories, articles, notifications,
      customFields: [
        { key: 'system', label: '涉及系统/设备', type: 'select', options: systems, required: false },
        { key: 'assetNo', label: '资产编号', type: 'text', required: false }
      ],
      types, channels, tagPool, titles: TITLES, depts, levels: ['普通员工', '部门经理', '高管']
    };
  }
  return { build, TITLES, get demoDigest() { return INIT_DIGEST; } };
})();

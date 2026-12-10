/* 测试数据生成（确定性随机，可重复） */
const Seed = (() => {
  let s = 20261210;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;

  function build() {
    s = 20261210;
    const now = Date.now();
    const groups = [
      { id: 'g1', name: '一线客服组', desc: '负责首次响应与常规咨询' },
      { id: 'g2', name: '技术支持组', desc: '处理产品故障与技术问题' },
      { id: 'g3', name: '售后服务组', desc: '退换货、维修与投诉处理' },
      { id: 'g4', name: 'VIP 客户组', desc: '重点客户专属服务' }
    ];
    const agents = [
      { id: 'a1', name: '系统管理员', email: 'admin@yonlink.com', role: 'admin', groups: ['g1', 'g2', 'g3', 'g4'], status: 'online' },
      { id: 'a2', name: '王晓雨', email: 'wangxy@yonlink.com', role: 'supervisor', groups: ['g1'], status: 'online' },
      { id: 'a3', name: '李明哲', email: 'limz@yonlink.com', role: 'agent', groups: ['g1'], status: 'online' },
      { id: 'a4', name: '张佳琪', email: 'zhangjq@yonlink.com', role: 'agent', groups: ['g1', 'g4'], status: 'busy' },
      { id: 'a5', name: '陈思远', email: 'chensy@yonlink.com', role: 'agent', groups: ['g2'], status: 'online' },
      { id: 'a6', name: '刘子涵', email: 'liuzh@yonlink.com', role: 'supervisor', groups: ['g2'], status: 'away' },
      { id: 'a7', name: '赵一鸣', email: 'zhaoym@yonlink.com', role: 'agent', groups: ['g3'], status: 'online' },
      { id: 'a8', name: '孙悦', email: 'sunyue@yonlink.com', role: 'agent', groups: ['g3'], status: 'offline' },
      { id: 'a9', name: '周婷', email: 'zhouting@yonlink.com', role: 'agent', groups: ['g4'], status: 'online' },
      { id: 'a10', name: '吴昊天', email: 'wuht@yonlink.com', role: 'agent', groups: ['g2', 'g3'], status: 'busy' }
    ];
    agents.forEach(a => a.password = '123456');

    const companies = ['华东智造科技有限公司', '北辰物流集团', '星河零售连锁', '蓝海医疗器械', '云帆教育科技', '恒信金融服务', '绿源农业发展', '天择新能源', '博远信息技术', '安居地产控股', '个人客户'];
    const surn = '张王李赵刘陈杨黄周吴徐孙胡朱高林何郭马罗梁宋郑谢韩唐冯于董萧程曹袁邓许傅沈曾彭吕苏卢蒋蔡贾丁魏薛叶阎余潘杜戴夏钟汪田任姜范方石姚谭廖邹熊金陆郝孔白崔康毛邱秦江史顾侯邵孟龙万段雷钱汤尹黎易常武乔贺赖龚文';
    const given = ['伟', '芳', '娜', '敏', '静', '磊', '强', '洋', '艳', '勇', '军', '杰', '娟', '涛', '明', '超', '秀英', '霞', '平', '刚', '桂英', '建华', '晨', '欣怡', '子轩', '浩然', '梓涵', '宇航', '雨桐', '思琪'];
    const levels = ['普通', '普通', '普通', '银卡', '金卡', 'VIP'];
    const customers = [];
    for (let i = 1; i <= 60; i++) {
      const name = pick(surn.split('')) + pick(given);
      const company = pick(companies);
      customers.push({
        id: 'c' + i, name,
        email: `user${i}@${['qq.com', '163.com', 'example.com', 'yonlink-demo.cn'][i % 4]}`,
        phone: '1' + pick(['38', '39', '58', '86', '77', '35']) + String(ri(10000000, 99999999)),
        company, level: company === '个人客户' ? pick(['普通', '银卡']) : pick(levels),
        tags: rnd() > 0.6 ? [pick(['老客户', '高价值', '易投诉', '渠道商', '新客户'])] : [],
        note: '', createdAt: now - ri(30, 400) * DAY
      });
    }

    const types = ['问题咨询', '故障报修', '投诉建议', '业务办理', '退换货'];
    const channels = ['邮件', '电话', '在线客服', '微信', '网页表单', 'API'];
    const products = ['永联云呼叫中心', '永联在线客服', '永联工单系统', '永联智能机器人', '永联质检平台'];
    const subjects = {
      '问题咨询': ['如何开通坐席子账号？', '请问年费套餐包含哪些功能', '发票开具流程咨询', '数据导出格式是否支持 Excel', '能否对接企业微信？', '账号权限如何分配', '咨询 API 调用频率限制', '是否支持私有化部署'],
      '故障报修': ['登录后页面白屏无法操作', '来电无法弹屏', '工单附件上传失败', '机器人回复延迟严重', '短信验证码收不到', '录音文件无法播放', '报表数据与实际不符', '坐席状态无法切换'],
      '投诉建议': ['客服响应太慢，等待超过30分钟', '希望增加夜间值班服务', '对上次维修结果不满意', '建议优化移动端界面', '多次反馈问题未得到解决'],
      '业务办理': ['申请增加 20 个坐席', '变更合同联系人', '申请续费并升级套餐', '申请开通海外线路', '申请导出全部历史数据'],
      '退换货': ['耳麦设备收到即损坏申请换货', '多购买的授权申请退款', '话机型号发错需要更换', '申请退回试用设备']
    };
    const bodies = {
      '问题咨询': '您好，我们公司正在使用贵司的产品，想咨询一下相关问题，麻烦尽快回复，谢谢！',
      '故障报修': '从今天上午开始出现这个问题，已经尝试清除缓存和更换浏览器，仍然无法解决，影响了我们正常业务，请尽快处理。',
      '投诉建议': '这个问题已经反映过一次了，希望你们能够重视，给出明确的处理方案和时间。',
      '业务办理': '请帮忙办理相关业务，需要提供什么资料请告知，我们这边会配合。',
      '退换货': '订单已签收，但存在问题，请安排退换货处理，需要寄回的地址请提供一下。'
    };
    const agentReplies = ['您好，感谢您的反馈，我们已经收到您的问题，正在为您核实处理，请稍候。', '您好，经核实，该问题是由于浏览器缓存导致，请按 Ctrl+F5 强制刷新后重试。', '您好，已为您提交至技术部门处理，预计 2 小时内给您答复。', '您好，相关操作步骤已发送至您的邮箱，请查收。如有疑问随时联系我们。', '您好，问题已处理完毕，请您确认一下是否恢复正常。'];
    const custReplies = ['好的，谢谢！', '已经试过了，还是不行，麻烦再看看。', '收到，问题已经解决了，非常感谢！', '请问大概什么时候能处理好？', '好的，我等你们消息。'];
    const notes = ['已联系技术同事确认，属于已知问题，补丁预计本周发布。', '客户为重点客户，注意回复时效。', '需要财务协助确认退款金额。', '已电话回访客户，客户表示认可。'];
    const tagPool = ['紧急', '重复反馈', '需回访', 'Bug', '功能需求', '账务', '已升级', '大客户'];
    const statusW = ['new', 'open', 'open', 'open', 'pending', 'pending', 'solved', 'solved', 'solved', 'closed', 'closed', 'closed'];
    const prioW = ['urgent', 'high', 'high', 'normal', 'normal', 'normal', 'normal', 'low', 'low'];
    const typeGroup = { '问题咨询': 'g1', '故障报修': 'g2', '投诉建议': 'g3', '业务办理': 'g1', '退换货': 'g3' };

    const tickets = [], messages = [];
    let mid = 1;
    const N = 180;
    for (let i = 0; i < N; i++) {
      const id = 10001 + i;
      const type = pick(types);
      const cust = pick(customers);
      const status = i < 6 ? 'new' : pick(statusW);
      const priority = pick(prioW);
      const groupId = cust.level === 'VIP' ? 'g4' : typeGroup[type];
      const members = agents.filter(a => a.groups.includes(groupId) && a.role !== 'admin');
      const assigneeId = status === 'new' ? '' : (rnd() > 0.08 ? pick(members).id : '');
      // 越新的工单越可能未解决
      const age = status === 'new' ? ri(5, 240) * MIN : status === 'open' || status === 'pending' ? ri(1, 72) * HOUR : ri(1, 30) * DAY;
      const createdAt = now - age;
      const t = {
        id, subject: pick(subjects[type]), status, priority, type,
        channel: pick(channels), customerId: cust.id, assigneeId, groupId,
        tags: rnd() > 0.5 ? [pick(tagPool)] : [], followers: [],
        fields: { product: pick(products), orderNo: rnd() > 0.5 ? 'YL' + ri(2026000000, 2026999999) : '' },
        createdAt, updatedAt: createdAt, firstReplyAt: null, solvedAt: null, closedAt: null, rating: null
      };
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
            t.rating = { score, comment: score >= 4 ? pick(['服务很好，响应及时', '问题解决了，谢谢', '专业耐心', '']) : pick(['等待时间太长', '没有彻底解决问题', '']), at: t.solvedAt + HOUR };
          }
        }
      }
      tickets.push(t);
    }

    const slaPolicies = [
      { id: 's1', name: '紧急工单 SLA', priority: 'urgent', firstResponse: 30, resolve: 240, enabled: true },
      { id: 's2', name: '高优先级 SLA', priority: 'high', firstResponse: 60, resolve: 480, enabled: true },
      { id: 's3', name: '普通工单 SLA', priority: 'normal', firstResponse: 240, resolve: 1440, enabled: true },
      { id: 's4', name: '低优先级 SLA', priority: 'low', firstResponse: 480, resolve: 4320, enabled: true }
    ];
    const triggers = [
      { id: 'r1', name: 'VIP 客户工单自动分派到 VIP 组并设为高优先级', enabled: true, event: 'create', conditions: [{ field: 'customer.level', op: 'is', value: 'VIP' }], actions: [{ type: 'set_group', value: 'g4' }, { type: 'set_priority', value: 'high' }, { type: 'add_tag', value: '大客户' }], runs: 12 },
      { id: 'r2', name: '标题含“退款”自动转售后服务组', enabled: true, event: 'create', conditions: [{ field: 'subject', op: 'contains', value: '退款' }], actions: [{ type: 'set_group', value: 'g3' }, { type: 'set_type', value: '退换货' }], runs: 5 },
      { id: 'r3', name: '故障报修自动添加 Bug 标签并转技术支持组', enabled: true, event: 'create', conditions: [{ field: 'type', op: 'is', value: '故障报修' }], actions: [{ type: 'add_tag', value: 'Bug' }, { type: 'set_group', value: 'g2' }], runs: 31 },
      { id: 'r6', name: '技术支持组新工单自动分配（负载均衡）', enabled: true, event: 'create', conditions: [{ field: 'groupId', op: 'is', value: 'g2' }], actions: [{ type: 'auto_assign', value: '' }], runs: 18 },
      { id: 'r4', name: '客户回复已解决工单时重新打开', enabled: true, event: 'customer_reply', conditions: [{ field: 'status', op: 'is', value: 'solved' }], actions: [{ type: 'set_status', value: 'open' }], runs: 3 },
      { id: 'r5', name: '投诉建议类工单升级为紧急', enabled: false, event: 'create', conditions: [{ field: 'type', op: 'is', value: '投诉建议' }], actions: [{ type: 'set_priority', value: 'urgent' }], runs: 0 }
    ];
    const macros = [
      { id: 'm1', name: '首次响应-已受理', body: '您好，感谢您联系永联客服！您的问题我们已经受理，工单号为 {{ticket.id}}，我们会尽快为您处理，请耐心等待。', actions: [{ type: 'set_status', value: 'open' }] },
      { id: 'm2', name: '请求补充信息', body: '您好，为了更快地帮您定位问题，请提供以下信息：\n1. 问题出现的时间\n2. 相关截图\n3. 使用的浏览器及版本\n感谢配合！', actions: [{ type: 'set_status', value: 'pending' }] },
      { id: 'm3', name: '问题已解决', body: '您好，{{customer.name}}，您反馈的问题已经处理完毕，如还有其他疑问，欢迎随时联系我们。祝您工作顺利！', actions: [{ type: 'set_status', value: 'solved' }] },
      { id: 'm4', name: '转技术支持', body: '您好，您的问题需要技术同事进一步排查，已为您转交技术支持组，预计 2 小时内回复。', actions: [{ type: 'set_group', value: 'g2' }, { type: 'add_tag', value: '已升级' }] }
    ];
    const kbCategories = [{ id: 'k1', name: '快速入门' }, { id: 'k2', name: '常见问题' }, { id: 'k3', name: '账号与计费' }, { id: 'k4', name: '故障排查' }];
    const articles = [
      { id: 'art1', cat: 'k1', title: '5 分钟上手永联工单系统', body: '# 欢迎使用永联工单系统\n\n本文帮助您快速了解系统的核心功能。\n\n## 创建工单\n1. 点击左侧「工单」进入工单列表\n2. 点击右上角「新建工单」\n3. 填写客户、标题、描述等信息后提交\n\n## 处理工单\n在工单详情页可以 **回复客户** 或 **添加内部备注**，右侧可以修改状态、优先级、受理人等属性。', views: 1532, published: true, updatedAt: now - 10 * DAY },
      { id: 'art2', cat: 'k2', title: '工单状态说明', body: '## 工单状态\n- **新建**：工单刚创建，尚未被处理\n- **处理中**：客服正在处理\n- **待回复**：等待客户补充信息\n- **已解决**：问题已处理，等待客户确认\n- **已关闭**：工单结束，不可再回复', views: 864, published: true, updatedAt: now - 20 * DAY },
      { id: 'art3', cat: 'k3', title: '如何申请开具发票', body: '## 开票流程\n1. 登录管理后台，进入「费用中心」\n2. 选择需要开票的订单\n3. 填写开票信息并提交\n\n发票将在 3 个工作日内开具，电子发票会发送至您的邮箱。', views: 421, published: true, updatedAt: now - 5 * DAY },
      { id: 'art4', cat: 'k4', title: '页面白屏怎么办？', body: '## 解决步骤\n1. 按 `Ctrl + F5` 强制刷新页面\n2. 清除浏览器缓存与 Cookie\n3. 推荐使用最新版 Chrome 浏览器\n4. 检查是否开启了广告拦截插件\n\n如以上方法均无效，请提交工单并附上控制台截图。', views: 2210, published: true, updatedAt: now - 2 * DAY },
      { id: 'art5', cat: 'k2', title: 'SLA 服务等级说明', body: '## 响应时效承诺\n- 紧急：30 分钟首次响应，4 小时内解决\n- 高：1 小时首次响应，8 小时内解决\n- 普通：4 小时首次响应，24 小时内解决\n- 低：8 小时首次响应，3 天内解决', views: 312, published: true, updatedAt: now - 15 * DAY },
      { id: 'art6', cat: 'k4', title: '来电无法弹屏排查指南（草稿）', body: '## 排查要点\n- 检查坐席是否已签入\n- 检查浏览器通知权限', views: 0, published: false, updatedAt: now - DAY }
    ];
    const notifications = [
      { id: 'n1', agentId: 'a1', text: '工单 #10001 已创建，尚未分配', ticketId: 10001, read: false, at: now - 30 * MIN },
      { id: 'n2', agentId: 'a1', text: '工单 #10003 即将违反 SLA', ticketId: 10003, read: false, at: now - 2 * HOUR }
    ];
    return {
      version: 1,
      settings: { companyName: '永联科技', portalTitle: '永联客户服务中心', csatEnabled: true, autoCloseDays: 3 },
      groups, agents, customers, tickets, messages, nextMsgId: mid, nextTicketId: 10001 + N,
      slaPolicies, triggers, macros, kbCategories, articles, notifications,
      customFields: [
        { key: 'product', label: '产品线', type: 'select', options: products, required: false },
        { key: 'orderNo', label: '订单号', type: 'text', required: false }
      ],
      types, channels, tagPool
    };
  }
  return { build };
})();

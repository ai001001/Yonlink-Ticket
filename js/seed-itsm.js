/* ITSM 测试数据：资产 CMDB、问题、变更、值班排班 */
(() => {
  const base = Seed.build;
  Seed.build = () => {
    const db = base();
    let s = 3141592;
    const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
    const pick = a => a[Math.floor(rnd() * a.length)];
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const now = Date.now(), DAY = 86400000, HOUR = 3600000;
    const members = gid => db.agents.filter(a => a.groups.includes(gid) && a.role !== 'admin');
    const lead = gid => members(gid).find(a => a.role === 'supervisor') || members(gid)[0];

    /* ---------- 资产 ---------- */
    const assets = [];
    let n = 1;
    const aid = () => 'AS-' + String(n++).padStart(4, '0');
    const add = o => { const a = Object.assign({ id: aid(), status: '在用', ownerId: '', dept: '', ip: '', location: '', purchasedAt: now - ri(100, 1500) * DAY, note: '' }, o); a.warrantyEnd = a.purchasedAt + ri(2, 5) * 365 * DAY; assets.push(a); return a; };
    db.customers.forEach(c => { const lap = rnd() > 0.4; add({ name: `${c.name}的${lap ? '笔记本' : '台式机'}`, type: lap ? '笔记本' : '台式机', model: pick(lap ? ['ThinkPad T14', 'ThinkPad X1 Carbon', 'Dell Latitude 5440', 'HP EliteBook 840'] : ['Dell OptiPlex 7010', 'Lenovo M90q', 'HP ProDesk 600']), ownerId: c.id, dept: c.dept, groupId: 'g1', location: pick(['总部 A 座', '总部 B 座', '研发楼']) + ' ' + ri(2, 18) + 'F', ip: '10.20.' + Math.floor(c.id.slice(1) / 200 + 1) + '.' + (Number(c.id.slice(1)) + 10) }); });
    ['A 座 3F', 'A 座 8F', 'B 座 5F', '研发楼 2F', '研发楼 6F', '总裁办'].forEach(l => add({ name: `打印机-${l}`, type: '打印机', model: pick(['HP LaserJet M507', 'Canon iR-ADV C3826', 'Ricoh IM C3000']), groupId: 'g1', location: l, ip: '10.20.200.' + ri(10, 90) }));
    [['核心交换机-01', 'Huawei S12708'], ['核心交换机-02', 'Huawei S12708'], ['出口防火墙', 'Fortinet FG-600E'], ['VPN 网关', 'Sangfor SSL M5400'], ['无线控制器', 'Huawei AC6805']].forEach(([nm, m]) => add({ name: nm, type: '网络设备', model: m, groupId: 'g2', location: '数据中心 机柜 ' + ri(1, 20), ip: '10.0.0.' + ri(1, 50) }));
    [['ERP 生产库', 'Oracle 19c RAC'], ['OA 业务库', 'MySQL 8.0 主从'], ['数据仓库', 'PostgreSQL 15'], ['呼叫中心库', 'SQL Server 2019']].forEach(([nm, m]) => add({ name: nm, type: '数据库', model: m, groupId: 'g6', location: '数据中心', ip: '10.0.10.' + ri(1, 60) }));
    for (let i = 1; i <= 10; i++) add({ name: `虚拟机-${['app', 'web', 'test', 'bi'][i % 4]}-${String(i).padStart(2, '0')}`, type: '虚拟机', model: `${pick([4, 8, 16])}C/${pick([16, 32, 64])}G`, groupId: 'g9', location: 'vSphere 集群 ' + ri(1, 3), ip: '10.0.20.' + ri(10, 200) });
    [['OA 系统', 'g7'], ['ERP 系统', 'g7'], ['邮件系统', 'g3'], ['呼叫中心平台', 'g4'], ['数据平台', 'g8'], ['域控与统一身份认证', 'g3']].forEach(([nm, g]) => add({ name: nm, type: '业务系统', model: '内部系统', groupId: g, location: '数据中心' }));
    assets.filter(() => rnd() > 0.93).forEach(a => a.status = pick(['维修中', '库存']));
    db.assets = assets;
    db.assetTypes = ['笔记本', '台式机', '打印机', '网络设备', '数据库', '虚拟机', '业务系统', '服务器'];

    // 工单关联资产
    const byName = nm => assets.find(a => a.name === nm);
    db.tickets.forEach(t => {
      const sys = t.fields.system, c = db.customers.find(x => x.id === t.customerId);
      let a = null;
      if (sys === '办公电脑') a = assets.find(x => x.ownerId === c.id);
      else if (sys === '打印机') a = pick(assets.filter(x => x.type === '打印机'));
      else if (sys === 'VPN') a = byName(t.subject.includes('Wi-Fi') ? '无线控制器' : 'VPN 网关');
      else if (sys === '数据库') a = pick(assets.filter(x => x.type === '数据库'));
      else if (sys === '虚拟机/云桌面') a = pick(assets.filter(x => x.type === '虚拟机'));
      else if (sys === '邮箱') a = byName('邮件系统');
      else a = byName(sys);
      if (a) { t.assetId = a.id; t.fields.assetNo = a.id; }
    });

    /* ---------- 问题 ---------- */
    const bySubj = {};
    db.tickets.forEach(t => (bySubj[t.subject] = bySubj[t.subject] || []).push(t));
    const cands = Object.values(bySubj).filter(x => x.length >= 3).sort((a, b) => b.length - a.length).slice(0, 6);
    const pst = ['investigating', 'investigating', 'known', 'known', 'resolved', 'closed'];
    const causes = ['客户端版本与服务端协议不兼容', '数据库索引缺失导致全表扫描', '证书即将过期引起握手失败', '交换机端口协商异常', '第三方接口超时未设置重试'];
    db.problems = cands.map((ts, i) => {
      const t0 = ts[0], status = pst[i];
      const p = { id: 'PRB-' + String(i + 1).padStart(3, '0'), title: `【多发】${t0.subject}`, status, priority: i < 2 ? 'high' : 'normal', groupId: t0.groupId, ownerId: lead(t0.groupId).id,
        description: `近期共有 ${ts.length} 张工单反映「${t0.subject}」，需排查根本原因。`, rootCause: status === 'investigating' ? '' : causes[i % causes.length],
        workaround: status === 'investigating' ? '' : '临时方案：重启客户端或切换备用线路。', ticketIds: ts.map(t => t.id), createdAt: Math.min(...ts.map(t => t.createdAt)), updatedAt: now - ri(1, 48) * HOUR,
        log: [{ at: Math.min(...ts.map(t => t.createdAt)) + HOUR, by: lead(t0.groupId).id, text: '创建问题并关联相关工单' }] };
      ts.forEach(t => t.problemId = p.id);
      return p;
    });

    /* ---------- 变更 ---------- */
    const chg = [
      ['VPN 网关固件升级至 8.6', '普通', '中', 'g2', 'pending'], ['ERP 生产库补丁安装', '普通', '高', 'g6', 'pending'], ['核心交换机端口扩容', '标准', '低', 'g2', 'approved'],
      ['OA 系统 v5.3 版本发布', '普通', '中', 'g7', 'implementing'], ['邮件系统证书更换', '紧急', '高', 'g3', 'done'], ['虚拟化集群新增 2 台宿主机', '普通', '中', 'g9', 'done'],
      ['数据平台 Hive 参数调整', '普通', '低', 'g8', 'rejected'], ['出口防火墙策略调整（开放 443 端口）', '标准', '低', 'g2', 'done'], ['呼叫中心平台扩容 10 坐席', '普通', '中', 'g4', 'draft']
    ];
    db.changes = chg.map(([title, type, risk, gid, status], i) => {
      const req = pick(members(gid)), created = now - ri(1, 15) * DAY;
      const ps = status === 'done' || status === 'rejected' ? created + ri(1, 3) * DAY : now + ri(1, 7) * DAY;
      const c = { id: 'CHG-' + String(i + 1).padStart(4, '0'), title, type, risk, status, groupId: gid, requesterId: req.id,
        plannedStart: ps, plannedEnd: ps + ri(1, 4) * HOUR, impact: risk === '高' ? '变更期间相关业务中断约 30 分钟' : '对业务无明显影响',
        plan: '1. 变更前备份配置\n2. 按实施手册执行变更\n3. 变更后功能验证', rollback: '恢复变更前备份配置，回退时间约 15 分钟',
        approvers: [], ticketIds: [], createdAt: created, updatedAt: created, log: [{ at: created, by: req.id, text: '创建变更申请' }] };
      if (status !== 'draft') {
        c.approvers = ITSM_RULES.approvers(db, c).map(id => ({ agentId: id, decision: status === 'pending' ? 'pending' : status === 'rejected' ? 'rejected' : 'approved', comment: status === 'rejected' ? '影响面评估不充分，请补充后重新提交' : '', at: status === 'pending' ? null : created + 2 * HOUR }));
        if (status === 'pending' && c.approvers.length > 1) { c.approvers[0].decision = 'approved'; c.approvers[0].at = created + HOUR; }
        c.log.push({ at: created + 600000, by: req.id, text: '提交审批' });
        if (['approved', 'implementing', 'done'].includes(status)) c.log.push({ at: created + 2 * HOUR, by: c.approvers[c.approvers.length - 1] ? c.approvers[c.approvers.length - 1].agentId : req.id, text: type === '标准' ? '标准变更，自动批准' : '审批通过' });
        if (status === 'rejected') c.log.push({ at: created + 2 * HOUR, by: c.approvers[0].agentId, text: '审批驳回' });
        if (status === 'implementing' || status === 'done') c.log.push({ at: ps, by: req.id, text: '开始实施' });
        if (status === 'done') { c.log.push({ at: c.plannedEnd, by: req.id, text: '实施完成，验证通过' }); c.result = '成功'; }
      }
      const rel = db.tickets.filter(t => t.groupId === gid).slice(0, ri(0, 2));
      c.ticketIds = rel.map(t => t.id); rel.forEach(t => (t.changeIds = t.changeIds || []).push(c.id));
      return c;
    });

    /* ---------- 值班 ---------- */
    db.oncall = [];
    const d0 = new Date(); d0.setHours(0, 0, 0, 0);
    for (let k = -7; k <= 20; k++) {
      const day = U.ymd(new Date(d0.getTime() + k * DAY));
      db.groups.forEach((g, gi) => {
        const ms = members(g.id); if (!ms.length) return;
        const idx = ((k + 70 + gi) % ms.length + ms.length) % ms.length;
        db.oncall.push({ date: day, groupId: g.id, primary: ms[idx].id, backup: ms.length > 1 ? ms[(idx + 1) % ms.length].id : '' });
      });
    }
    // 值班分配触发器示例
    db.triggers.push({ id: 'r7', name: '监控告警工单分配给今日值班工程师', enabled: true, event: 'create', conditions: [{ field: 'channel', op: 'is', value: '监控告警' }], actions: [{ type: 'assign_oncall', value: '' }], runs: 6 });
    /* ---------- 服务目录 ---------- */
    const F = (label, type = 'text', options = [], required = true) => ({ label, type, options, required });
    const cat = [
      ['新员工电脑申请', '💻', 'g1', true, 48, '为新入职员工申请办公电脑与基础软件', [F('入职人员姓名'), F('入职日期', 'date'), F('电脑类型', 'select', ['标准笔记本', '高性能笔记本', '台式机']), F('特殊软件需求', 'textarea', [], false)]],
      ['软件安装申请', '🧩', 'g1', false, 8, '安装公司正版授权软件', [F('软件名称'), F('版本', 'text', [], false), F('用途说明', 'textarea')]],
      ['VPN 远程访问开通', '🔐', 'g2', true, 24, '开通外网访问公司内网的 VPN 权限', [F('使用期限', 'select', ['1 个月', '3 个月', '长期']), F('访问的系统', 'textarea')]],
      ['邮箱容量扩容', '📮', 'g3', false, 8, '个人邮箱空间不足时申请扩容', [F('目标容量', 'select', ['10GB', '20GB', '50GB'])]],
      ['密码重置', '🔑', 'g3', false, 1, '域账号、邮箱或业务系统密码重置', [F('系统', 'select', ['域账号', '邮箱', 'OA 系统', 'ERP 系统', 'VPN'])]],
      ['数据库访问权限', '🗄', 'g6', true, 24, '申请数据库只读或读写权限', [F('数据库', 'select', ['ERP 生产库', 'OA 业务库', '数据仓库']), F('权限类型', 'select', ['只读', '读写']), F('申请原因', 'textarea')]],
      ['虚拟机申请', '🖥', 'g9', true, 24, '申请测试或业务虚拟机', [F('CPU/内存', 'select', ['2C/4G', '4C/8G', '8C/16G', '16C/32G']), F('磁盘（GB）'), F('操作系统', 'select', ['CentOS 7', 'Ubuntu 22.04', 'Windows Server 2022']), F('使用期限', 'select', ['1 个月', '3 个月', '长期'])]],
      ['会议保障支持', '🎤', 'g1', false, 4, '重要会议的投屏、音视频设备现场保障', [F('会议时间', 'date'), F('会议室'), F('参会人数', 'text', [], false)]]
    ];
    db.catalog = cat.map(([name, icon, groupId, needApproval, slaHours, desc, fields], i) => ({ id: 'cat' + (i + 1), name, icon, groupId, needApproval, slaHours, desc, type: '服务请求', enabled: true, count: ri(3, 40), fields: fields.map((f, j) => Object.assign({ key: 'f' + (j + 1) }, f)) }));
    db.audit = [{ at: now - 2 * HOUR, by: 'a1', action: '修改系统设置', detail: '初始化系统' }];
    /* ---------- 工作日历（示例数据，请按国务院当年放假安排维护） ---------- */
    db.settings.businessHours = { start: '09:00', end: '18:00', workdays: [1, 2, 3, 4, 5],
      holidays: [['2027-01-01', '元旦'], ['2027-02-06', '春节'], ['2027-02-07', '春节'], ['2027-02-08', '春节'], ['2027-02-09', '春节'], ['2027-02-10', '春节'], ['2027-02-11', '春节'], ['2027-02-12', '春节'], ['2027-04-05', '清明节'], ['2027-05-01', '劳动节'], ['2027-05-02', '劳动节'], ['2027-05-03', '劳动节']].map(([date, name]) => ({ date, name })),
      extraWorkdays: [['2027-02-20', '春节调休上班']].map(([date, name]) => ({ date, name })) };
    db.slaPolicies.forEach(p => { p.calendar = p.priority === 'urgent' ? '24x7' : 'business'; });
    /* ---------- 工单模板 ---------- */
    db.ticketTemplates = [
      { id: 'tpl1', name: '电脑故障报修', subject: '电脑故障：', description: '故障现象：\n出现时间：\n资产编号：\n是否影响办公：', type: '故障报修', priority: 'normal', groupId: 'g1', tags: ['硬件'] },
      { id: 'tpl2', name: '账号解锁 / 密码重置', subject: '账号解锁：', description: '账号：\n系统：\n已核实身份方式：', type: '服务请求', priority: 'high', groupId: 'g3', tags: ['权限'] },
      { id: 'tpl3', name: '网络故障', subject: '网络故障：', description: '位置（楼层 / 工位）：\n有线 / 无线：\n影响人数：', type: '故障报修', priority: 'high', groupId: 'g2', tags: [] },
      { id: 'tpl4', name: '安全事件上报', subject: '安全事件：', description: '事件类型（钓鱼 / 病毒 / 泄露）：\n发现时间：\n已采取措施：', type: '故障报修', priority: 'urgent', groupId: 'g5', tags: ['安全事件'] }
    ];
    db.version = 5;
    return db;
  };
})();

/* 审批规则（变更）：标准变更免审批；普通变更由技能组组长审批；紧急或高风险变更需组长 + 管理员（CAB）审批 */
const ITSM_RULES = {
  approvers(db, c) {
    if (c.type === '标准') return [];
    const lead = db.agents.find(a => a.groups.includes(c.groupId) && a.role === 'supervisor' && a.id !== c.requesterId);
    const admin = db.agents.find(a => a.role === 'admin');
    const ids = [];
    if (lead) ids.push(lead.id);
    if ((c.type === '紧急' || c.risk === '高' || !lead) && admin) ids.push(admin.id);
    return [...new Set(ids)];
  }
};

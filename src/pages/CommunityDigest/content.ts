export const reviewDate = '2026-11-28';

export const official = {
  coc: 'https://www.chaosium.com/cthulhu-quickstart/',
  beacon: 'https://chaosium.itch.io/the-lightless-beacon',
  fu: 'https://need.games/fabula-ultima/',
};

function reddit(sub: string, id: string) {
  return `https://www.reddit.com/r/${sub}/comments/${id}/`;
}

function xiaohongshu(id: string) {
  return `https://www.xiaohongshu.com/explore/${id}`;
}

function issue(system: 'coc' | 'fu', number: number) {
  const repo = system === 'coc'
    ? 'Miskatonic-Investigative-Society/CoC7-FoundryVTT'
    : 'League-of-Fabulous-Developers/FoundryVTT-Fabula-Ultima';
  return `https://github.com/${repo}/issues/${number}`;
}

export const scenarios = [
  {
    id: 'beacon', title: 'The Lightless Beacon', name: '熄灯的灯塔', tone: '孤岛 · 封闭空间',
    use: '想用短场体验孤岛调查和生存压力。',
    prep: '备团先标两条备用线索，再决定危机何时升级。',
    href: official.beacon, link: 'Chaosium · 官方发布',
  },
  {
    id: 'haunting', title: 'The Haunting', name: '闹鬼之屋', tone: '都市 · 查档走访',
    use: '想体验先问人、查档，再进现场的经典调查节奏。',
    prep: '提前标出手记、传闻和找得到它们的地点。',
    href: official.coc, link: 'Chaosium · 快速入门',
  },
  {
    id: 'weeds', title: '高阙凉 · 中文原创', name: '野草', tone: '湿地 · 失踪案',
    use: '想开中文原创短团。作者建议 2–3 人、1–2 小时。',
    prep: '用农场失踪案开场，把异常留给现场探索。',
    href: xiaohongshu('6b00ab95000000002a038ba0'), link: '小红书 · 作者发布',
  },
];

export const reviewGroups = [
  {
    name: 'Reddit', kind: '主持复盘与玩法讨论', posts: [
      { title: '入门模组实跑比较', note: '对照手卡、调查节点和结局节奏', url: reddit('callofcthulhu', '141xnex') },
      { title: '新 KP 的第一场单次团', note: '关于短团挑选和道具准备的讨论', url: reddit('callofcthulhu', '1fc6mpn') },
      { title: '灯塔适合新 KP 吗？', note: '原帖复盘了调查停顿和线索节奏', url: reddit('callofcthulhu', '1f5o071') },
      { title: '给新 KP 的经验整理', note: '快速入门与开团准备', url: reddit('callofcthulhu', 'pqrqgk') },
      { title: '怎么处理调查检定失败', note: '讨论怎样让失败改变局势', url: reddit('callofcthulhu', '166cf3n') },
      { title: '图书馆使用反复失败怎么办', note: '备用来源和检定代价', url: reddit('callofcthulhu', 'bncd1a') },
      { title: '第二次 FU 开团的零号团复盘', note: '把角色和世界共创放到一起', url: reddit('fabulaultima', '1dhdl40') },
      { title: 'FU 零号团该准备什么', note: '定调、共创与开场安排', url: reddit('fabulaultima', '1c52ds6') },
      { title: 'FU 陌生队伍的主持体验', note: '先用 Press Start 试玩法', url: reddit('fabulaultima', '1jqwp1m') },
      { title: '第一次带 FU 有什么建议', note: '先确定角色概念，再看职业', url: reddit('rpg', '1b6d0bz') },
    ],
  },
  {
    name: '小红书', kind: '中文原创与桌边经验', posts: [
      { title: '选 CoC 模组有它的技巧', note: '读本顺畅与实跑线索断点', url: xiaohongshu('69e997ec0000000023021c20') },
      { title: 'CoC 模组发布：野草', note: '首场对照里的中文短团候选', url: xiaohongshu('6b00ab95000000002a038ba0') },
      { title: 'CoC 模组《逆火》先行版', note: '适合试阅，作者标注 8–12 小时', url: xiaohongshu('6b0a32d9000000002301226d') },
      { title: '跑团不舒服，可以直接喊停', note: '桌前约定与桌中暂停', url: xiaohongshu('6a9f62c80000000012036d7b') },
      { title: '为什么写的 CoC 模组没人跑', note: '作者聊初版测试桌和重制版试跑', url: xiaohongshu('6a24f70500000000350265ad') },
      { title: '跑团规则推荐：最终物语', note: '中文玩家介绍 JRPG 式跑团体验', url: xiaohongshu('6afd8d83000000002a01dcd7') },
      { title: '最终物语入门指北（二）', note: '中文入门系列', url: xiaohongshu('699fd2a3000000000e03d00f') },
      { title: '最终物语跑团战报', note: '用报纸形式记录队伍旅程', url: xiaohongshu('6a11a59e000000003601a50c') },
    ],
  },
  {
    name: 'GitHub', kind: 'Foundry 玩家与开发者讨论', posts: [
      { title: 'CoC · 理智检定显示', note: '讨论怎样区分理智和一般检定', url: issue('coc', 865) },
      { title: 'CoC · 追逐路线分支', note: '单路径界面怎样表达可选路线', url: issue('coc', 1310) },
      { title: 'CoC · 调查员创建向导的技能选择', note: '讨论车卡时重复技能如何显示', url: issue('coc', 1868) },
      { title: 'FU · 进度钟的显示空间', note: '队伍页上进度钟挤占其他内容', url: issue('fu', 1372) },
      { title: 'FU · 羁绊的可读性', note: '玩家希望能一眼扫读羁绊', url: issue('fu', 1055) },
      { title: 'FU · 窄窗口的羁绊关系图', note: '讨论关系图的响应式排版', url: issue('fu', 947) },
    ],
  },
];

export type Lang = 'zh' | 'en';
export const WORKBENCH_PLUGINS = ['casebook', 'video-digest', 'github-daily', 'wechat-summary'] as const;
export type PluginId = (typeof WORKBENCH_PLUGINS)[number];
export type ScaffoldModuleId =
  | 'bili-cli'
  | 'asr'
  | 'media-tools'
  | 'cron-daemon'
  | 'stats-core'
  | 'render-bundle';
export type PeriodPreset = '日' | '周' | '月' | '季' | '年';
export type VideoPreset = 'auto' | 'timeline' | 'deep-read' | 'mindmap' | 'blender';
export type GithubFocusPreset = 'auto' | 'inbox' | 'activity' | 'radar' | 'trending';
export type DeliveryFormat = 'png' | 'html' | 'md' | 'json';

export interface ScaffoldOptions {
  stateIsolation: boolean;
  cronHosted: boolean;
  agentEditorial: boolean;
  deliveryFormat: DeliveryFormat;
}

export interface CustomSkillConfig {
  skillName: string;
  cronExpr: string;
  sourceType: 'rss' | 'webhook' | 'local-dir';
}

export interface HeatmapDay {
  date: string;
  weekIdx: number;
  dayOfWeek: number;
  level: 0 | 1 | 2 | 3 | 4;
  unknown?: boolean;
  videosCount: number;
  peakWindow: string;
  topPartition: string;
  noteZh: string;
  noteEn: string;
}

export interface PartitionSlice {
  id: string;
  nameZh: string;
  nameEn: string;
  share: number;
  uniqueVideos: number;
  activeDays: number;
  color: string;
  keywordsZh: string[];
  keywordsEn: string[];
}

export interface VideoPresetSpec {
  id: VideoPreset;
  flag: string;
  nameZh: string;
  nameEn: string;
  taglineZh: string;
  taglineEn: string;
  samplingZh: string;
  samplingEn: string;
  blocksZh: string[];
  blocksEn: string[];
  autoRuleZh: string;
  autoRuleEn: string;
  promptTemplateZh: string;
  promptTemplateEn: string;
  outputsZh: string[];
  outputsEn: string[];
  cliExample: string;
  hasGoalLoop?: boolean;
}

export interface PipelineStageSpec {
  step: string;
  id: string;
  titleZh: string;
  titleEn: string;
  artifact: string;
  artifactEn: string;
  inputsZh: string;
  inputsEn: string;
  ruleZh: string;
  ruleEn: string;
  outputsZh: string;
  outputsEn: string;
}

export interface BlenderGoalStep {
  iter: number;
  phaseZh: string;
  phaseEn: string;
  score: number;
  passed: boolean;
  checkZh: string;
  checkEn: string;
  nextActionZh: string;
  nextActionEn: string;
  scriptFocus: string;
}

export const REPORT_RELIABILITY_STAGES: PipelineStageSpec[] = [
  {
    step: '01',
    id: 'collect',
    titleZh: '分头抓数据',
    titleEn: 'Separate Captures',
    artifact: '日快照',
    artifactEn: 'Daily Snapshot',
    inputsZh: '观看历史、动态、账号信息、收藏、稍后再看',
    inputsEn: 'History, feed, profile, favorites, watch-later',
    ruleZh: '各来源分开限时抓取；某一项超时只记作缺失、不清空别的，遇风控立刻停止。',
    ruleEn: 'Each source has its own timeout; one timeout never wipes others, and rate-limits halt immediately.',
    outputsZh: '标好完整/样本/缺失的日快照',
    outputsEn: 'Daily snapshot tagged verified / sample / missing',
  },
  {
    step: '02',
    id: 'delta',
    titleZh: '同视频对进度',
    titleEn: 'Match Progress',
    artifact: '观看增量',
    artifactEn: 'Watch Delta',
    inputsZh: '昨天和今天抓到的同一条视频记录',
    inputsEn: 'Adjacent daily records for the same video',
    ruleZh: '只对比同一视频+分P 的进度变化，绝不拿视频总片长冒充你看了多久。',
    ruleEn: 'Compares identical video+part progress only; never guesses watch time from duration.',
    outputsZh: '真实增加的观看进度',
    outputsEn: 'Real positive watch-progress delta',
  },
  {
    step: '03',
    id: 'integrity',
    titleZh: '缺了写「未知」',
    titleEn: 'Honest Gaps',
    artifact: 'report.json',
    artifactEn: 'report.json',
    inputsZh: '日快照 + 账号核验信息 + 稍后再看清单',
    inputsEn: 'Daily captures + profile check + watch-later list',
    ruleZh: '没抓到的日子老实写「未知」，绝不拿 0 凑数；单次稍后再看只作状态记录不硬对比。',
    ruleEn: 'Missing days stay labeled Unknown instead of zero; single watch-later reads stay snapshot-only.',
    outputsZh: '不掺水的统计账本',
    outputsEn: 'Fact-checked ledger without zero-padding',
  },
  {
    step: '04',
    id: 'receipt',
    titleZh: '补齐重画 · 不重发',
    titleEn: 'Refresh & Dedupe',
    artifact: '四件套报告',
    artifactEn: '4-Format Bundle',
    inputsZh: '最新统计结果 + 发送回执记录',
    inputsEn: 'Updated ledger + delivery receipt log',
    ruleZh: '还没发出去的旧报告，缺的数据补齐后会自动重画；已经发出签收的绝不重复发。',
    ruleEn: 'Refreshes unclaimed reports when data improves; already-sent receipts never resend.',
    outputsZh: 'PNG / HTML / MD / JSON + 防重发回执',
    outputsEn: 'PNG / HTML / MD / JSON + deduplicated receipt',
  },
];

export const STUDY_PIPELINE_STAGES: PipelineStageSpec[] = [
  {
    step: '01',
    id: 'acquire',
    titleZh: '抓片取证',
    titleEn: 'Grab Evidence',
    artifact: 'evidence.json',
    artifactEn: 'evidence.json',
    inputsZh: '本地视频、授权 B 站视频、清单或已有证据包',
    inputsEn: 'Local video, Bilibili link, manifest, or saved bundle',
    ruleZh: '先把字幕和关键画面提出来存成证据包；出稿后自动删掉临时音视频，不占硬盘。',
    ruleEn: 'Extracts captions and key frames first, then cleans up temporary media files after publishing.',
    outputsZh: '带时间码的字幕与画面证据',
    outputsEn: 'Timestamped captions & frame evidence',
  },
  {
    step: '02',
    id: 'preset',
    titleZh: '选对写法',
    titleEn: 'Pick Note Style',
    artifact: 'plan.json',
    artifactEn: 'plan.json',
    inputsZh: '4 套预设模板，或直接输入你的阅读目的',
    inputsEn: '4 built-in presets, or let Agent choose for your goal',
    ruleZh: '定下整篇笔记用哪种章节模板（时间轴 / 实操步骤 / 思维导图 / Blender），不用死背参数。',
    ruleEn: 'Locks chapter structure (Timeline, Practical, Mindmap, or Blender) before writing.',
    outputsZh: '定好结构与写法的大纲计划',
    outputsEn: 'Locked structure & writing plan',
  },
  {
    step: '03',
    id: 'compose',
    titleZh: '挑帧写稿',
    titleEn: 'Sample & Draft',
    artifact: 'draft.json',
    artifactEn: 'draft.json',
    inputsZh: '证据包 + 写法计划（支持分批写稿）',
    inputsEn: 'Evidence bundle + writing plan (batched)',
    ruleZh: '只在关键转折处精准抽几张图（最多 24 张），按 4 章一批写，每句都标明原片时间出处。',
    ruleEn: 'Samples <=24 targeted shots at key moments and drafts in batches of 4 with real timestamps.',
    outputsZh: '带原片出处的成稿与查漏结果',
    outputsEn: 'Cited draft chapters & tail-coverage check',
  },
  {
    step: '04',
    id: 'deliver',
    titleZh: '出件与验收',
    titleEn: 'Export & Gate',
    artifact: 'course/*',
    artifactEn: 'course/*',
    inputsZh: '校对完的成稿（修改文案时支持复用旧证据离线重排）',
    inputsEn: 'Checked draft (offline edits reuse old evidence without re-downloading)',
    ruleZh: '一次输出网页、Markdown 和长图；Blender 路线会多一道空白工程实渲打分，达标才放行。',
    ruleEn: 'Exports HTML, MD & long PNG together; Blender runs clean-scene render checks before passing.',
    outputsZh: 'lesson.html + lesson.md + 长图 (+ 3D 验收)',
    outputsEn: 'lesson.html + lesson.md + long PNG (+ 3D check)',
  },
];

export const PERIOD_CRON_MAP: Record<
  PeriodPreset,
  { cron: string; scheduleZh: string; scheduleEn: string; focusZh: string; focusEn: string }
> = {
  日: {
    cron: '30 8 * * *',
    scheduleZh: '每天 08:30 (北京时间)',
    scheduleEn: 'Daily 08:30 CST',
    focusZh: '昨天哪段最密、在哪些视频之间换台',
    focusEn: 'Peak hours yesterday & channel hopping trail',
  },
  周: {
    cron: '0 11 * * 1',
    scheduleZh: '每周一 11:00',
    scheduleEn: 'Mon 11:00 CST',
    focusZh: '星期 × 时段热力、最密的几段记录',
    focusEn: 'Weekday × hour heatmap & dense sessions',
  },
  月: {
    cron: '0 14 1 * *',
    scheduleZh: '每月 1 日 14:00',
    scheduleEn: '1st of month 14:00',
    focusZh: '活跃日历、跨天重复遇见的 UP 和视频',
    focusEn: 'Activity calendar & recurring creators',
  },
  季: {
    cron: '0 17 1 1,4,7,10 *',
    scheduleZh: '季初 1 日 17:00',
    scheduleEn: 'Quarter start 17:00',
    focusZh: '上季各月分区怎么变、季度热力卷轴',
    focusEn: 'Partition shifts across months & scroll map',
  },
  年: {
    cron: '0 20 1 1 *',
    scheduleZh: '元旦 20:00',
    scheduleEn: 'Jan 1st 20:00',
    focusZh: '上年月度走势、季度章节、跨月重逢',
    focusEn: 'Annual trend, chapters & cross-month revisits',
  },
};

export const SYNTHETIC_HEATMAP: HeatmapDay[] = (() => {
  const days: HeatmapDay[] = [];
  const start = new Date('2025-10-01T00:00:00Z');
  const partitions = [
    { zh: '知识 · 工程复盘', en: 'Tech & Engineering' },
    { zh: '科技 · 数码硬件', en: 'Science & Hardware' },
    { zh: '动画 · 幕后手书', en: 'Animation & Craft' },
    { zh: '影视 · 纪录片', en: 'Film & Docs' },
    { zh: '游戏 · 独立设计', en: 'Indie Game Dev' },
  ];
  const windows = ['22:00 - 23:45', '12:30 - 13:15', '23:10 - 01:05', '08:15 - 08:45', '19:40 - 21:20'];
  for (let i = 0; i < 84; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const dateStr = d.toISOString().slice(0, 10);
    const weekIdx = Math.floor(i / 7);
    const dayOfWeek = i % 7;
    const hash = (i * 37 + 13) % 19;
    const isUnknown = i === 18 || i === 19 || i === 46;
    const level: 0 | 1 | 2 | 3 | 4 = isUnknown
      ? 0
      : hash > 15
        ? 4
        : hash > 11
          ? 3
          : hash > 6
            ? 2
            : hash > 2
              ? 1
              : 0;
    const part = partitions[i % partitions.length];
    const win = windows[i % windows.length];
    const count = isUnknown ? 0 : level === 0 ? 0 : level * 4 + (i % 3);
    days.push({
      date: dateStr,
      weekIdx,
      dayOfWeek,
      level,
      unknown: isUnknown,
      videosCount: count,
      peakWindow: isUnknown ? '--' : win,
      topPartition: isUnknown ? '--' : part.zh,
      noteZh: isUnknown
        ? '当天未采到快照，口径记为「未知」而非 0。'
        : level >= 3
          ? `夜间在「${part.zh}」连续回看，疑似说好只刷五分钟。`
          : level === 0
            ? '当天离线摸鱼成功，未留下观看留痕。'
            : `零散浏览 ${count} 条记录，集中在 ${win}。`,
      noteEn: isUnknown
        ? 'No snapshot captured; marked as Unknown rather than zero.'
        : level >= 3
          ? `Dense binge session in ${part.en} around ${win}.`
          : level === 0
            ? 'Clean offline day with zero recorded watch traces.'
            : `Light browse of ${count} entries around ${win}.`,
    });
  }
  return days;
})();

export const PARTITION_SLICES: PartitionSlice[] = [
  {
    id: 'knowledge',
    nameZh: '知识与工程',
    nameEn: 'Knowledge & Eng',
    share: 34,
    uniqueVideos: 118,
    activeDays: 56,
    color: '#235789',
    keywordsZh: ['CLI 工作流', '架构复盘', 'Agent 托管', '开源脚本'],
    keywordsEn: ['CLI Workflow', 'Architecture', 'Agent Hosting', 'Open Source'],
  },
  {
    id: 'tech',
    nameZh: '科技与数码',
    nameEn: 'Tech & Hardware',
    share: 25,
    uniqueVideos: 84,
    activeDays: 44,
    color: '#D94322',
    keywordsZh: ['迷你主机', 'NAS 挂机', '低功耗服务器', '终端工具'],
    keywordsEn: ['Mini PC', 'Home NAS', 'Low-Power Bot', 'Terminal'],
  },
  {
    id: 'animation',
    nameZh: '动画与动效',
    nameEn: 'Motion & Craft',
    share: 19,
    uniqueVideos: 62,
    activeDays: 31,
    color: '#C77D18',
    keywordsZh: ['逐帧手绘', 'AE 脚本', 'APNG 压缩', '定格动画'],
    keywordsEn: ['Frame-by-Frame', 'AE Scripting', 'APNG', 'Stop Motion'],
  },
  {
    id: 'game',
    nameZh: '独立游戏开发',
    nameEn: 'Indie Game Dev',
    share: 13,
    uniqueVideos: 41,
    activeDays: 24,
    color: '#1D6F42',
    keywordsZh: ['程序化动画', '状态机', 'Shader 笔触', '美术管线'],
    keywordsEn: ['Procedural Anim', 'State Machine', 'Ink Shader', 'Pipeline'],
  },
  {
    id: 'film',
    nameZh: '纪录片与影视',
    nameEn: 'Docs & Cinema',
    share: 9,
    uniqueVideos: 27,
    activeDays: 16,
    color: '#6E675C',
    keywordsZh: ['工业考古', '排版史', '手艺人', '长片拆解'],
    keywordsEn: ['Industrial History', 'Typography', 'Craftsmanship', 'Essay'],
  },
];

export const VIDEO_PRESETS_CATALOG: VideoPresetSpec[] = [
  {
    id: 'timeline',
    flag: '自适应时间轴',
    nameZh: '时间轴速览',
    nameEn: 'Timeline Overview',
    taglineZh: '适合分享、访谈、排障视频：先通读全片再按话题切换分段，只在关键转折点截几张图。',
    taglineEn: 'For talks & walkthroughs: scans full video first, splits by topic shifts, and captures key moments.',
    samplingZh: '8s/帧 · 12张关键帧 · OCR 关',
    samplingEn: '8s/frame · 12 keyframes · OCR off',
    blocksZh: ['按话题分段', '关键点截图', '时间码直跳', '全片查漏'],
    blocksEn: ['Topic Chapters', 'Targeted Shots', 'Timestamp Jump', 'Full Coverage'],
    autoRuleZh: '默认首选：先读完整个视频再定段落，防止只看开头、漏掉结尾重点。',
    autoRuleEn: 'Default choice: inspects full video before outlining so closing takeaways are never missed.',
    promptTemplateZh:
      '按话题变化划分带起止时间的章节；说清核心观点与转折动作，时间码只做跳转定位，不逐句抄字幕。',
    promptTemplateEn:
      'Split into topic chapters with real timestamps; summarize key points and turns without copying raw captions.',
    outputsZh: ['lesson.md', 'lesson.html (单列时间轴)', 'lesson-long.png'],
    outputsEn: ['lesson.md', 'lesson.html (timeline)', 'lesson-long.png'],
    cliExample: 'study pipeline --preset auto',
  },
  {
    id: 'deep-read',
    flag: '实操 + 屏幕识字',
    nameZh: '逐段精读',
    nameEn: 'Deep-Read + OCR',
    taglineZh: '适合软件教程、代码演示：开启屏幕文字识别，按「去哪点 → 怎么做 → 怎么验 → 避坑」写清楚。',
    taglineEn: 'For tutorials & coding: reads on-screen text (OCR) and writes Menu Path, Steps, Checks & Warnings.',
    samplingZh: '5s/帧 · 14张关键帧 · OCR 开',
    samplingEn: '5s/frame · 14 keyframes · OCR on',
    blocksZh: ['菜单路径', '操作步骤', '完成标志', '避坑提醒'],
    blocksEn: ['Menu Path', 'Action Steps', 'Success Check', 'Pitfall Tip'],
    autoRuleZh: '当画面里有按钮菜单、命令或参数，且你想照着做出来时自动选用。',
    autoRuleEn: 'Chosen when screens show menus, CLI commands, or parameters you want to reproduce.',
    promptTemplateZh:
      '只写画面和 OCR 看得清的菜单路径与参数；看不清的标出来待核对，绝不脑补作者没演示的数值。',
    promptTemplateEn:
      'Write only paths and settings clearly seen in frames/OCR; mark unclear values instead of guessing.',
    outputsZh: ['evidence.json (含识字结果)', 'lesson.md', 'lesson.html'],
    outputsEn: ['evidence.json (with OCR)', 'lesson.md', 'lesson.html'],
    cliExample: 'study pipeline --preset practical --sampling practical',
  },
  {
    id: 'mindmap',
    flag: '理论 + 图解',
    nameZh: '思维导图',
    nameEn: 'Mindmap & Theory',
    taglineZh: '适合原理课、方案对比：用原片里的具体例子讲清概念因果和适用边界，按需配示意图。',
    taglineEn: 'For conceptual talks: turns video examples into clear concepts, cause chains, and boundary limits.',
    samplingZh: '16s/帧 · 8张关键帧 · OCR 关',
    samplingEn: '16s/frame · 8 keyframes · OCR off',
    blocksZh: ['核心概念', '因果脉络', '片中举例', '适用边界'],
    blocksEn: ['Core Concept', 'Cause Chain', 'Video Example', 'When Not to Use'],
    autoRuleZh: '以概念推导、路线对比为主的视频自动选用，不硬凑操作步骤清单。',
    autoRuleEn: 'Chosen for concept explanations and comparisons without forcing fake step-by-step checklists.',
    promptTemplateZh:
      '挑原片里最通俗的例子引出核心概念，写清楚什么场景好用、什么情况不适用；自画示意图单独标注来源。',
    promptTemplateEn:
      'Start from a concrete video example to explain core ideas and limits; tag custom diagrams separately.',
    outputsZh: ['lesson.md', 'lesson.html', 'lesson-long.png', '示意图 (按需)'],
    outputsEn: ['lesson.md', 'lesson.html', 'lesson-long.png', 'Diagrams (optional)'],
    cliExample: 'study pipeline --preset theory --sampling theory',
  },
  {
    id: 'blender',
    flag: '本地 3D 复刻 + 打分',
    nameZh: 'Blender 复刻',
    nameEn: 'Blender Replicate',
    taglineZh: '笔记归笔记，动手归动手：先把各 P 效果定为 Goal，再新建空白工程调 Blender 多角度实渲打分。',
    taglineEn: 'Turns chapters into testable Goals, tests assets in a clean .blend file, and scores multi-angle renders.',
    samplingZh: '3s/帧 · 18张关键帧 · OCR 开',
    samplingEn: '3s/frame · 18 keyframes · OCR on',
    blocksZh: ['定下 Goal', '空白工程试装', '多角度实渲', '过 88 分放行'],
    blocksEn: ['Target Goal', 'Clean File Test', 'Multi-Angle Render', '88pt Pass Gate'],
    autoRuleZh: '当视频教你做 3D 节点、材质、建模且需要本机实际跑通验证时选用。',
    autoRuleEn: 'Chosen for 3D shader/modeling tutorials that need real local Blender verification.',
    promptTemplateZh:
      '分清「原片做法 / 自己调的参数 / 实测结果」；任意一项没达标就打回重调，不覆盖已经通过的版本。',
    promptTemplateEn:
      'Separate video facts, tuned settings, and measured renders; failed checks request fixes without wiping passed files.',
    outputsZh: ['Asset .blend', 'goal_check.json', 'lesson.html + .md'],
    outputsEn: ['Asset .blend', 'goal_check.json', 'lesson.html + .md'],
    cliExample: 'study blender-check toon-face-threshold',
    hasGoalLoop: true,
  },
  {
    id: 'auto',
    flag: 'Agent 自主判型 · 动态调度',
    nameZh: '自主判型',
    nameEn: 'Agent Auto-Judge',
    taglineZh: '不用先猜该用哪套模板：Agent 先扫全片字幕密度、屏幕代码/UI 比例与 3D 特征，再自动路由挂载最合拍的预设卡匣。',
    taglineEn: 'No guesswork upfront: Agent inspects caption cadence, on-screen UI/code density, and 3D cues to route and mount the right preset.',
    samplingZh: '动态探针 · 1 次取证 · 自选 OCR',
    samplingEn: 'Probe scan · 1x capture · Auto OCR',
    blocksZh: ['扫描片型特征', '匹配 4 选 1 预设', '自生写法指令', '复用证据出稿'],
    blocksEn: ['Probe Video Signals', 'Pick 1 of 4 Presets', 'Synthesize Rules', 'Reuse Evidence'],
    autoRuleZh: '当你想直接丢进链接或输入学习目标，由 Agent 自主决定用时间轴、精读、导图还是 Blender 时选用。',
    autoRuleEn: 'Chosen when you drop a link or goal and let the Agent pick Timeline, Deep-Read, Mindmap, or Blender automatically.',
    promptTemplateZh:
      '先运行一次只读探针扫描全片字幕、屏幕文字密度与 3D 操作镜头，判定主导片型后再套用对应预设规范写稿。',
    promptTemplateEn:
      'Probe full captions, on-screen text density, and 3D cues first, then dispatch the best matching preset rules.',
    outputsZh: ['route_plan.json', 'lesson.md', 'lesson.html', 'lesson-long.png'],
    outputsEn: ['route_plan.json', 'lesson.md', 'lesson.html', 'lesson-long.png'],
    cliExample: 'study pipeline --preset auto',
  },
];

export interface AutoJudgeRouteDemo {
  id: string;
  targetPreset: Exclude<VideoPreset, 'auto'>;
  signalZh: string;
  signalEn: string;
  reasonZh: string;
  reasonEn: string;
  confidence: number;
  probeActionZh: string;
  probeActionEn: string;
}

export const AUTO_JUDGE_ROUTE_DEMOS: AutoJudgeRouteDemo[] = [
  {
    id: 'route-deep-read',
    targetPreset: 'deep-read',
    signalZh: '检测到高频代码终端 + IDE 菜单切换（屏幕字占比 68%）',
    signalEn: 'High terminal & IDE menu transitions detected (68% on-screen text)',
    reasonZh: '自动切入「逐段精读 + 屏幕识字」，确保菜单路径与命令参数逐字核对不漏。',
    reasonEn: 'Routes to Deep-Read + OCR so every menu path and CLI parameter is captured verbatim.',
    confidence: 96,
    probeActionZh: '开启 5s/帧 + Tesseract OCR',
    probeActionEn: 'Enable 5s/frame + Tesseract OCR',
  },
  {
    id: 'route-blender',
    targetPreset: 'blender',
    signalZh: '识别到 Shader Editor 节点连线与 Viewport 旋转渲染窗口',
    signalEn: 'Shader Editor node wiring & 3D Viewport orbit detected',
    reasonZh: '自动路由「Blender 复刻」，拉起本地空白工程与 88 分 Goal 实渲验收闭环。',
    reasonEn: 'Routes to Blender Replicate and launches the local 88-pt Goal render gate.',
    confidence: 94,
    probeActionZh: '探测本地 blender + 3s/帧采样',
    probeActionEn: 'Probe local blender + 3s/frame sampling',
  },
  {
    id: 'route-mindmap',
    targetPreset: 'mindmap',
    signalZh: '字幕以概念对照、因果推导与架构白板为主（无连续实操敲码）',
    signalEn: 'Concept comparisons, causal reasoning & whiteboard architecture framing',
    reasonZh: '自动启用「思维导图」，只画按需示意图并明确标注结论的适用边界。',
    reasonEn: 'Routes to Mindmap & Theory to preserve causal chains and explicit boundary limits.',
    confidence: 91,
    probeActionZh: '切换 16s/帧 + 概念边界标注',
    probeActionEn: 'Switch to 16s/frame + boundary tagging',
  },
  {
    id: 'route-timeline',
    targetPreset: 'timeline',
    signalZh: '访谈复盘与多段落话题分享，节奏平滑跨度长',
    signalEn: 'Multi-topic talk & walkthrough with distinct narrative shifts',
    reasonZh: '自动挂载「时间轴速览」，先全片扫完再按话题转折精准切章防漏结尾。',
    reasonEn: 'Routes to Timeline Overview to cover full-video turns including closing caveats.',
    confidence: 89,
    probeActionZh: '采用 8s/帧 + 尾段引用查漏',
    probeActionEn: 'Use 8s/frame + tail-coverage audit',
  },
];

export const BLENDER_GOAL_STEPS: BlenderGoalStep[] = [
  {
    iter: 1,
    phaseZh: '第 1 轮 · 空白工程试装',
    phaseEn: 'Round 1 · Clean Append',
    score: 52,
    passed: false,
    checkZh: '把做好的节点组追加进全新空白 .blend 里测试；第 1 次实渲的面部明暗过渡还不够干脆。',
    checkEn: 'Appends the NodeGroup into a fresh .blend file; first render shows face shadow edge is still soft.',
    nextActionZh: '打回重调 (52/88 分) → 按具体扣分项修改参数，不改动已锁定的参考文件。',
    nextActionEn: 'Needs Revision (52/88) -> Adjust shader step threshold per feedback.',
    scriptFocus: '检查 1 · 空白工程追加测试',
  },
  {
    iter: 2,
    phaseZh: '第 2 轮 · 转角度实渲',
    phaseEn: 'Round 2 · Multi-Angle Check',
    score: 79,
    passed: false,
    checkZh: '换默认和极限角度重开工程渲染；强侧光下阴影位置还稍微偏了一点，未达阈值。',
    checkEn: 'Re-opens saved file across default and extreme camera angles; side-light shadow still drifts slightly.',
    nextActionZh: '打回重调 (79/88 分) → 调整灯光隔离节点分支，保留本轮记录方便对比。',
    nextActionEn: 'Needs Revision (79/88) -> Refine light-isolation branch and re-run check.',
    scriptFocus: '检查 2 · 多角度与侧光实测',
  },
  {
    iter: 3,
    phaseZh: '第 3 轮 · 达标放行',
    phaseEn: 'Round 3 · Passed & Ready',
    score: 93,
    passed: true,
    checkZh: '空白工程导入、多角度和灯光独立性全部过关，确认可独立复用。',
    checkEn: 'Clean import, multi-angle poses, and lighting checks all passed.',
    nextActionZh: '达标放行 (93/88 分) → 解锁打包节点资产文件、网页讲义与长图笔记。',
    nextActionEn: 'Accepted (93/88) -> Releases reusable .blend asset + HTML/MD/PNG notes.',
    scriptFocus: '检查 3 · 全部 Goal 通过',
  },
];

export interface TimelineChapterDemo {
  id: string;
  range: string;
  titleZh: string;
  titleEn: string;
  shotAt: string;
  shotWhyZh: string;
  shotWhyEn: string;
  takeawayZh: string;
  takeawayEn: string;
  citedRefs: number;
}

export const TIMELINE_CHAPTER_DEMOS: TimelineChapterDemo[] = [
  {
    id: 'ch-01',
    range: '00:00 – 04:15',
    titleZh: '问题起手与环境范围',
    titleEn: 'Problem Framing & Scope',
    shotAt: '01:42',
    shotWhyZh: '讲者第一次贴出报错信息和文件结构，正好用这张图框定排查范围。',
    shotWhyEn: 'Speaker shows the error message and folder tree defining the issue scope.',
    takeawayZh: '按真正的话题转折分段，不搞机械的每 3 分钟切一刀。',
    takeawayEn: 'Splits at genuine topic turns instead of arbitrary fixed intervals.',
    citedRefs: 3,
  },
  {
    id: 'ch-02',
    range: '04:15 – 11:30',
    titleZh: '新旧方案速度对比',
    titleEn: 'Before vs After Comparison',
    shotAt: '08:19',
    shotWhyZh: '把旧办法耗时和新办法耗时的同屏对比表截下来插进正文，一图看懂差距。',
    shotWhyEn: 'Captures the side-by-side speed comparison chart directly into the section.',
    takeawayZh: '挑最能说明问题的一帧截图，省略前面重复铺垫的废话。',
    takeawayEn: 'Keeps the clearest frame proof and trims repetitive filler.',
    citedRefs: 5,
  },
  {
    id: 'ch-03',
    range: '11:30 – 16:40',
    titleZh: '结尾避坑与尾段查漏',
    titleEn: 'Closing Caveats & Tail Check',
    shotAt: '14:55',
    shotWhyZh: '片尾补充了版本兼容限制，专门截取防漏，避免只看前半段踩坑。',
    shotWhyEn: 'Captures late-video version restrictions so closing warnings stay covered.',
    takeawayZh: '自动核对结尾段落有没有引用到位，确保整条视频重点不遗漏。',
    takeawayEn: 'Audits tail citations automatically so closing takeaways are never dropped.',
    citedRefs: 4,
  },
];

export interface PracticalBlockDemo {
  type: 'route' | 'steps' | 'check' | 'warning';
  labelZh: string;
  labelEn: string;
  toneColor: string;
  timestamp: string;
  ocrBadge: string;
  titleZh: string;
  titleEn: string;
  itemsZh: string[];
  itemsEn: string[];
}

export const PRACTICAL_BLOCK_DEMOS: PracticalBlockDemo[] = [
  {
    type: 'route',
    labelZh: '菜单路径',
    labelEn: 'Menu Path',
    toneColor: '#235789',
    timestamp: '02:18',
    ocrBadge: '屏幕识字 · 菜单',
    titleZh: '去哪里点（只写画面里点过的菜单）',
    titleEn: 'Where to Click (Screen-Verified)',
    itemsZh: ['Preferences', 'Add-ons / Extensions', '启用 Local Asset Bridge', '指定缓存目录'],
    itemsEn: ['Preferences', 'Add-ons / Extensions', 'Enable Local Asset Bridge', 'Set Cache Folder'],
  },
  {
    type: 'steps',
    labelZh: '操作步骤',
    labelEn: 'Action Steps',
    toneColor: '#4C3D8F',
    timestamp: '05:44',
    ocrBadge: '屏幕识字 · 参数',
    titleZh: '跟着敲的命令与核对好的参数',
    titleEn: 'Exact Steps & Checked Numbers',
    itemsZh: [
      '新建工作目录，勾选「逐段精读」模板',
      '画面实测参数：每 5 秒一帧、开屏幕识字（看不清的线程数已标「待核对」）',
      '分批校对命令行参数和截图编号是否对上',
    ],
    itemsEn: [
      'Create workspace and select the Practical + OCR preset',
      'Verified settings: 5s interval, OCR on (blurry thread count flagged to verify)',
      'Match CLI parameters against captured screenshots batch by batch',
    ],
  },
  {
    type: 'check',
    labelZh: '完成标志',
    labelEn: 'Success Check',
    toneColor: '#1D6F42',
    timestamp: '09:12',
    ocrBadge: '屏幕识字 · 结果',
    titleZh: '怎么知道自己这一步做对了',
    titleEn: 'How to Tell It Worked',
    itemsZh: [
      '终端成功退出无报错；点开生成的网页版讲义，点击步骤时间能直接跳到 05:44 对应画面。',
    ],
    itemsEn: [
      'Process exits cleanly; clicking the step timestamp in HTML jumps straight to 05:44.',
    ],
  },
  {
    type: 'warning',
    labelZh: '避坑提醒',
    labelEn: 'Pitfall Tip',
    toneColor: '#C77D18',
    timestamp: '10:37',
    ocrBadge: '屏幕识字 · 报错',
    titleZh: '常见坑与换模板技巧',
    titleEn: 'Common Pitfalls & Tips',
    itemsZh: [
      '改换笔记写法时不需要重新下载视频，直接拿旧的证据包重排即可；弹幕里的偏方会单独注明不是作者原话。',
    ],
    itemsEn: [
      'Switching writing styles reuses the saved evidence bundle without re-downloading; commenter tips are labeled separately.',
    ],
  },
];

export interface TheoryNodeDemo {
  id: string;
  blockTypeZh: string;
  blockTypeEn: string;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  visualOrigin: 'evidence' | 'diagram' | 'interactive';
  visualLabelZh: string;
  visualLabelEn: string;
  boundaryZh: string;
  boundaryEn: string;
}

export const THEORY_NODE_DEMOS: TheoryNodeDemo[] = [
  {
    id: 'concept',
    blockTypeZh: '核心概念',
    blockTypeEn: 'Core Concept',
    titleZh: '取证与写法分开，改模板不重下视频',
    titleEn: 'Separate Capture from Writing Style',
    summaryZh:
      '视频里的字幕和截图取过一次就够了。想把「时间轴」换成「思维导图」，直接拿现有证据重新排版，省时又省流量。',
    summaryEn:
      'Capture frames and captions once; switch between Timeline and Mindmap anytime without re-downloading.',
    visualOrigin: 'diagram',
    visualLabelZh: '补充示意图 · 仅辅助理解（非原片截图）',
    visualLabelEn: 'Diagram Note · Drawn for clarity (not a video frame)',
    boundaryZh: '注意：如果最初没开屏幕识字，后来想补抓屏幕代码文字就需要重新取证一次。',
    boundaryEn: 'Note: enabling OCR later for blurred code slides requires re-capturing frames.',
  },
  {
    id: 'relation',
    blockTypeZh: '因果脉络',
    blockTypeEn: 'Cause Chain',
    titleZh: '前提条件 → 推导逻辑 → 不适用边界',
    titleEn: 'Premise -> Reasoning -> Limits',
    summaryZh:
      '讲原理的视频不硬塞「第一步、第二步」清单，而是顺着作者片中例子拆出三层因果关系，每个节点标清原片时间。',
    summaryEn:
      'Instead of forcing fake tutorials on lectures, maps out causes and conditions anchored to timestamps.',
    visualOrigin: 'interactive',
    visualLabelZh: '互动对照图 · 静态长图与网页版同步展示',
    visualLabelEn: 'Synced Visual · Shown in both HTML and PNG',
    boundaryZh: '只写作者在片中真正讲过的条件，跳过的数学推演老实标出「原片未展开」。',
    boundaryEn: 'Records only stated premises; skipped proofs are explicitly marked as omitted.',
  },
  {
    id: 'comparison',
    blockTypeZh: '方案对照',
    blockTypeEn: 'Tradeoff View',
    titleZh: '什么时候用「讲原理」vs「方案对比」',
    titleEn: 'When to Explain vs When to Compare',
    summaryZh:
      '梳理底层机制走概念+关系脉络；复盘「改前 vs 改后」架构取舍走对照表，需要时才配示意图，绝不为了凑数贴废图。',
    summaryEn:
      'Mechanism talks map concepts; architecture reviews use side-by-side tradeoffs with visuals only when needed.',
    visualOrigin: 'evidence',
    visualLabelZh: '原片截图 06:40 · 前后对照原画面',
    visualLabelEn: 'Source Frame 06:40 · Before/After Proof',
    boundaryZh: '每章最多放 3 张图，文字已经讲清的细节不再强行配图。',
    boundaryEn: 'At most 3 visuals per chapter—never pads obvious text with filler pictures.',
  },
];

export interface GithubFocusSpec {
  id: GithubFocusPreset;
  flag: string;
  slotCode: string;
  nameZh: string;
  nameEn: string;
  taglineZh: string;
  taglineEn: string;
  accent: string;
  commandSnippet: string;
  ruleZh: string;
  ruleEn: string;
  signals: string[];
  sectionsZh: string[];
  sectionsEn: string[];
}

export const GITHUB_FOCUS_CATALOG: GithubFocusSpec[] = [
  {
    id: 'inbox',
    flag: '--focus inbox',
    slotCode: 'GH-01',
    nameZh: '收件箱与 PR 待办',
    nameEn: 'Inbox & PR Triage',
    taglineZh: '先分清「需要我改」和「等上游评审」',
    taglineEn: 'Separate "needs my action" from "waiting upstream"',
    accent: '#C77D18',
    commandSnippet: 'python3 casebook.py github daily --focus inbox --snapshot "$GH/github-snapshot.json" --editorial "$GH/editorial.json" --require-editorial --out "$GH/daily"',
    ruleZh: '通知与 PR 队列分两路查询：收件箱 0 未读 ≠ 没有待处理 PR。',
    ruleEn: 'Notifications & PR search run on separate queries so silent queues never slip.',
    signals: ['notifications', 'prs-review-requested', 'prs-authored'],
    sectionsZh: ['今日晨读摘要', '需要我处理 · scroll-casebook #48', '等上游评审 · 2 条 PR', '其他已发出 PR · 3 条'],
    sectionsEn: ['Morning Summary', 'Action Needed · scroll-casebook #48', 'Awaiting Upstream · 2 PRs', 'Other Outbound PRs · 3'],
  },
  {
    id: 'activity',
    flag: '--focus activity',
    slotCode: 'GH-02',
    nameZh: '昨日活动与贡献',
    nameEn: 'Activity & Heatmap',
    taglineZh: '14 条事件分色分段条 + 52 周热力卷轴',
    taglineEn: '14-event segmented bar + 52-week contribution wall',
    accent: '#1D6F42',
    commandSnippet: 'python3 casebook.py github daily --focus activity --snapshot "$GH/github-snapshot.json" --editorial "$GH/editorial.json" --require-editorial --out "$GH/daily"',
    ruleZh: 'Push 事件数 ≠ Commit 提交数，不与年度贡献网格直接相加。',
    ruleEn: 'Push event count never pretends to equal commit count or heatmap totals.',
    signals: ['events-24h', 'contribution-grid-52w', 'profile-stats'],
    sectionsZh: ['账号画像 42 仓库 / 318 星标', '52 周贡献网格 · 金框日报日', '昨日 14 条可见活动分段条', '各仓库动作明细'],
    sectionsEn: ['Profile 42 Repos / 318 Stars', '52w Heatmap · Gold Focus Day', '14-Event Segmented Strip', 'Per-Repo Action Summary'],
  },
  {
    id: 'radar',
    flag: '--focus radar',
    slotCode: 'GH-03',
    nameZh: 'Feed 关注动态',
    nameEn: 'Feed · Watched Activity',
    taglineZh: '聚合 Watch、Star 与指定仓库的近期动态',
    taglineEn: 'Recent activity from watched, starred and tracked repositories',
    accent: '#235789',
    commandSnippet: 'python3 casebook.py github daily --focus radar --snapshot "$GH/github-snapshot.json" --editorial "$GH/editorial.json" --require-editorial --out "$GH/daily"',
    ruleZh: '登录首页 Feed 必须由宿主读取实际可见卡片及 More 分页；REST 事件仅为不同来源，未覆盖标未知。',
    ruleEn: 'Bounded recent activity; missing sources are unknown, old HEAD is not news.',
    signals: ['watch-list', 'branch-ahead-diff', 'baseline-lock'],
    sectionsZh: ['关注仓库动态（合成样稿）', '今日与昨日分开', 'EOF 覆盖声明'],
    sectionsEn: ['Tracked repo activity (synthetic demo)', 'Yesterday vs capture day', 'EOF Coverage'],
  },
  {
    id: 'trending',
    flag: '--focus trending',
    slotCode: 'GH-04',
    nameZh: '热榜与为你挑',
    nameEn: 'Trending & Picks',
    taglineZh: '官方完整日榜 × 跨主题最多 5 个精选',
    taglineEn: 'Complete daily Trending + up to 5 workflow-matched picks',
    accent: '#4C3D8F',
    commandSnippet: 'python3 casebook.py github daily --focus trending --snapshot "$GH/github-snapshot.json" --editorial "$GH/editorial.json" --require-editorial --out "$GH/daily"',
    ruleZh: '官方榜保持原顺序；精选筛近期活跃且有关注度的仓库，多主题轮询去重，由 Agent 说明用途。',
    ruleEn: 'Official rank stays unchanged; picks rotate active topics and include agent-written fit notes.',
    signals: ['global-trending-5', 'curated-picks-5', 'lang-filter'],
    sectionsZh: ['官方日榜（完整；样稿为合成5项）', '为你挑 · 跨主题去重', '星标 / 派生 / 推送时间卡'],
    sectionsEn: ['Official daily ranking (demo: 5 synthetic entries)', 'Curated picks across topics', 'Stars / Forks / Last Push'],
  },
  {
    id: 'auto',
    flag: '--focus auto',
    slotCode: 'AUTO-AI',
    nameZh: '自主判重点',
    nameEn: 'Auto-Focus',
    taglineZh: 'Agent 先扫 PR 阻塞，再自动选晨读编排',
    taglineEn: 'Agent inspects PR blockers & activity first, then tunes focus',
    accent: '#D94322',
    commandSnippet: 'python3 casebook.py github daily --focus auto --snapshot "$GH/github-snapshot.json" --editorial "$GH/editorial.json" --require-editorial --out "$GH/daily"',
    ruleZh: 'Agent 优先把需要你修改的 PR 提至首屏；工作日重评审，周末偏探索热榜。',
    ruleEn: 'Promotes blocking PRs to the top first; leans review on workdays, discovery on weekends.',
    signals: ['blocker-triage', 'weekday-balance', 'dynamic-summary'],
    sectionsZh: ['Agent 晨读优先级重排', '待办 / 活动 / 雷达全量汇总', '官方日榜与为你挑精选'],
    sectionsEn: ['Agent Morning Triage Order', 'Full Inbox + Activity + Radar', 'Official Trending & Picks'],
  },
];

export const GITHUB_PIPELINE_STAGES: PipelineStageSpec[] = [
  {
    step: '01',
    id: 'probe',
    titleZh: '拉取只读快照',
    titleEn: 'Fetch Snapshots',
    artifact: 'gh-snapshot',
    artifactEn: 'gh-snapshot',
    inputsZh: '账号统计、52 周贡献、PR 搜索与 24h 事件',
    inputsEn: 'Account stats, 52w calendar, PR search & 24h events',
    ruleZh: '分离拉取账号统计、贡献网格与事件流，绝不拿推送事件数混算提交数或年度贡献。',
    ruleEn: 'Queries stats, calendar, and events separately so PushEvent count never pads commits.',
    outputsZh: '带只读口径校验的 github-snapshot.json',
    outputsEn: 'Scope-verified github-snapshot.json',
  },
  {
    step: '02',
    id: 'triage',
    titleZh: '分责任裁决队列',
    titleEn: 'Triage PR Queue',
    artifact: 'triage-desk',
    artifactEn: 'triage-desk',
    inputsZh: 'notifications + Review 请求 + 已发出 PR',
    inputsEn: 'Notifications + review requests + authored PRs',
    ruleZh: '严格区分「需要我改」「等上游评审」「我发出的其余 PR」，收件箱 0 未读也不漏单。',
    ruleEn: 'Separates "my turn" vs "waiting upstream" even when inbox unread count is 0.',
    outputsZh: '优先处理队列与阻断原因清单',
    outputsEn: 'Prioritized action queue & blocker reasons',
  },
  {
    step: '03',
    id: 'radar',
    titleZh: '对比上游与热榜',
    titleEn: 'Diff Radar & Picks',
    artifact: 'radar-diff',
    artifactEn: 'radar-diff',
    inputsZh: '近期追踪/订阅/收藏 + 官方日榜 + 候选清单',
    inputsEn: 'Tracked upstream repos + trending top 5 + candidate picks',
    ruleZh: '检测关注仓库主分支基线（首次建立先锁基线不瞎猜），并按开发场景而非纯星标挑选推荐项目。',
    ruleEn: 'Checks tracked upstream branch baselines and ranks curated picks by workflow fit.',
    outputsZh: '上游分支领先报告 + 5 枚精选项目',
    outputsEn: 'Upstream baseline diff + 5 curated picks',
  },
  {
    step: '04',
    id: 'render',
    titleZh: '出齐四件套晨报',
    titleEn: 'Emit 4-Format Brief',
    artifact: 'daily/*',
    artifactEn: 'daily/*',
    inputsZh: '裁决完的工作台状态 + 52 周热力坐标',
    inputsEn: 'Triaged queue state + 52w contribution grid',
    ruleZh: '一并渲染深色黑曜石手账长图 PNG、离线互动 HTML 晨报、Markdown 与 github-daily/v1 JSON。',
    ruleEn: 'Renders dark obsidian PNG sheet, interactive HTML brief, Markdown, and JSON.',
    outputsZh: 'PNG + HTML + MD + JSON 晨报四件套',
    outputsEn: 'PNG + HTML + MD + JSON morning bundle',
  },
];

export interface GithubPrItem {
  repo: string;
  number: string;
  titleZh: string;
  titleEn: string;
  noteZh?: string;
  noteEn?: string;
}

export interface GithubProjectItem {
  rankLabel: string;
  name: string;
  categoryZh: string;
  categoryEn: string;
  whatZh: string;
  whatEn: string;
  whyZh: string;
  whyEn: string;
  stars: string;
  forks: string;
  lang: string;
  pushedAt: string;
}

export const GITHUB_DAILY_FIXTURE = {
  dateLabel: '2026.12.13',
  dateChinese: '2026 年 12 月 13 日 · 08:15 CST · 本地 gh 只读快照 · 仅采集公开事件',
  dateEnglish: 'Dec 13, 2026 · 08:15 CST · Read-Only gh CLI Snapshot · Public Events',
  account: {
    displayNameZh: 'yancongya',
    displayNameEn: 'yancongya',
    handle: '@yancongya',
    stats: [
      { key: 'repos', labelZh: '自有仓库', labelEn: 'Own Repos', subZh: '当前可见', subEn: 'Visible', value: 42 },
      { key: 'followers', labelZh: '关注者', labelEn: 'Followers', value: 29 },
      { key: 'following', labelZh: '正在关注', labelEn: 'Following', value: 36 },
      { key: 'starred', labelZh: '已加星标', labelEn: 'Starred', value: 318 },
    ],
    focusDayCount: 11,
    noteZh: '仅统计 gh auth 只读范围内的公开仓库与个人 Fork；未抓取组织私有仓，缺口指标如实留空。',
    noteEn: 'Covers readable public repos and personal forks via gh auth; private org stats remain isolated.',
  },
  summary: {
    eyebrowZh: '今日晨读',
    eyebrowEn: 'Morning Read',
    headlineZh: '先解 scroll-casebook #48 阻塞，再合入上游字幕修复',
    headlineEn: 'Unblock scroll-casebook #48 first, then pull yt-dlp subtitle fix',
    descZh:
      'scroll-casebook PR #48 收到边界审阅意见（未读通知为 0，由独立 PR 搜索兜底检出）；昨日共记录 14 条活动事件，yt-dlp 上游领先 7 个提交含 B 站 ai-zh VTT 时间轴补丁。',
    descEn:
      'scroll-casebook PR #48 flagged for edge-case guard (caught by standalone PR query despite 0 unread inbox); 14 public events yesterday and yt-dlp is +7 commits ahead with Bilibili ai-zh VTT fix.',
  },
  inbox: {
    unreadNotifications: 0,
    priority: {
      repo: 'yancongya/scroll-casebook #48',
      repoEn: 'yancongya/scroll-casebook #48',
      titleZh: 'Fix bili-history missing cid fallback · 需要我处理',
      titleEn: 'Fix bili-history missing cid fallback · Changes requested',
      noteZh: '审阅指出空 playlist_id 分支未做 None 防护，需补 single-file 回归用例并重跑 pytest。',
      noteEn: 'Reviewer flagged missing None guard on empty playlist_id branch; add regression test and re-run pytest.',
    },
    waitingUpstream: [
      {
        repo: 'anthropics/claude-code-action #314',
        repoEn: 'anthropics/claude-code-action #314',
        titleZh: 'feat: allow read-only tool profile manifest validation',
        titleEn: 'feat: allow read-only tool profile manifest validation',
      },
      {
        repo: 'astral-sh/uv #9821',
        repoEn: 'astral-sh/uv #9821',
        titleZh: 'docs(cron): clarify --offline wheel cache lockfile behavior',
        titleEn: 'docs(cron): clarify --offline wheel cache lockfile behavior',
      },
    ],
    trackedOutbound: [
      {
        repo: 'yancongya/bili-cli-fork #19',
        repoEn: 'yancongya/bili-cli-fork #19',
        titleZh: 'patch: preserve duration when history omits arc.duration',
        titleEn: 'patch: preserve duration when history omits arc.duration',
      },
      {
        repo: 'oven-sh/bun #15402',
        repoEn: 'oven-sh/bun #15402',
        titleZh: 'fix(sqlite): handle WAL checkpoint on read-only mount',
        titleEn: 'fix(sqlite): handle WAL checkpoint on read-only mount',
      },
      {
        repo: 'Textualize/rich #3612',
        repoEn: 'Textualize/rich #3612',
        titleZh: 'fix(table): wide CJK cell wrapping width calculation',
        titleEn: 'fix(table): wide CJK cell wrapping width calculation',
      },
    ],
    noteZh: '收件箱采集时未读为 0。PR 是另一路 gh search prs 查询：收件箱没未读，不等于没有待改补丁。',
    noteEn: 'Inbox unread was 0 at snapshot time; standalone gh search prs prevents silent review requests from slipping.',
  },
  activity: {
    totalEvents: 14,
    segments: [
      { key: 'push', labelZh: '推送事件', labelEn: 'Push', count: 7, color: '#76dc8f' },
      { key: 'pr-open', labelZh: '开启 PR', labelEn: 'Open PR', count: 2, color: '#a2baf6' },
      { key: 'pr-merge', labelZh: '合并 PR', labelEn: 'Merged PR', count: 2, color: '#c4a7ed' },
      { key: 'star', labelZh: '加星标', labelEn: 'Starred', count: 2, color: '#ecbb72' },
      { key: 'fork', labelZh: '派生仓库', labelEn: 'Forked', count: 1, color: '#9daaa7' },
    ],
    storiesZh: [
      {
        repo: 'yancongya/scroll-casebook',
        detail: '主分支与 feat/github-daily-layout 累计 5 次推送；合入 PR #46 热力卷轴校准与 PR #47 脚手架隔离。',
      },
      {
        repo: 'astral-sh/uv',
        detail: '派生上游并提交 PR #9821 离线缓存文档补丁，加星并记录到工具链底座。',
      },
      {
        repo: 'yancongya/bili-cli-fork',
        detail: '向 patch branch 推送 2 次 commit，兼容失效分 P 的空 duration 回退解析。',
      },
    ],
    storiesEn: [
      {
        repo: 'yancongya/scroll-casebook',
        detail: '5 pushes across main & feat/github-daily-layout; merged PR #46 calibration and PR #47 scaffold guard.',
      },
      {
        repo: 'astral-sh/uv',
        detail: 'Forked repo, starred release, and submitted PR #9821 offline wheel cache docs fix.',
      },
      {
        repo: 'yancongya/bili-cli-fork',
        detail: 'Pushed 2 commits fixing fallback arc.duration parsing for deleted multi-part entries.',
      },
    ],
    noteZh: '仅统计本次取得的公开活动。PushEvent 事件数不等于 Commit 条数；也绝不与年度热力图直接相加。',
    noteEn: '24h public event count never equals raw commit count or adds directly into the 52-week grid.',
  },
  radar: [
    {
      repo: 'Nemo2011/bilibili-api',
      statusZh: '领先上游 3 个提交',
      statusEn: '+3 commits ahead of pinned SHA',
      descZh: '新增 WBI 签名风控退避参数 w_rid 校验，只读历史快照接口无破坏性变更，可保持当前版本。',
      descEn: 'Added w_rid retry backoff on WBI signing; read-only history endpoints stay backwards-compatible.',
      tone: '#abc0e9',
    },
    {
      repo: 'yt-dlp/yt-dlp',
      statusZh: '领先上游 7 个提交',
      statusEn: '+7 commits ahead · VTT fix',
      descZh: '包含 B 站多 P 合集 ai-zh 字幕 VTT 毫秒级时间轴对齐补丁，建议执行 uv tool upgrade yt-dlp。',
      descEn: 'Includes Bilibili multi-part ai-zh VTT millisecond alignment fix; worth running uv tool upgrade yt-dlp.',
      tone: '#9beba6',
    },
  ],
  trending: [
    {
      rankLabel: '01',
      name: 'astral-sh/uv',
      categoryZh: 'Python 包与运行时',
      categoryEn: 'Python Toolchain',
      whatZh: 'Rust 编写的极速 Python 包与虚拟环境管理器，单文件替代 pip / venv / pipx。',
      whatEn: 'Ultra-fast Rust Python package & project manager replacing pip, venv, and pipx.',
      whyZh: '12 秒内锁定 study / report 隔离虚拟环境',
      whyEn: 'Bootstraps isolated Python environments cleanly',
      stars: '48,920',
      forks: '1,420',
      lang: 'Rust',
      pushedAt: '2026-12-13 06:42',
    },
    {
      rankLabel: '02',
      name: 'browser-use/browser-use',
      categoryZh: '浏览器自动化 Agent',
      categoryEn: 'Browser Agent',
      whatZh: '面向 Agent 的结构化 DOM 节点解析与离线 Playwright 动作录制框架。',
      whatEn: 'Structured DOM extraction and deterministic Playwright browser actions for agents.',
      whyZh: '验证只读网页手账交互与桌面端/移动端无溢出',
      whyEn: 'Verifies offline HTML interactions & responsive layouts',
      stars: '54,180',
      forks: '5,840',
      lang: 'Python',
      pushedAt: '2026-12-13 04:18',
    },
    {
      rankLabel: '03',
      name: 'cloudflare/agents',
      categoryZh: '边缘定时运行时',
      categoryEn: 'Scheduled Runtime',
      whatZh: '支持持久化状态机、Cron 定时唤醒与流式 RPC 的轻量 Agent 运行时。',
      whatEn: 'Stateful TypeScript agent SDK with durable SQLite memory and built-in cron alarms.',
      whyZh: '参考 24h Cron 托管调度与防重发状态锁设计',
      whyEn: 'Reference model for cron alarms & receipt dedupe',
      stars: '12,640',
      forks: '890',
      lang: 'TypeScript',
      pushedAt: '2026-12-12 23:10',
    },
    {
      rankLabel: '04',
      name: 'ggerganov/llama.cpp',
      categoryZh: '本地端侧推理',
      categoryEn: 'Local Inference',
      whatZh: '零外部服务依赖的纯 C/C++ 本地量化推理引擎，离线跑通摘要与分类节点。',
      whatEn: 'Dependency-free C/C++ local LLM inference engine running quantized models offline.',
      whyZh: '全离线编辑台在无外网环境下打分与概括标题',
      whyEn: 'Offline editorial summarization without cloud calls',
      stars: '74,310',
      forks: '10,720',
      lang: 'C++',
      pushedAt: '2026-12-12 21:55',
    },
    {
      rankLabel: '05',
      name: 'anomalyco/opencode',
      categoryZh: '终端 Coding Agent',
      categoryEn: 'Terminal Agent CLI',
      whatZh: '开源终端编程 Agent CLI，原生支持多模型路由与只读目录权限边界控制。',
      whatEn: 'Open-source terminal coding agent with multi-provider routing and read-only guardrails.',
      whyZh: '可用于编排 casebook.py 的命令行任务',
      whyEn: 'Can orchestrate casebook.py CLI tasks',
      stars: '21,450',
      forks: '1,630',
      lang: 'Go',
      pushedAt: '2026-12-12 19:30',
    },
  ] as GithubProjectItem[],
  picks: [
    {
      rankLabel: '优先看',
      name: 'Nemo2011/bilibili-api',
      categoryZh: 'B 站只读协议',
      categoryEn: 'Bilibili Read API',
      whatZh: '完整封装 B 站 WBI 鉴权、观看历史、收藏夹与 CC/AI 字幕时间轴拉取接口。',
      whatEn: 'Clean Python wrapper covering WBI signing, watch history, favorites, and AI/CC captions.',
      whyZh: '比对 patches/bili-history-cid.patch 的 cid 缺省字段处理',
      whyEn: 'Compare missing cid fallback against patches/',
      stars: '2,840',
      forks: '394',
      lang: 'Python',
      pushedAt: '2026-12-12 17:40',
    },
    {
      rankLabel: '备选',
      name: 'SYSTRAN/faster-whisper',
      categoryZh: '离线字幕转写',
      categoryEn: 'Local ASR Engine',
      whatZh: '基于 CTranslate2 的 4 倍速本地音频转写，无字幕 B 站长视频自动兜底。',
      whatEn: '4x faster Whisper reimplementation via CTranslate2 for captionless study videos.',
      whyZh: '视频研读预设 01「抓片取证」的核心离线转写后端',
      whyEn: 'Core offline ASR fallback in Video Study pipeline',
      stars: '14,910',
      forks: '1,180',
      lang: 'Python',
      pushedAt: '2026-12-11 15:20',
    },
    {
      rankLabel: '备选',
      name: 'typst/typst',
      categoryZh: '排版长图渲染',
      categoryEn: 'Fast Typesetting',
      whatZh: '毫秒级增量编译的现代排版引擎，适合直接渲染高 DPI 纸面手账与 PDF 讲义。',
      whatEn: 'Fast programmable typesetting engine ideal for dense editorial tickets & study sheets.',
      whyZh: '对比 Pillow 绘制，大幅减少长图文本换行边界开销',
      whyEn: 'Benchmark against Pillow study_longimage layout',
      stars: '39,860',
      forks: '1,090',
      lang: 'Rust',
      pushedAt: '2026-12-11 11:05',
    },
    {
      rankLabel: '备选',
      name: 'cli/cli',
      categoryZh: 'GitHub 官方命令行',
      categoryEn: 'Official GitHub CLI',
      whatZh: '一条 gh api / gh search prs 只读查询个人通知、待办评审与 52 周贡献日历。',
      whatEn: 'Official gh CLI for zero-browser read-only querying of PRs, reviews & heatmaps.',
      whyZh: 'GitHub 日报插件唯一上游采集通道，原生继承本地权限',
      whyEn: 'Sole read-only collection channel for github-daily',
      stars: '38,490',
      forks: '6,120',
      lang: 'Go',
      pushedAt: '2026-12-10 22:12',
    },
    {
      rankLabel: '备选',
      name: 'charmbracelet/gum',
      categoryZh: '终端交互组件',
      categoryEn: 'Shell UI Kit',
      whatZh: '把筛选表格、确认流与分段日志挂进任意 Python / Shell CLI 脚手架。',
      whatEn: 'Glamorous shell primitives for interactive CLI prompts, pickers & spinners.',
      whyZh: '快速优化 casebook.py 交互式初始化与 cron 安装确认',
      whyEn: 'Polishes interactive casebook.py setup & cron flows',
      stars: '19,320',
      forks: '430',
      lang: 'Go',
      pushedAt: '2026-12-09 18:45',
    },
  ] as GithubProjectItem[],
  heatmapLevels: (() => {
    // 52 cols x 7 rows (364 cells, first 2 empty for Thursday alignment, last is focus day Dec 13 = 11 acts)
    const cells: (0 | 1 | 2 | 3 | 4 | -1)[] = [];
    for (let i = 0; i < 364; i++) {
      if (i < 2) {
        cells.push(-1);
      } else if (i === 363) {
        cells.push(4);
      } else {
        const mod = (i * 11 + (i % 7) * 5) % 17;
        cells.push(mod === 0 || mod === 6 ? 4 : mod === 2 || mod === 11 ? 3 : mod === 4 || mod === 14 ? 2 : mod === 8 ? 1 : 0);
      }
    }
    return cells;
  })(),
};


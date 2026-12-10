export type Lang = 'zh' | 'en';
export type PluginId = 'casebook' | 'video-digest';
export type ScaffoldModuleId =
  | 'bili-cli'
  | 'asr'
  | 'media-tools'
  | 'cron-daemon'
  | 'stats-core'
  | 'render-bundle';
export type PeriodPreset = '日' | '周' | '月' | '季' | '年';
export type VideoPreset = 'timeline' | 'deep-read' | 'mindmap' | 'blender';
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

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
  autoRuleZh: string;
  autoRuleEn: string;
  promptTemplateZh: string;
  promptTemplateEn: string;
  outputsZh: string[];
  outputsEn: string[];
  cliExample: string;
  hasGoalLoop?: boolean;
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
    flag: '--preset timeline',
    nameZh: '时间轴速览',
    nameEn: 'Timeline Preset',
    taglineZh: '按话题切换自动切分时间码节点，快速定位关键章节。',
    taglineEn: 'Slices long videos along semantic topic shifts into jumpable timestamps.',
    autoRuleZh: 'Agent 检测到「速览 / 时间轴 / 跳转重点 / 公开课目录」意图时自动命中。',
    autoRuleEn: 'Auto-picked when prompt asks for timestamps, chapter index, or quick skim.',
    promptTemplateZh:
      '基于字幕/ASR 时间戳与关键帧变化，按话题切换切分时间节点，仅引用视频中出现过的术语与事实。',
    promptTemplateEn:
      'Segment transcript and keyframe transitions into timestamped chapters grounded strictly in video evidence.',
    outputsZh: ['timeline.md', 'study.html (时间码联动)', 'chapters.json'],
    outputsEn: ['timeline.md', 'study.html (timestamp-linked)', 'chapters.json'],
    cliExample: 'python3 casebook.py study pipeline --preset timeline --out "$STUDY/course"',
  },
  {
    id: 'deep-read',
    flag: '--preset deep-read',
    nameZh: '逐段精读',
    nameEn: 'Deep-Read Preset',
    taglineZh: '交叉比对 ASR 文本与关键帧 OCR 板书，还原推导细节与参数。',
    taglineEn: 'Cross-aligns ASR speech with slide OCR to extract derivations and exact caveats.',
    autoRuleZh: 'Agent 检测到「精读 / 拆解原理 / 代码公式 / 细节」意图时自动命中，或在此之上补充定制提示词。',
    autoRuleEn: 'Auto-picked for deep technical analysis, derivations, or code-walkthrough prompts.',
    promptTemplateZh:
      '逐段提取核心论点、前提假设与参数设置；关键帧包含屏幕代码或公式时，结合 OCR 证据核验后写入正文。',
    promptTemplateEn:
      'Extract section claims, assumptions, and parameters; verify on-screen code/slides via OCR before citing.',
    outputsZh: ['deep_read.md', 'ocr_evidence.json', 'study.html'],
    outputsEn: ['deep_read.md', 'ocr_evidence.json', 'study.html'],
    cliExample: 'python3 casebook.py study pipeline --preset deep-read --ocr --out "$STUDY/course"',
  },
  {
    id: 'mindmap',
    flag: '--preset mindmap',
    nameZh: '思维导图',
    nameEn: 'Mindmap Preset',
    taglineZh: '将散落讲解重排为概念树与依赖脉络，适合复习与跨视频归档。',
    taglineEn: 'Reorganizes linear narration into a concept hierarchy for long-term archive.',
    autoRuleZh: 'Agent 检测到「导图 / 知识树 / 概念结构 / 体系梳理」意图时自动命中。',
    autoRuleEn: 'Auto-picked for knowledge trees, taxonomy structuring, or concept maps.',
    promptTemplateZh:
      '识别核心概念及其上下位关系，梳理为 3 层以上结构化树状节点，并为末梢节点附带原始时间码索引。',
    promptTemplateEn:
      'Structure concepts into a multi-level hierarchy while tagging leaf nodes with source timestamps.',
    outputsZh: ['mindmap.md', 'mindmap_tree.json', 'study_chart.png'],
    outputsEn: ['mindmap.md', 'mindmap_tree.json', 'study_chart.png'],
    cliExample: 'python3 casebook.py study pipeline --preset mindmap --out "$STUDY/course"',
  },
  {
    id: 'blender',
    flag: '--preset blender',
    nameZh: 'Blender 复刻 (Goal)',
    nameEn: 'Blender Replicate (Goal)',
    taglineZh: '设定复刻 Goal 后本地检测并安装调用 Blender，按渲染结果多轮评判推进。',
    taglineEn: 'Sets a replication Goal, installs/invokes local Blender headless, and iterates via Goal scoring.',
    autoRuleZh: 'Agent 检测到「Blender / 3D / 建模 / 材质节点 / 场景复刻 / Goal」意图时自动命中，并生成场景构建提示词。',
    autoRuleEn: 'Auto-picked for Blender / 3D scene / shader replication prompts with automated Goal synthesis.',
    promptTemplateZh:
      '提取关键帧中的构图、比例、几何结构、着色器参数与布光方向，转为可设定 Goal 阈值的 bpy 复刻脚本与验收清单。',
    promptTemplateEn:
      'Extract silhouette, proportions, geometry ops, shader nodes, and lighting from keyframes into a Goal-scored bpy script.',
    outputsZh: ['scene_build.py (bpy)', 'goal_eval.json', 'render_iter_*.png', 'blender_study.md'],
    outputsEn: ['scene_build.py (bpy)', 'goal_eval.json', 'render_iter_*.png', 'blender_study.md'],
    cliExample:
      'python3 casebook.py study pipeline --preset blender --ensure-tool blender --goal "构图+材质>=88分"',
    hasGoalLoop: true,
  },
];

export const BLENDER_GOAL_STEPS: BlenderGoalStep[] = [
  {
    iter: 1,
    phaseZh: 'Iter 01 · 靶标对齐与底座建模',
    phaseEn: 'Iter 01 · Base Mesh & Framing',
    score: 52,
    passed: false,
    checkZh: '调用本地 blender -b -P scene_build.py 输出白模，Goal 裁判对比参考关键帧：主轮廓与机位偏差较大。',
    checkEn: 'Local headless Blender renders blockout; Goal judge flags silhouette & camera FOV drift.',
    nextActionZh: 'Goal 未达标 (52/88) → 推进下一轮：修正镜头焦距、补齐倒角与比例约束。',
    nextActionEn: 'Below threshold (52/88) → Advance: lock focal length & add bevel proportions.',
    scriptFocus: 'bpy.ops.mesh + camera FOV calibration',
  },
  {
    iter: 2,
    phaseZh: 'Iter 02 · 着色器与三点布光迭代',
    phaseEn: 'Iter 02 · Shaders & Three-Point Light',
    score: 79,
    passed: false,
    checkZh: '重跑 bpy 节点树并出图：几何比例吻合，但金属粗糙度与轮廓光溢色偏弱。',
    checkEn: 'Re-rendered via bpy shader tree: geometry aligned, rim highlight & roughness still soft.',
    nextActionZh: 'Goal 接近阈值 (79/88) → 推进终轮：调优 Principled BSDF 与主辅光比。',
    nextActionEn: 'Near threshold (79/88) → Advance: tune Principled BSDF & key/rim light ratio.',
    scriptFocus: 'ShaderNodeBsdfPrincipled + AreaLight',
  },
  {
    iter: 3,
    phaseZh: 'Iter 03 · Goal 裁判验收达标',
    phaseEn: 'Iter 03 · Goal Threshold Passed',
    score: 93,
    passed: true,
    checkZh: '结构相似度、材质反射与画面构图全部跨过 Goal 88 分线，自动封存 .blend 与复盘笔记。',
    checkEn: 'Structure, material response, and framing clear the 88pt Goal gate; .blend & notes archived.',
    nextActionZh: 'Goal 达成 (93/88) → 终止迭代，交付 scene_build.py、成品渲染图与复刻手账。',
    nextActionEn: 'Goal passed (93/88) → Stop loop and emit scene_build.py + final render.',
    scriptFocus: 'cycles.samples=128 · goal_passed=true',
  },
];


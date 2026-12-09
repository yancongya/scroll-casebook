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
export type VideoPreset = 'timeline' | 'deep-read' | 'mindmap';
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

export interface VideoSample {
  bvid: string;
  titleZh: string;
  titleEn: string;
  author: string;
  duration: string;
  partitionZh: string;
  partitionEn: string;
  timeline: { time: string; labelZh: string; labelEn: string; summaryZh: string; summaryEn: string }[];
  deepReadZh: { heading: string; points: string[] }[];
  deepReadEn: { heading: string; points: string[] }[];
  mindmapBranches: { nodeZh: string; nodeEn: string; leavesZh: string[]; leavesEn: string[] }[];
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
    // Deterministic pseudo-random pattern with some unknown (uncovered) days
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

export const VIDEO_SAMPLES: VideoSample[] = [
  {
    bvid: 'BV1xK4y1Z7qA',
    titleZh: '大模型长视频结构化解析：一键提取 BV 视频时间轴、核心论点与思维导图',
    titleEn: 'Long-Video Structured Parsing: Extracting Timestamps, Key Arguments & Mindmaps',
    author: 'yancongya · 视频摘要引擎',
    duration: '14:28',
    partitionZh: '知识 · 人工智能',
    partitionEn: 'Knowledge · AI & Agents',
    timeline: [
      {
        time: '00:00',
        labelZh: '视频导入与元数据读取',
        labelEn: 'Video Import & Metadata',
        summaryZh: '自动通过 bili-cli 获取公开 BV 视频标题、UP 主、时长与双语字幕轨。',
        summaryEn: 'Automatically fetches public BV title, author, duration, and captions via bili-cli.',
      },
      {
        time: '03:45',
        labelZh: '章节切片与时间轴标记',
        labelEn: 'Chapter Slicing & Timestamps',
        summaryZh: '基于语义密度与话题切换自动划分关键时间戳，生成带摘要的速览卡片。',
        summaryEn: 'Automatically slices chapters by semantic density and highlights key timestamps.',
      },
      {
        time: '08:12',
        labelZh: '逐段精读与关键论点提炼',
        labelEn: 'Deep-Read & Argument Extraction',
        summaryZh: '深度梳理各章节的核心结论、避坑指南与工程落地要点，拒绝水字数。',
        summaryEn: 'Extracts core conclusions, pitfalls, and takeaways from each section cleanly.',
      },
      {
        time: '11:50',
        labelZh: '思维导图与多格式导出',
        labelEn: 'Mindmap & Multi-Format Export',
        summaryZh: '一键转换为树状思维导图分枝，并支持一键导出 Markdown / HTML 笔记库。',
        summaryEn: 'Converts notes into tree mindmap branches and exports Markdown/HTML instantly.',
      },
    ],
    deepReadZh: [
      {
        heading: '视频核心议题与结论',
        points: [
          '长视频摘要的痛点：传统 AI 摘要常常漏掉技术细节；本插件通过时间轴分段保证高精度还原。',
          '多模态降级机制：无字幕时自动调用 ffmpeg 抽帧 + tesseract OCR / ASR 提取画面与语音证据。',
        ],
      },
      {
        heading: 'Agent 预设与调动模式',
        points: [
          '支持时间轴速览、逐段精读、思维导图 3 种预设模式，可由任意 Agent 自由切换。',
          '提取结果可直接通过 24h Cron 投递到 Telegram/微信私聊或本地 Markdown 仓库。',
        ],
      },
    ],
    deepReadEn: [
      {
        heading: 'Core Video Takeaways',
        points: [
          'Traditional AI summaries miss technical specifics; segmented timestamps ensure high-fidelity recall.',
          'Multimodal fallback: when captions are missing, ffmpeg keyframes + OCR/ASR extract evidence.',
        ],
      },
      {
        heading: 'Agent Preset & Dispatch Modes',
        points: [
          'Supports Timeline, Deep-Read, and Mindmap presets, switchable by any AI agent dynamically.',
          'Extracted notes can be dispatched via 24h Cron to Telegram/WeChat DM or local Markdown repos.',
        ],
      },
    ],
    mindmapBranches: [
      {
        nodeZh: '输入与解析',
        nodeEn: 'Input & Parsing',
        leavesZh: ['BV 链接自动解析', 'bili-cli 字幕拉取', '本地 ASR/OCR 降级'],
        leavesEn: ['BV link resolution', 'bili-cli caption fetch', 'Local ASR/OCR fallback'],
      },
      {
        nodeZh: '结构化切片',
        nodeEn: 'Structured Slicing',
        leavesZh: ['时间轴速览卡片', '逐段精读要点', '思维导图树状展开'],
        leavesEn: ['Timeline quick cards', 'Deep-read key points', 'Mindmap tree nodes'],
      },
      {
        nodeZh: '交付与归档',
        nodeEn: 'Delivery & Archival',
        leavesZh: ['Markdown 笔记库', '24h Cron 自动投递', '离线 HTML 报告'],
        leavesEn: ['Markdown vault', '24h Cron auto-dispatch', 'Offline HTML report'],
      },
    ],
  },
  {
    bvid: 'BV1mN4y197pQ',
    titleZh: '如何用程序化手绘线条与骨骼火柴人让工程文档“活”起来',
    titleEn: 'Bringing Engineering Docs Alive with Procedural Ink Lines & Stick Figures',
    author: 'iSparta-next · 设计手记',
    duration: '09:52',
    partitionZh: '动画 · 前端交互',
    partitionEn: 'Motion · Frontend',
    timeline: [
      {
        time: '00:00',
        labelZh: '告别千篇一律的赛博暗黑',
        labelEn: 'Beyond Generic Dark Cyber UI',
        summaryZh: '工程工具不一定非要黑底发光，暖纸墨水与手绘批注反而更耐看、有记忆点。',
        summaryEn: 'Developer tools shine on warm drafting paper with ink sketches and annotations.',
      },
      {
        time: '02:30',
        labelZh: 'Boiling Line 抽帧算法',
        labelEn: 'Boiling Line Algorithm',
        summaryZh: '用量化时间步长 + Perlin Noise 轻微扰动贝塞尔控制点，还原 12fps 手绘呼吸感。',
        summaryEn: 'Quantized time steps + Perlin noise perturb curves at 12fps for organic motion.',
      },
      {
        time: '06:15',
        labelZh: 'DOM 与 Canvas 坐标耦合',
        labelEn: 'DOM × Canvas Coupling',
        summaryZh: '文字与按钮留在清晰 DOM 保证可复制，p5.js 在底层实时追踪元素边界画导线。',
        summaryEn: 'Crisp DOM keeps copyable commands; p5.js draws live cables between card rects.',
      },
    ],
    deepReadZh: [
      {
        heading: '手绘终端的关键细节',
        points: [
          '不规则双线边框 + 硬偏移墨水阴影，光标化为跳动的钢笔尖。',
          '用户点击插件插槽时，小黑人探员通过反向动力学走过去拉动杠杆，给予即时物理反馈。',
        ],
      },
    ],
    deepReadEn: [
      {
        heading: 'Hand-Drawn Terminal Craft',
        points: [
          'Offset double-ink borders and a nib cursor replace generic neon terminal chrome.',
          'Stick-figure agents react procedurally whenever skills plug into scaffolding sockets.',
        ],
      },
    ],
    mindmapBranches: [
      {
        nodeZh: '视觉语法',
        nodeEn: 'Visual Grammar',
        leavesZh: ['暖米宣纸 #FAF6EE', '碳黑墨线 #1C1B18', '朱砂红批注 #D94322'],
        leavesEn: ['Warm Paper #FAF6EE', 'Charcoal Ink #1C1B18', 'Vermilion #D94322'],
      },
      {
        nodeZh: '程序化动画',
        nodeEn: 'Procedural Motion',
        leavesZh: ['12fps 抽帧抖动', '火柴人关节骨骼', '管线墨水脉冲流'],
        leavesEn: ['12fps boiling lines', 'Stick-figure joints', 'Ink packet pulses'],
      },
    ],
  },
];

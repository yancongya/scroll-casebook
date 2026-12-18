import {
  GithubFocusPreset,
  Lang,
  PeriodPreset,
  PluginId,
  WORKBENCH_PLUGINS,
  ScaffoldModuleId,
  VideoPreset,
} from '../data/casebookData';

export type AgentId = 'dot' | 'codex' | 'grokbot' | 'qoderbot' | 'custom';

export type AgentTaskPhase =
  | 'idle'
  | 'preparing'
  | 'installing'
  | 'scaffolds-ready'
  | 'dispatching'
  | 'running'
  | 'done';

export interface AgentAdapterSpec {
  id: AgentId;
  labelZh: string;
  labelEn: string;
  roleTagZh: string;
  roleTagEn: string;
  color: string;
  cronCapable: boolean;
  commandPrefix: string;
  installWrapper: string;
}

export const AGENT_ADAPTERS: AgentAdapterSpec[] = [
  {
    id: 'dot',
    labelZh: 'Dot (24h)',
    labelEn: 'Dot (24h)',
    roleTagZh: '云端 24h 离机托管',
    roleTagEn: '24/7 Cloud Host',
    color: '#D94322',
    cronCapable: true,
    commandPrefix: 'dot schedule --tz Asia/Shanghai --',
    installWrapper: 'dot skill install https://github.com/yancongya/scroll-casebook',
  },
  {
    id: 'codex',
    labelZh: 'Codex CLI',
    labelEn: 'Codex CLI',
    roleTagZh: '纯终端自主开发探员',
    roleTagEn: 'CLI Coding Agent',
    color: '#1C1B18',
    cronCapable: false,
    commandPrefix: 'codex exec --full-auto "',
    installWrapper: 'codex exec "clone scroll-casebook && python3 casebook.py setup"',
  },
  {
    id: 'grokbot',
    labelZh: 'Grokbot',
    labelEn: 'Grokbot',
    roleTagZh: '群聊 @ 实时响应 Bot',
    roleTagEn: 'Chat Ops Bot',
    color: '#235789',
    cronCapable: true,
    commandPrefix: 'grokbot dispatch --reply-dm --',
    installWrapper: '@grokbot /install scroll-casebook --verify-doctor',
  },
  {
    id: 'qoderbot',
    labelZh: 'Qoderbot',
    labelEn: 'Qoderbot',
    roleTagZh: 'Webhook / Cron 调度器',
    roleTagEn: 'Webhook Runner',
    color: '#1D6F42',
    cronCapable: true,
    commandPrefix: 'qoderbot run --state-isolated --',
    installWrapper: 'qoderbot register scroll-casebook && qoderbot doctor',
  },
  {
    id: 'custom',
    labelZh: '任意 Agent',
    labelEn: 'Any Agent',
    roleTagZh: '零锁定通用 CLI 适配',
    roleTagEn: 'Agnostic CLI Hook',
    color: '#B45309',
    cronCapable: true,
    commandPrefix: 'agent-runner exec --',
    installWrapper: 'pipx/uv install scroll-casebook && python3 casebook.py doctor',
  },
];

export interface AgentPromptCompileResult {
  intent: 'install' | 'task';
  targetPlugins: PluginId[];
  detectedPeriod: PeriodPreset | null;
  detectedVideoPreset: VideoPreset | null;
  detectedGithubFocus: GithubFocusPreset | null;
  enableCron: boolean;
  wrappedCli: string;
  summaryZh: string;
  summaryEn: string;
  installSteps: { moduleId: ScaffoldModuleId; labelZh: string; labelEn: string }[];
}

export interface AgentScenarioPreset {
  id: string;
  intent: 'install' | 'task';
  labelZh: string;
  labelEn: string;
  promptZh: string;
  promptEn: string;
}

export const AGENT_SCENARIO_PRESETS: AgentScenarioPreset[] = [
  {
    id: 'install-doctor',
    intent: 'install',
    labelZh: '① 模拟安装体检',
    labelEn: '1. Simulate Install',
    promptZh: '安装 scroll-casebook 并用合成数据体检 6 大共有脚手架',
    promptEn: 'Install scroll-casebook and run doctor across all 6 scaffolds',
  },
  {
    id: 'casebook-cron',
    intent: 'task',
    labelZh: '② 提需求：每日 B 站季报',
    labelEn: '2. Prompt: Quarterly Report',
    promptZh: '每天 08:30 帮我出 B 站季报 PNG，并交给 24h Cron 离机托管',
    promptEn: 'Generate quarterly Bilibili journal PNG daily at 08:30 via 24h Cron',
  },
  {
    id: 'video-mindmap',
    intent: 'task',
    labelZh: '③ 提需求：BV 视频思维导图',
    labelEn: '3. Prompt: Video Mindmap',
    promptZh: '用 ASR 提取公开 BV 视频字幕并拆解成思维导图课件',
    promptEn: 'Extract BV video captions with ASR and build a mindmap study digest',
  },
  {
    id: 'github-morning',
    intent: 'task',
    labelZh: '④ 提需求：GitHub 晨读与 PR',
    labelEn: '4. Prompt: GitHub Brief',
    promptZh: '早上 08:30 整理 GitHub PR 收件箱、贡献热力图、Feed 关注动态与热榜推荐',
    promptEn: 'Compile my GitHub PR inbox, heatmap, repository feed, and picks at 08:30',
  },
];

const INSTALL_SEQUENCE: { moduleId: ScaffoldModuleId; labelZh: string; labelEn: string }[] = [
  { moduleId: 'bili-cli', labelZh: '校验 --auth-home / --state 隔离目录', labelEn: 'Verify --state isolation' },
  { moduleId: 'asr', labelZh: '探针就绪: faster-whisper 语音引擎', labelEn: 'Probe faster-whisper ASR' },
  { moduleId: 'media-tools', labelZh: '探针就绪: ffmpeg · tesseract · blender', labelEn: 'Probe ffmpeg & tesseract' },
  { moduleId: 'cron-daemon', labelZh: '注册 report_cron.py 错峰锁', labelEn: 'Register 24h Cron lock' },
  { moduleId: 'stats-core', labelZh: '校验 snapshot-v1 只读口径合同', labelEn: 'Check snapshot-v1 contract' },
  { moduleId: 'render-bundle', labelZh: '合成样例出图测试 PNG/HTML/MD/JSON', labelEn: 'Test 4-format bundle render' },
];

export function getAgentAdapter(id: AgentId): AgentAdapterSpec {
  return AGENT_ADAPTERS.find((a) => a.id === id) ?? AGENT_ADAPTERS[0];
}

export function compileAgentPrompt(params: {
  agentId: AgentId;
  customAgentName: string;
  promptText: string;
  currentPlugins: PluginId[];
  currentPeriod: PeriodPreset;
  currentVideoPreset: VideoPreset;
  currentGithubFocus?: GithubFocusPreset;
  forceInstall?: boolean;
  lang: Lang;
}): AgentPromptCompileResult {
  const adapter = getAgentAdapter(params.agentId);
  const trimmed = params.promptText.trim();
  const lower = trimmed.toLowerCase();

  const isInstall =
    Boolean(params.forceInstall) ||
    /(安装|部署|体检|初始化|克隆|install|setup|doctor|clone|init|github\.com)/.test(lower);

  const wantsWechat = /(微信|群聊|wechat|wechat-summary)/.test(lower);
  const wantsGithub =
    /(github|pr|star|热榜|开源|上游|feed|关注动态|贡献|收件箱|雷达|commit|repo|trending|radar|inbox|activity|晨读)/.test(
      lower
    );
  const wantsCasebook = !wantsWechat && (
    /(周报|月报|季报|年报|刷案簿|b站|历史|观看|手账|casebook|report|journal|quarterly)/.test(
      lower
    ) ||
    (!wantsGithub && /(日报|cron|托管|daily)/.test(lower)));
  const wantsVideo =
    /(视频|bv|字幕|语音|asr|whisper|思维导图|精读|时间轴|切片|blender|3d|复刻|建模|材质|goal|video|study|mindmap|timeline|digest)/.test(
      lower
    );

  let targetPlugins: PluginId[] = [...params.currentPlugins];
  if (isInstall) {
    targetPlugins = [...WORKBENCH_PLUGINS];
  } else if (wantsWechat && !wantsGithub && !wantsVideo) {
    targetPlugins = ['wechat-summary'];
  } else if (wantsCasebook || wantsVideo || wantsGithub || wantsWechat) {
    const picked = new Set<PluginId>(params.currentPlugins);
    if (wantsCasebook) picked.add('casebook');
    if (wantsVideo) picked.add('video-digest');
    if (wantsGithub) picked.add('github-daily');
    if (wantsWechat) picked.add('wechat-summary');
    targetPlugins = Array.from(picked);
  } else if (targetPlugins.length === 0) {
    targetPlugins = ['casebook', 'video-digest', 'github-daily'];
  }

  let detectedPeriod: PeriodPreset | null = null;
  if (/(年报|年度|annual|yearly)/.test(lower)) detectedPeriod = '年';
  else if (/(季报|季度|quarter)/.test(lower)) detectedPeriod = '季';
  else if (/(月报|每月|month)/.test(lower)) detectedPeriod = '月';
  else if (/(周报|每周|weekly)/.test(lower)) detectedPeriod = '周';
  else if (!wantsGithub && /(日报|每日|daily|昨天)/.test(lower)) detectedPeriod = '日';

  let detectedVideoPreset: VideoPreset | null = null;
  if (/(blender|3d|复刻|建模|材质|goal)/.test(lower)) detectedVideoPreset = 'blender';
  else if (/(思维导图|脑图|mindmap)/.test(lower)) detectedVideoPreset = 'mindmap';
  else if (/(精读|逐段|deep)/.test(lower)) detectedVideoPreset = 'deep-read';
  else if (/(时间轴|速览|timeline)/.test(lower)) detectedVideoPreset = 'timeline';
  else if (!wantsGithub && /(自主|自判|自动选|auto)/.test(lower)) detectedVideoPreset = 'auto';

  let detectedGithubFocus: GithubFocusPreset | null = null;
  if (wantsGithub) {
    if (/(收件箱|pr|待办|评审|inbox|triage)/.test(lower)) detectedGithubFocus = 'inbox';
    else if (/(feed|关注动态|雷达|上游|基线|radar|upstream)/.test(lower)) detectedGithubFocus = 'radar';
    else if (/(热榜|推荐|为你挑|trending|pick)/.test(lower)) detectedGithubFocus = 'trending';
    else if (/(活动|贡献|热力|commit|activity|heatmap)/.test(lower)) detectedGithubFocus = 'activity';
    else if (/(自主|自判|auto)/.test(lower)) detectedGithubFocus = 'auto';
  }

  const enableCron =
    adapter.cronCapable &&
    /(cron|24h|托管|离机|定时|每天|每|08:30|daily|schedule)/.test(lower);

  const effectivePeriod = detectedPeriod ?? params.currentPeriod;
  const effectiveVideo = detectedVideoPreset ?? params.currentVideoPreset;
  const effectiveGithub = detectedGithubFocus ?? params.currentGithubFocus ?? 'inbox';

  const runnerName =
    params.agentId === 'custom' && params.customAgentName.trim()
      ? params.customAgentName.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-')
      : adapter.id;

  const studyExtraFlags =
    effectiveVideo === 'blender' ? ' --ensure-tool blender --goal-threshold 88' : '';

  const baseCliParts: string[] = [];
  if (isInstall) {
    baseCliParts.push('python3 casebook.py setup && python3 casebook.py doctor');
  } else {
    if (targetPlugins.includes('casebook')) {
      baseCliParts.push(`python3 scripts/steward.py --state "$STATE" bundle --period ${effectivePeriod}`);
    }
    if (targetPlugins.includes('video-digest')) {
      baseCliParts.push(`python3 casebook.py --profile "$PROFILE" study pipeline --preset ${effectiveVideo}${studyExtraFlags}`);
    }
    if (targetPlugins.includes('wechat-summary')) {
      baseCliParts.push('python3 casebook.py local-pipeline environment plan --target mac');
    }
    if (targetPlugins.includes('github-daily')) {
      baseCliParts.push(`python3 casebook.py github snapshot --out "$GH/github-snapshot.json"`);
      baseCliParts.push(`python3 casebook.py github daily --focus ${effectiveGithub} --snapshot "$GH/github-snapshot.json" --editorial "$GH/editorial.json" --require-editorial --out "$GH/daily"`);
    }
  }
  const baseCli = baseCliParts.join(' && ');
  const githubEditorialNote = !isInstall && targetPlugins.includes('github-daily')
    ? '（GitHub 日报需在采集和渲染之间先按同版证据写入 editorial.json；非连续 shell 自动执行）' : '';

  const wrappedCli =
    params.agentId === 'codex'
      ? `codex exec --full-auto "${baseCli}"`
      : params.agentId === 'custom'
        ? `${runnerName} run -- "${baseCli}"`
        : `${adapter.commandPrefix} ${baseCli}${enableCron && targetPlugins.includes('casebook') ? ' && report_cron.py set' : ''}`;

  const agentDisplay =
    params.agentId === 'custom' && params.customAgentName.trim()
      ? params.customAgentName.trim()
      : params.lang === 'zh'
        ? adapter.labelZh
        : adapter.labelEn;

  const summaryZh = isInstall
    ? `${agentDisplay} 正在校验 6 大共有脚手架与只读隔离目录`
    : `${agentDisplay} 已编排为纯 CLI 指令${enableCron ? '（含 24h Cron 离机接班）' : ''}${githubEditorialNote}`;
  const summaryEn = isInstall
    ? `${agentDisplay} verifying all 6 shared scaffolds & isolated state`
    : `${agentDisplay} compiled prompt into pure CLI${enableCron ? ' + 24h Cron' : ''}`;

  return {
    intent: isInstall ? 'install' : 'task',
    targetPlugins,
    detectedPeriod,
    detectedVideoPreset,
    detectedGithubFocus,
    enableCron,
    wrappedCli,
    summaryZh,
    summaryEn,
    installSteps: INSTALL_SEQUENCE,
  };
}

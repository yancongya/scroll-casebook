import {
  CustomSkillConfig,
  GithubFocusPreset,
  Lang,
  PERIOD_CRON_MAP,
  PeriodPreset,
  PluginId,
  ScaffoldOptions,
  VideoPreset,
} from '../data/casebookData';

export interface PipelineStateInput {
  activePlugins: PluginId[];
  casebookPeriod: PeriodPreset;
  videoPreset: VideoPreset;
  githubFocus?: GithubFocusPreset;
  scaffold: ScaffoldOptions;
  customSkill: CustomSkillConfig;
  lang: Lang;
}

export interface PipelineBuildResult {
  cliCommand: string;
  cronCommand: string;
  profileJson: string;
  executionLog: string[];
  activeSocketCount: number;
  isValidCustomSkill: boolean;
  validationHint: string | null;
}

const CRON_FIELD_REGEX = /^\s*([^\s]+\s+){4}[^\s]+\s*$/;
const SKILL_NAME_REGEX = /^[a-z0-9][a-z0-9-]{1,31}$/;

export function validateCustomSkill(config: CustomSkillConfig, lang: Lang): { valid: boolean; hint: string | null } {
  if (!SKILL_NAME_REGEX.test(config.skillName.trim())) {
    return {
      valid: false,
      hint:
        lang === 'zh'
          ? '插件 ID 需为 2–32 位小写字母、数字或短横线（例如 rss-digest）'
          : 'Skill ID must be 2–32 lowercase chars, digits, or hyphens (e.g. rss-digest)',
    };
  }
  if (!CRON_FIELD_REGEX.test(config.cronExpr)) {
    return {
      valid: false,
      hint:
        lang === 'zh'
          ? 'Cron 表达式须包含 5 段（分 时 日 月 周），例如 15 9 * * *'
          : 'Cron expression must have 5 fields (min hour dom mon dow), e.g. 15 9 * * *',
    };
  }
  return { valid: true, hint: null };
}

export function buildPipelineOutput(input: PipelineStateInput): PipelineBuildResult {
  const { activePlugins, casebookPeriod, videoPreset, githubFocus = 'inbox', scaffold, lang } = input;
  const statePrefix = scaffold.stateIsolation ? '--state "$HOME/.local/state/scroll-casebook" ' : '';
  const commands: string[] = [];

  if (activePlugins.length === 0) {
    commands.push(
      `python3 casebook.py --profile "$PROFILE" doctor`,
      lang === 'zh'
        ? '# 请在左侧、右侧或底部插入至少一个 Skill 插件以组装流水线'
        : '# Plug at least one Skill on any core socket to assemble your pipeline'
    );
  } else {
    commands.push(`python3 casebook.py --profile "$PROFILE" doctor`);

    if (activePlugins.includes('casebook')) {
      const editorialFlag = scaffold.agentEditorial ? ' --editorial ./editorial.json' : '';
      commands.push(
        `python3 scripts/steward.py ${statePrefix}snapshot --out "$OUT/snapshot.json"`,
        `python3 scripts/steward.py bundle "$OUT/snapshot.json" --period ${casebookPeriod}${editorialFlag} --out-dir "$OUT/${casebookPeriod}"`
      );
    }

    if (activePlugins.includes('video-digest')) {
      const blenderFlags =
        videoPreset === 'blender' ? ' --ensure-tool blender --goal-threshold 88' : '';
      commands.push(
        `python3 casebook.py --profile "$PROFILE" study source --bundle "$STUDY/evidence" --out "$STUDY/sources"`,
        `python3 casebook.py --profile "$PROFILE" study pipeline --bundle "$STUDY/evidence" --sources "$STUDY/sources" --preset ${videoPreset}${blenderFlags} --out "$STUDY/course"`
      );
    }

    if (activePlugins.includes('wechat-summary')) {
      commands.push('python3 casebook.py local-pipeline environment plan --target mac');
    }

    if (activePlugins.includes('github-daily')) {
      commands.push(
        `python3 casebook.py github snapshot --out "$GH/github-snapshot.json"`,
        lang === 'zh' ? '# 宿主 Agent 按同版证据生成 $GH/editorial.json（必须先完成解读）' : '# Host agent writes $GH/editorial.json from this snapshot before rendering',
        `python3 casebook.py github daily --snapshot "$GH/github-snapshot.json" --focus ${githubFocus} --editorial "$GH/editorial.json" --require-editorial --out "$GH/daily"`
      );
    }
  }

  const cronLines: string[] = [];
  if (scaffold.cronHosted && activePlugins.length > 0) {
    if (activePlugins.includes('casebook')) {
      cronLines.push(
        `python3 scripts/report_cron.py --state "$CRON_STATE" set --periods ${casebookPeriod} 周 月 季 年 --deliver ${scaffold.deliveryFormat}`,
        `python3 scripts/report_cron.py --state "$CRON_STATE" plan`,
        `python3 scripts/report_cron.py --state "$CRON_STATE" run --only ${casebookPeriod}`
      );
    }
    if (activePlugins.includes('video-digest')) {
      cronLines.push(`# study host schedule: preset=${videoPreset} (reuses bili-cli + whisper ASR + ffmpeg)`);
    }
    if (activePlugins.includes('github-daily')) {
      cronLines.push(lang === 'zh'
        ? '# GitHub 日报不使用 B 站 Cron；宿主须单独配置授权环境及私聊投递'
        : '# GitHub Daily needs host scheduling and private delivery separate from Bilibili Cron');
    }
  }

  const profileObj = {
    schema: 'casebook-runtime/v1',
    tools: {
      bili: '/abs/tools/bili',
      'bili-report': '/abs/tools/bili-periods',
      'bili-activity': '/abs/tools/bili-actions-read',
      gh: '/abs/tools/gh',
      ffmpeg: '/abs/tools/ffmpeg',
      ffprobe: '/abs/tools/ffprobe',
      whisper: '/abs/tools/whisper',
      tesseract: '/abs/tools/tesseract',
      blender: '/abs/tools/blender',
    },
    scaffolding: {
      stateIsolation: scaffold.stateIsolation,
      cronHosted: scaffold.cronHosted,
      deliveryFormat: scaffold.deliveryFormat,
      agentEditorial: scaffold.agentEditorial,
    },
    mountedPlugins: activePlugins.map((id) => {
      if (id === 'casebook') {
        return {
          id: 'report',
          alias: 'daily',
          period: casebookPeriod,
          cron: PERIOD_CRON_MAP[casebookPeriod].cron,
          outputs: ['png', 'html', 'md', 'json'],
        };
      }
      if (id === 'wechat-summary') {
        return { id, execution: 'local-macos', transport: 'job-and-receipt',
          outputs: ['png'], browserSimulation: true };
      }
      if (id === 'github-daily') {
        return {
          id: 'github',
          focus: githubFocus,
          schedule: 'host-only',
          endpoints: ['account/contributions', 'inbox/pr-issue-lifecycle', 'events/repo-activity', 'actions/deployments/releases', 'radar/trending'],
          outputs: ['png', 'html', 'md', 'json'],
          readOnly: true,
        };
      }
      return {
        id: 'study',
        preset: videoPreset,
        sharedEngines:
          videoPreset === 'blender'
            ? ['bili video subtitle', 'ffmpeg keyframes', 'blender -b (Goal >= 88)']
            : videoPreset === 'auto'
              ? ['probe signals -> auto-route preset', 'faster-whisper ASR', 'ffmpeg / tesseract / blender']
              : ['bili video subtitle', 'faster-whisper ASR', 'ffmpeg / tesseract'],
        readOnly: true,
      };
    }),
  };

  const executionLog: string[] =
    lang === 'zh'
      ? [
          `$ casebook.py doctor -> 共有脚手架体检通过 (bili-cli / gh / whisper ASR / ffmpeg / state=${scaffold.stateIsolation ? '隔离' : '本地'})`,
          ...(activePlugins.includes('casebook')
            ? [
                `[插件: B站日报 report] steward.py 只读快照 -> report_core.py 核算周期「${casebookPeriod}」(${PERIOD_CRON_MAP[casebookPeriod].scheduleZh})`,
                `[渲染器 export_report_bundle] 已生成新版手账 report.png / report.html / report.md / report.json`,
              ]
            : []),
          ...(activePlugins.includes('video-digest')
            ? [
                videoPreset === 'blender'
                  ? `[插件: 视频研读 study] 本地检测/安装 blender -> headless 复刻场景，Goal 机制评判推进 (Iter 1->3: 93/88 达标)`
                  : videoPreset === 'auto'
                    ? `[插件: 视频研读 study] 自主判型模式 (auto) -> 先探测字幕密度/UI文字/3D特征，再热插最佳预设卡匣`
                    : `[插件: 视频研读 study] 预设「${videoPreset}」· Agent 自判/生成提示词 + ASR/OCR 证据对齐`,
                `[渲染器 study_render] 已输出新版研读长图与互动页 (${videoPreset === 'blender' ? 'goal_eval.png + html' : 'lesson-long.png + lesson.html'})`,
              ]
            : []),
          ...(activePlugins.includes('wechat-summary')
            ? ['[微信总结] 仅计划 Mac 本机任务；演示在第四插件卡内。']
            : []),
          ...(activePlugins.includes('github-daily')
            ? [
                `[插件: GitHub 日报 github-daily] 焦点「${githubFocus}」· 分离查询 PR 待办队列 + 52 周贡献热力 + Feed 关注动态`,
                `[渲染器 github_daily_render] 已输出暗色终端风 github-daily.png / github-daily.html / MD / JSON`,
              ]
            : []),
          ...(scaffold.cronHosted && activePlugins.length > 0
            ? [`[共有脚手架 24h Cron] report_cron.py claim -> 投递 (${scaffold.deliveryFormat.toUpperCase()}) -> commit 状态落盘`]
            : [`[提示] 当前为单次手动执行模式，未开启 24h Cron 托管`]),
        ]
      : [
          `$ casebook.py doctor -> Shared runtime verified (bili-cli / gh / whisper ASR / ffmpeg / blender)`,
          ...(activePlugins.includes('casebook')
            ? [
                `[plugin: report] steward.py read-only snapshot -> report_core.py "${casebookPeriod}" (${PERIOD_CRON_MAP[casebookPeriod].scheduleEn})`,
                `[bundler] Emitted co-aligned report.png / report.html / report.md / report.json`,
              ]
            : []),
          ...(activePlugins.includes('video-digest')
            ? [
                videoPreset === 'blender'
                  ? `[plugin: study] local blender ensure/invoke -> Goal judge loop passed (Iter 1->3: 93/88)`
                  : videoPreset === 'auto'
                    ? `[plugin: study] autonomous preset (auto) -> probes caption/OCR/3D cues and hot-mounts matching style`
                    : `[plugin: study] preset "${videoPreset}" · Agent prompt routing/synthesis + ASR/OCR`,
                `[renderer] Emitted structured preset artifacts (${videoPreset === 'blender' ? 'goal_eval.png + html' : 'lesson-long.png + lesson.html'})`,
              ]
            : []),
          ...(activePlugins.includes('wechat-summary')
            ? ['[WeChat recap] Mac-side planning only; open the fourth card for the demo.']
            : []),
          ...(activePlugins.includes('github-daily')
            ? [
                `[plugin: github-daily] focus "${githubFocus}" -> PR queue triage + 52w heatmap + repository feed`,
                `[renderer] Emitted dark obsidian github-daily.png / github-daily.html / MD / JSON`,
              ]
            : []),
          ...(scaffold.cronHosted && activePlugins.length > 0
            ? [`[Shared 24h Cron] report_cron.py claim -> deliver (${scaffold.deliveryFormat.toUpperCase()}) -> commit`]
            : [`[note] Manual one-shot execution (24h Cron paused)`]),
        ];

  return {
    cliCommand: commands.join('\n'),
    cronCommand: cronLines.join('\n'),
    profileJson: JSON.stringify(profileObj, null, 2),
    executionLog,
    activeSocketCount: activePlugins.length,
    isValidCustomSkill: true,
    validationHint: null,
  };
}

export function formatSimulatedClock(minutesOfDay: number): string {
  const normalized = ((Math.floor(minutesOfDay) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function isNightWindow(minutesOfDay: number): boolean {
  const normalized = ((minutesOfDay % 1440) + 1440) % 1440;
  return normalized >= 20 * 60 || normalized < 6 * 60;
}

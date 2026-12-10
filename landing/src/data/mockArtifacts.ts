import {
  Lang,
  PeriodPreset,
  PluginId,
  VIDEO_PRESETS_CATALOG,
  VideoPreset,
} from './casebookData';
import { GENERATED_CASEBOOK_BUNDLES } from './generatedCasebookBundles';

export type ArtifactFormat = 'png' | 'html' | 'md' | 'json';

export interface CasebookPngSpec {
  kind: 'casebook-real-sheet';
  period: PeriodPreset;
  periodLabel: string;
  dateRange: string;
  records: number;
  uniqueVideos: number;
  activeDays: number;
  streak: number;
  assets: string[];
}

export interface VideoPngSpec {
  kind: 'video-poster' | 'blender-render';
  preset: VideoPreset;
  presetName: string;
  videoTitle: string;
  duration: string;
  sampleRule: string;
  frames: Array<{
    ts: string;
    tag: string;
    caption: string;
    detailLines: string[];
    accent: string;
  }>;
  goalScore?: number;
  goalThreshold?: number;
}

export interface GeneratedArtifactItem {
  id: string;
  format: ArtifactFormat;
  filename: string;
  shortLabelZh: string;
  shortLabelEn: string;
  sizeLabel: string;
  summaryZh: string;
  summaryEn: string;
  accentColor: string;
  pngSpec?: CasebookPngSpec | VideoPngSpec;
  htmlSource: string;
  mdSource: string;
  jsonPayload: Record<string, unknown>;
}

export interface GeneratedArtifactBatch {
  pluginId: PluginId;
  generatedAt: string;
  period?: PeriodPreset;
  videoPreset?: VideoPreset;
  items: GeneratedArtifactItem[];
}

const PERIOD_SLUGS: Record<PeriodPreset, string> = {
  日: 'daily',
  周: 'weekly',
  月: 'monthly',
  季: 'quarterly',
  年: 'annual',
};

function buildStudyStandaloneHtml(params: {
  preset: VideoPreset;
  presetName: string;
  videoTitle: string;
  sampleRule: string;
  frames: VideoPngSpec['frames'];
  goalScore?: number;
  goalThreshold?: number;
  lang: Lang;
}): string {
  const { preset, presetName, videoTitle, sampleRule, frames, goalScore, goalThreshold, lang } = params;
  const payload = JSON.stringify({ preset, presetName, videoTitle, sampleRule, frames, goalScore, goalThreshold })
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e');

  return `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${presetName} · ${videoTitle}</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#FAF6EE;color:#1C1B18;font-family:system-ui,-apple-system,"Noto Sans SC",sans-serif}
header{background:${preset === 'blender' ? '#9A5B0B' : '#235789'};color:#FFFDF8;padding:20px 24px;border-bottom:2px solid #1C1B18}
.badge{display:inline-block;background:#FFFDF8;color:#1C1B18;padding:3px 9px;border-radius:5px;font:700 12px monospace;border:1.5px solid #1C1B18}
h1{margin:10px 0 4px;font-size:20px;line-height:1.3}
.meta{font:600 12px monospace;opacity:.92}
main{max-width:860px;margin:0 auto;padding:18px 20px 28px;display:grid;gap:14px}
.tabs{display:flex;flex-wrap:wrap;gap:8px}
.tab{border:1.5px solid #1C1B18;background:#FFFDF8;color:#1C1B18;padding:6px 12px;border-radius:7px;font:700 12.5px monospace;cursor:pointer;box-shadow:2px 2px 0 #1C1B18}
.tab[aria-pressed="true"]{background:#1C1B18;color:#FAF6EE}
.stage{background:#FFFDF8;border:1.5px solid #1C1B18;border-radius:10px;padding:16px 18px;box-shadow:3px 3px 0 #1C1B18}
.ts{display:inline-block;background:#D94322;color:#FFFDF8;padding:2px 8px;border-radius:4px;font:700 12px monospace}
.lines{margin:12px 0 0;padding:12px 14px;background:#F4EEE1;border-radius:7px;font:12.5px/1.6 monospace;white-space:pre-wrap;border-left:4px solid #235789}
.goal{margin-top:10px;padding:10px 12px;border-radius:7px;background:#ECF7F0;border:1.5px solid #1D6F42;color:#1D6F42;font-weight:700;font-size:13px}
footer{text-align:center;font:11.5px monospace;color:#5A554C;padding:8px 0 18px}
</style>
</head>
<body>
<header>
  <span class="badge">${presetName}</span>
  <h1>${videoTitle}</h1>
  <div class="meta">${sampleRule} · ${lang === 'zh' ? '单文件离线互动讲义' : 'Offline Single-File Handout'}</div>
</header>
<main>
  <div class="tabs" id="chapter-tabs"></div>
  <section class="stage" id="chapter-stage"></section>
</main>
<footer>SCROLL-CASEBOOK STUDY · ${lang === 'zh' ? '点击时间码按钮跳转查看对应章节证据' : 'Click any timestamp tab to inspect chapter evidence'}</footer>
<script id="study-data" type="application/json">${payload}</script>
<script>
const d=JSON.parse(document.getElementById("study-data").textContent);
const tabs=document.getElementById("chapter-tabs"),stage=document.getElementById("chapter-stage");
let active=0;
function render(){
  tabs.innerHTML="";
  d.frames.forEach((f,i)=>{
    const b=document.createElement("button");
    b.type="button";b.className="tab";b.setAttribute("aria-pressed",i===active?"true":"false");
    b.textContent="["+f.ts+"] "+f.tag;
    b.onclick=()=>{active=i;render()};
    tabs.appendChild(b);
  });
  const cur=d.frames[active];
  stage.innerHTML='<span class="ts" style="background:'+cur.accent+'">'+cur.ts+'</span>'
    +'<h2 style="margin:10px 0 6px;font-size:17px">'+cur.tag+'</h2>'
    +'<p style="margin:0;color:#46423A;font-size:14px;line-height:1.55">'+cur.caption+'</p>'
    +'<div class="lines">'+cur.detailLines.join("\\n")+'</div>'
    +(d.goalScore?'<div class="goal">Blender Goal 实渲验收得分: '+d.goalScore+' / '+d.goalThreshold+'（达标放行）</div>':'');
}
render();
</script>
</body>
</html>`;
}

export function generatePluginArtifacts(params: {
  pluginId: PluginId;
  casebookPeriod: PeriodPreset;
  videoPreset: VideoPreset;
  lang: Lang;
  timestampStr?: string;
}): GeneratedArtifactBatch {
  const { pluginId, casebookPeriod, videoPreset, lang, timestampStr } = params;
  const generatedAt = timestampStr ?? '2025-12-22 22:08:14';

  if (pluginId === 'casebook') {
    const slug = PERIOD_SLUGS[casebookPeriod];
    const realBundle = GENERATED_CASEBOOK_BUNDLES[casebookPeriod];
    const jsonData = realBundle.json as {
      period: { name: string; start: string; end_exclusive: string };
      summary: { records: number; unique: number; active_days: number; streak: number };
    };

    const pngSpec: CasebookPngSpec = {
      kind: 'casebook-real-sheet',
      period: casebookPeriod,
      periodLabel: `${jsonData.period.name}度手账`,
      dateRange: `${jsonData.period.start} ~ ${jsonData.period.end_exclusive}`,
      records: jsonData.summary.records,
      uniqueVideos: jsonData.summary.unique,
      activeDays: jsonData.summary.active_days,
      streak: jsonData.summary.streak,
      assets: [
        '/skill-media/cli-cron-charts.png',
        '/skill-media/synthetic-heatmap.png',
        '/skill-media/synthetic-lens.png',
        '/skill-media/synthetic-footer.png',
      ],
    };

    const items: GeneratedArtifactItem[] = [
      {
        id: 'casebook-png',
        format: 'png',
        filename: `report-${slug}.png`,
        shortLabelZh: 'PNG 票券',
        shortLabelEn: 'PNG Ticket',
        sizeLabel: '1.8 MB',
        summaryZh: `由 scroll-casebook 绘票流水线合成的「${casebookPeriod}报」长图成品`,
        summaryEn: `Real ticket sheet rendered by scroll-casebook (${slug})`,
        accentColor: '#D94322',
        pngSpec,
        htmlSource: realBundle.html,
        mdSource: realBundle.md,
        jsonPayload: realBundle.json,
      },
      {
        id: 'casebook-html',
        format: 'html',
        filename: `report-${slug}.html`,
        shortLabelZh: 'HTML 网页',
        shortLabelEn: 'HTML App',
        sizeLabel: `${Math.max(12, Math.round(realBundle.html.length / 1024))} KB`,
        summaryZh: 'draw_web_ticket + draw_live_charts 生成的单文件可筛选网页',
        summaryEn: 'Standalone interactive report HTML from draw_web_ticket.py',
        accentColor: '#235789',
        pngSpec,
        htmlSource: realBundle.html,
        mdSource: realBundle.md,
        jsonPayload: realBundle.json,
      },
      {
        id: 'casebook-md',
        format: 'md',
        filename: `report-${slug}.md`,
        shortLabelZh: 'MD 简报',
        shortLabelEn: 'MD Note',
        sizeLabel: `${(realBundle.md.length / 1024).toFixed(1)} KB`,
        summaryZh: 'export_report_bundle.py 输出的结构化 Markdown（含每日留痕表）',
        summaryEn: 'Markdown ledger exported by export_report_bundle.py',
        accentColor: '#1D6F42',
        pngSpec,
        htmlSource: realBundle.html,
        mdSource: realBundle.md,
        jsonPayload: realBundle.json,
      },
      {
        id: 'casebook-json',
        format: 'json',
        filename: `report-${slug}.json`,
        shortLabelZh: 'JSON 账本',
        shortLabelEn: 'JSON Ledger',
        sizeLabel: `${Math.round(JSON.stringify(realBundle.json).length / 1024)} KB`,
        summaryZh: 'report_core.py 按 bili-export/v1 契约计算的真实样本 JSON',
        summaryEn: 'Verified bili-export/v1 JSON generated by report_core.py',
        accentColor: '#9A5B0B',
        pngSpec,
        htmlSource: realBundle.html,
        mdSource: realBundle.md,
        jsonPayload: realBundle.json,
      },
    ];

    return {
      pluginId: 'casebook',
      generatedAt,
      period: casebookPeriod,
      items,
    };
  }

  // Video Digest preset artifacts
  const spec = VIDEO_PRESETS_CATALOG.find((p) => p.id === videoPreset) ?? VIDEO_PRESETS_CATALOG[0];
  const presetName = lang === 'zh' ? spec.nameZh : spec.nameEn;

  const videoTitle =
    videoPreset === 'blender'
      ? lang === 'zh'
        ? 'BV1xx4y1K7 · 卡通面部明暗节点复刻实战'
        : 'BV1xx4y1K7 · Toon Face Shader Node Replicate'
      : videoPreset === 'deep-read'
        ? lang === 'zh'
          ? 'BV1mZ421b9 · CLI 本地资产桥接与参数配置全流程'
          : 'BV1mZ421b9 · Local Asset Bridge CLI Walkthrough'
        : videoPreset === 'mindmap'
          ? lang === 'zh'
            ? 'BV1pT411c8 · 为什么 AI Agent 需要把「取证」和「写法」拆开'
            : 'BV1pT411c8 · Separating Capture from Note Styles'
          : lang === 'zh'
            ? 'BV19K4y1N3 · 24 小时离机工作流架构复盘'
            : 'BV19K4y1N3 · 24h Offload Workflow Architecture';

  const frames: VideoPngSpec['frames'] =
    videoPreset === 'blender'
      ? [
          {
            ts: '01:28',
            tag: lang === 'zh' ? '第 1 轮 · 空白工程追加' : 'Round 1 · Clean Append',
            caption: lang === 'zh' ? '将制作好的 NodeGroup 追加到空白 .blend 文件并检查零依赖' : 'Append NodeGroup into a fresh .blend with zero missing dependencies',
            detailLines: [
              'bpy.ops.wm.append(directory="toon_face.blend/NodeTree/", filename="ToonFaceMix")',
              'check_missing_links() -> 0 errors | render_score: 52/88 (face step soft)',
            ],
            accent: '#9A5B0B',
          },
          {
            ts: '06:52',
            tag: lang === 'zh' ? '第 2 轮 · 多角度实渲' : 'Round 2 · Multi-Angle',
            caption: lang === 'zh' ? '测试默认正光与极限侧逆光视角，校准色阶节点阈值' : 'Test default & extreme rim lighting; tune ColorRamp threshold',
            detailLines: [
              'light_azim = [-135deg, 0deg, +135deg] -> step_edge_sharpness = 0.94',
              'render_score: 79/88 -> adjust EyeMask isolate branch',
            ],
            accent: '#235789',
          },
          {
            ts: '11:14',
            tag: lang === 'zh' ? '第 3 轮 · 93/88 达标放行' : 'Round 3 · Accepted',
            caption: lang === 'zh' ? '全部 Goal 通过验证，打包可复用 .blend 资产与图文讲义' : 'All Goals verified; pack standalone .blend asset & study notes',
            detailLines: [
              'goal_gate: PASSED (93 >= 88) -> packed toon_face_asset.blend',
              'temp_video_cleaned: true',
            ],
            accent: '#1D6F42',
          },
        ]
      : videoPreset === 'deep-read'
        ? [
            {
              ts: '02:18',
              tag: lang === 'zh' ? 'OCR · 菜单路径' : 'OCR · Menu Path',
              caption: lang === 'zh' ? 'Preferences → Extensions → 启用 Local Asset Bridge' : 'Preferences -> Extensions -> Enable Local Asset Bridge',
              detailLines: [
                '[OCR 0.98] Menu: Edit > Preferences > Extensions > Local Asset Bridge',
                '[OCR 0.95] Cache Dir: ~/.casebook/study-cache (read-only evidence)',
              ],
              accent: '#235789',
            },
            {
              ts: '05:44',
              tag: lang === 'zh' ? 'OCR · 命令与参数' : 'OCR · CLI Flags',
              caption: lang === 'zh' ? '5s/帧抽样 + 屏幕识字，模糊数值已如实标注待核对' : '5s interval + OCR on; blurry thread flag marked to verify',
              detailLines: [
                '$ python3 casebook.py study pipeline --preset practical --sampling 5s --ocr',
                '[OCR NOTE] workers=? (blurry in 720p frame, flagged for manual check)',
              ],
              accent: '#4C3D8F',
            },
            {
              ts: '09:12',
              tag: lang === 'zh' ? '完成验收标志' : 'Success Check',
              caption: lang === 'zh' ? '生成的 lesson.html 点击任意时间码可直接跳转对应原片帧' : 'Timestamp anchors in lesson.html jump directly to source frame',
              detailLines: [
                'exit_code = 0 | chapters_written = 4 | tail_coverage = 100%',
              ],
              accent: '#1D6F42',
            },
          ]
        : videoPreset === 'mindmap'
          ? [
              {
                ts: '01:50',
                tag: lang === 'zh' ? '核心概念 · 取证解耦' : 'Concept · Decouple',
                caption: lang === 'zh' ? '先沉淀带时间码的 evidence.json，再决定用哪种模板排版' : 'Capture evidence.json once, then apply any note layout preset',
                detailLines: [
                  'Video -> [ASR + Keyframes] -> evidence.json',
                  'evidence.json -> [Timeline | Deep-Read | Mindmap | Blender]',
                ],
                accent: '#155E4E',
              },
              {
                ts: '06:40',
                tag: lang === 'zh' ? '因果链 · 离线改稿' : 'Cause · Offline Edit',
                caption: lang === 'zh' ? '切换写法或微调文字时直接复用旧证据包，不重复下载视频' : 'Switching presets reuses saved evidence without re-downloading video',
                detailLines: [
                  'Re-render time: 1.2s (local) vs 180s (re-download + ASR)',
                ],
                accent: '#235789',
              },
              {
                ts: '12:05',
                tag: lang === 'zh' ? '适用边界说明' : 'Boundary Limits',
                caption: lang === 'zh' ? '片中略过的数学推导老实标记为「未展开」，绝不编造步骤' : 'Omitted proofs are marked honestly rather than padded with guesses',
                detailLines: [
                  'Rule: If OCR was OFF during initial capture, enabling OCR requires re-scan.',
                ],
                accent: '#C77D18',
              },
            ]
          : [
              {
                ts: '01:42',
                tag: lang === 'zh' ? '00:00–04:15 问题起手' : 'Turn 1 · Scope',
                caption: lang === 'zh' ? '讲者首次展示目录结构与报错上下文，按真实转折划定第一章' : 'Speaker frames folder tree & error boundary; starts Chapter 1',
                detailLines: [
                  'Topic Shift @ 01:42 -> "为什么不能把状态目录塞进代码仓"',
                  'Shot kept: 1 keyframe (clean terminal + directory diff)',
                ],
                accent: '#235789',
              },
              {
                ts: '08:19',
                tag: lang === 'zh' ? '04:15–11:30 方案对比' : 'Turn 2 · Bench',
                caption: lang === 'zh' ? '截取旧方案 4.2s vs 新方案 0.8s 同屏对比，省去前面铺垫' : 'Captures 4.2s -> 0.8s benchmark proof frame directly',
                detailLines: [
                  'Before: 4.2s full re-scan  |  After: 0.8s delta cache',
                  'Cited transcript spans: 5 | Visuals kept: 1',
                ],
                accent: '#D94322',
              },
              {
                ts: '14:55',
                tag: lang === 'zh' ? '11:30–16:40 结尾查漏' : 'Turn 3 · Audit',
                caption: lang === 'zh' ? '自动核对片尾版本兼容提醒，防止只总结开头漏掉结尾坑' : 'Tail citation audit captures closing version compatibility warnings',
                detailLines: [
                  'Tail coverage: 14:55–16:40 cited (Python >= 3.11 required)',
                  'Temp video files deleted after export.',
                ],
                accent: '#1D6F42',
              },
            ];

  const pngSpec: VideoPngSpec = {
    kind: videoPreset === 'blender' ? 'blender-render' : 'video-poster',
    preset: videoPreset,
    presetName,
    videoTitle,
    duration: '16:40',
    sampleRule: lang === 'zh' ? spec.samplingZh : spec.samplingEn,
    frames,
    goalScore: videoPreset === 'blender' ? 93 : undefined,
    goalThreshold: videoPreset === 'blender' ? 88 : undefined,
  };

  const jsonPayload: Record<string, unknown> =
    videoPreset === 'blender'
      ? {
          schema: 'blender-goal-report/v1',
          preset: 'blender',
          source_video: videoTitle,
          generated_at: generatedAt,
          target_goal: {
            description:
              lang === 'zh'
                ? 'Toon 卡通面部明暗交界 + 眼白切换 + 灯光角度独立性'
                : 'Toon face shadow step + eye switch + light isolation',
            threshold: 88,
            final_score: 93,
            passed: true,
          },
          iterations: [
            { round: 1, check: 'clean_append_blend', score: 52, passed: false },
            { round: 2, check: 'multi_angle_render', score: 79, passed: false },
            { round: 3, check: 'final_goal_gate', score: 93, passed: true },
          ],
          deliverables: ['toon_face_asset.blend', 'goal_check.json', 'lesson.html', 'lesson.md'],
          temp_media_cleaned: true,
        }
      : {
          schema: 'study-evidence/v1',
          preset: videoPreset,
          source_video: videoTitle,
          generated_at: generatedAt,
          sampling: lang === 'zh' ? spec.samplingZh : spec.samplingEn,
          chapters_batch_size: 4,
          keyframes_kept: frames.length * 4,
          tail_coverage_verified: true,
          temp_video_cleaned: true,
          evidence_items: frames.map((f, i) => ({
            shot_id: `shot-${i + 1}`,
            timestamp: f.ts,
            category: f.tag,
            summary: f.caption,
            details: f.detailLines,
            ocr_enabled: videoPreset === 'deep-read',
          })),
        };

  const mdSource =
    lang === 'zh'
      ? `---
schema: ${videoPreset === 'blender' ? 'blender-goal-report/v1' : 'study-evidence/v1'}
preset: ${videoPreset} (${presetName})
video: "${videoTitle}"
generated_at: ${generatedAt}
---

# ${presetName} · ${videoTitle}

> **运行采样**：\`${spec.samplingZh}\` · 已开启尾部引用查漏 · 临时视频已自动清理

${frames
  .map(
    (f, idx) => `## ${idx + 1}. [${f.ts}] ${f.tag}

${f.caption}

\`\`\`
${f.detailLines.join('\n')}
\`\`\``
  )
  .join('\n\n')}
`
      : `---
schema: ${videoPreset === 'blender' ? 'blender-goal-report/v1' : 'study-evidence/v1'}
preset: ${videoPreset} (${presetName})
video: "${videoTitle}"
generated_at: ${generatedAt}
---

# ${presetName} · ${videoTitle}

> **Sampling**: \`${spec.samplingEn}\` · Tail coverage checked · Temp media cleaned

${frames
  .map(
    (f, idx) => `## ${idx + 1}. [${f.ts}] ${f.tag}

${f.caption}

\`\`\`
${f.detailLines.join('\n')}
\`\`\``
  )
  .join('\n\n')}
`;

  const htmlSource = buildStudyStandaloneHtml({
    preset: videoPreset,
    presetName,
    videoTitle,
    sampleRule: lang === 'zh' ? spec.samplingZh : spec.samplingEn,
    frames,
    goalScore: pngSpec.goalScore,
    goalThreshold: pngSpec.goalThreshold,
    lang,
  });

  const items: GeneratedArtifactItem[] = [
    {
      id: `study-${videoPreset}-png`,
      format: 'png',
      filename: videoPreset === 'blender' ? 'goal-render-sheet.png' : `lesson-${videoPreset}.png`,
      shortLabelZh: videoPreset === 'blender' ? '3D 验收图' : '长图讲义',
      shortLabelEn: videoPreset === 'blender' ? 'Render PNG' : 'Long PNG',
      sizeLabel: videoPreset === 'blender' ? '420 KB' : '246 KB',
      summaryZh:
        videoPreset === 'blender'
          ? '多角度 Blender 实渲对照与 93/88 达标验收长图'
          : `直接渲染生成的「${presetName}」长图笔记`,
      summaryEn:
        videoPreset === 'blender'
          ? 'Multi-angle Blender render sheet with 93/88 pass stamp'
          : `Rendered long study poster (${presetName})`,
      accentColor: videoPreset === 'blender' ? '#9A5B0B' : '#235789',
      pngSpec,
      htmlSource,
      mdSource,
      jsonPayload,
    },
    {
      id: `study-${videoPreset}-html`,
      format: 'html',
      filename: `lesson-${videoPreset}.html`,
      shortLabelZh: 'HTML 课件',
      shortLabelEn: 'HTML Guide',
      sizeLabel: `${Math.max(4, Math.round(htmlSource.length / 1024))} KB`,
      summaryZh: '独立单文件 HTML5 讲义：内嵌章节数据与时间码跳转脚本',
      summaryEn: 'Standalone single-file interactive HTML5 study handout',
      accentColor: '#235789',
      pngSpec,
      htmlSource,
      mdSource,
      jsonPayload,
    },
    {
      id: `study-${videoPreset}-md`,
      format: 'md',
      filename: `lesson-${videoPreset}.md`,
      shortLabelZh: 'MD 笔记',
      shortLabelEn: 'MD Notes',
      sizeLabel: `${(mdSource.length / 1024).toFixed(1)} KB`,
      summaryZh: `按「${presetName}」规则生成的带出处 Markdown 讲义`,
      summaryEn: `Timestamp-cited Markdown notes (${presetName})`,
      accentColor: '#1D6F42',
      pngSpec,
      htmlSource,
      mdSource,
      jsonPayload,
    },
    {
      id: `study-${videoPreset}-json`,
      format: 'json',
      filename: videoPreset === 'blender' ? 'goal_check.json' : 'evidence.json',
      shortLabelZh: videoPreset === 'blender' ? 'Goal 验收' : '证据 JSON',
      shortLabelEn: videoPreset === 'blender' ? 'Goal JSON' : 'Evidence',
      sizeLabel: `${(JSON.stringify(jsonPayload).length / 1024).toFixed(1)} KB`,
      summaryZh:
        videoPreset === 'blender'
          ? '含 3 轮空白工程实渲打分记录与 .blend 资产清单'
          : '保存字幕时间段、关键帧与 OCR 文字，改稿可离线复用',
      summaryEn:
        videoPreset === 'blender'
          ? '3-round render scores & packed .blend asset manifest'
          : 'Saved captions, keyframes & OCR box for offline revisions',
      accentColor: '#4C3D8F',
      pngSpec,
      htmlSource,
      mdSource,
      jsonPayload,
    },
  ];

  return {
    pluginId: 'video-digest',
    generatedAt,
    videoPreset,
    items,
  };
}

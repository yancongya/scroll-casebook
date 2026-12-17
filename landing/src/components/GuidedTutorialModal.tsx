import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Cpu, Layers, Loader2, Sparkles, X } from 'lucide-react';
import { Lang } from '../data/casebookData';
import { AgentTaskPhase } from '../utils/agentPipeline';
import { playStampSound } from '../utils/soundFx';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface GuidedTutorialModalProps {
  open: boolean;
  lang: Lang;
  stepIdx: number;
  workbenchOpen: boolean;
  scaffoldCount: number;
  installedPluginCount: number;
  installReady: boolean;
  taskPhase: AgentTaskPhase;
  onSelectStep: (nextStepIdx: number) => void;
  onClose: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function rectsEqual(a: SpotlightRect[], b: SpotlightRect[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (
      Math.abs(a[i].top - b[i].top) > 0.75 ||
      Math.abs(a[i].left - b[i].left) > 0.75 ||
      Math.abs(a[i].width - b[i].width) > 0.75 ||
      Math.abs(a[i].height - b[i].height) > 0.75
    ) {
      return false;
    }
  }
  return true;
}

export function GuidedTutorialModal({
  open,
  lang,
  stepIdx,
  workbenchOpen,
  scaffoldCount,
  installedPluginCount,
  installReady,
  taskPhase,
  onSelectStep,
  onClose,
}: GuidedTutorialModalProps) {
  useBodyScrollLock(open);
  const [targetRects, setTargetRects] = useState<SpotlightRect[]>([]);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const maskId = `spotlight-mask-${useId().replace(/:/g, '')}`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Keep keyboard focus inside the guide card while it is open
  useEffect(() => {
    if (!open) {
      restoreFocusRef.current?.focus?.();
      restoreFocusRef.current = null;
      return;
    }
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const card = cardRef.current;
    if (!card) return;

    const focusables = () =>
      Array.from(
        card.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

    focusables()[0]?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === first || !card.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !card.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Dynamically measure spotlighted target rects while animations run (scaffold draw & USB dock)
  useEffect(() => {
    if (!open) {
      setTargetRects([]);
      return;
    }

    const selectors =
      stepIdx === 1
        ? ['[data-drop-zone="skills-core"]']
        : stepIdx === 2
          ? [
              '[data-socket-plugin="casebook"]',
              '[data-socket-plugin="video-digest"]',
              '[data-socket-plugin="github-daily"]',
            ]
          : ['[data-agent-bar]'];

    const updateRects = () => {
      const rects: SpotlightRect[] = [];
      for (const selector of selectors) {
        const el = document.querySelector(selector);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            rects.push({
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
            });
          }
        }
      }
      setTargetRects((prev) => (rectsEqual(prev, rects) ? prev : rects));
    };

    updateRects();
    const pollId = window.setInterval(updateRects, 90);
    window.addEventListener('resize', updateRects);
    window.addEventListener('scroll', updateRects);

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateRects) : null;
    if (observer) {
      for (const selector of selectors) {
        const el = document.querySelector(selector);
        if (el) observer.observe(el);
      }
    }

    return () => {
      window.clearInterval(pollId);
      window.removeEventListener('resize', updateRects);
      window.removeEventListener('scroll', updateRects);
      observer?.disconnect();
    };
  }, [open, stepIdx, workbenchOpen, scaffoldCount, installedPluginCount]);

  if (!open) return null;

  const isBuildingScaffolds =
    taskPhase === 'preparing' || (taskPhase === 'installing' && installedPluginCount === 0 && !installReady);
  const scaffoldsReadyNoPlugins =
    (taskPhase === 'scaffolds-ready' || (workbenchOpen && scaffoldCount >= 6)) &&
    installedPluginCount === 0 &&
    !installReady;
  const isInstallingPlugins = !installReady && installedPluginCount > 0 && installedPluginCount < 4;

  const steps = [
    {
      icon: Cpu,
      color: '#D94322',
      titleZh: '第一步：选定 Agent · 准备模拟安装',
      titleEn: 'Step 1: Choose Agent · Prepare Simulated Install',
      descZh:
        '上方舞台支持 Dot、Codex、Grokbot 等任意探员，共用同一套纯 CLI 与 24h Cron 契约。现在已准备就绪——点击「下一步」先展开工作台并装配 6 大共有脚手架（暂不安装插件）。',
      descEn:
        'The Agent stage supports Dot, Codex, Grokbot, and custom runners over one pure CLI contract. Click Next to open the workbench and assemble the 6 shared host scaffolds first (plugins wait for Step 3).',
      nextLabelZh: installReady || workbenchOpen ? '下一步 · 查看底座' : '下一步 · 安装底座',
      nextLabelEn: installReady || workbenchOpen ? 'Next · View Scaffolds' : 'Next · Install Scaffolds',
      statusBadge: !workbenchOpen
        ? {
            busy: false,
            tone: 'amber' as const,
            zh: '机器人与 Slogan 已就绪 · 准备启动模拟安装',
            en: 'Bots & slogan ready · Standing by for install',
          }
        : {
            busy: false,
            tone: 'green' as const,
            zh: '工作台已展开 · 可进入下一步查看共享底座',
            en: 'Workbench open · Ready to inspect shared core',
          },
    },
    {
      icon: Layers,
      color: '#235789',
      titleZh: '第二步：执行底座安装（暂未装插件）',
      titleEn: 'Step 2: Shared Scaffold Assembly (Plugins Pending)',
      descZh:
        '机械核心正在装配 6 大共有模块：--state 隔离、faster-whisper ASR、FFmpeg/Blender 工具链与 24h Cron 状态机。底座安装完成后先停在此处，等点击「下一步」再开始安装技能插件。',
      descEn:
        'The core is assembling 6 shared modules: --state isolation, faster-whisper ASR, FFmpeg/Blender toolchain, and 24h Cron. Plugins stay uninstalled until you click Next.',
      nextLabelZh: installReady ? '下一步 · 查看插件' : '下一步 · 安装插件',
      nextLabelEn: installReady ? 'Next · View Plugins' : 'Next · Install Plugins',
      statusBadge: isBuildingScaffolds
        ? {
            busy: true,
            tone: 'amber' as const,
            zh: `正在装配脚手架 (${scaffoldCount}/6) · 暂不安装插件`,
            en: `Assembling scaffolds (${scaffoldCount}/6) · No plugins yet`,
          }
        : scaffoldsReadyNoPlugins
          ? {
              busy: false,
              tone: 'green' as const,
              zh: '6/6 共有脚手架已完成 · 插件待命，点「下一步」安装',
              en: '6/6 scaffolds ready · Click Next to install plugins',
            }
          : {
              busy: false,
              tone: 'green' as const,
              zh: '6/6 共有脚手架底座运行中',
              en: '6/6 shared host scaffolds active',
            },
    },
    {
      icon: Sparkles,
      color: '#1D6F42',
      titleZh: '第三步：安装技能插件与热插拔体验',
      titleEn: 'Step 3: Install Plugins & Hot-Plug Cartridges',
      descZh:
        'B站日报、视频研读、GitHub 日报和微信总结作为四个可插拔 U 盘接入机械核心。点击角落开关或拖拽插拔，展开微信 U 盘，可试跑群报样稿并预览长图、文档和两份 JSON。',
      descEn:
        'Bilibili Daily, Video Study, GitHub Daily and WeChat recap mount around the core as USB cartridges. Pull outward or use the corner toggle to unplug. Open WeChat to try a sample recap with PNG, Markdown and two JSON files.',
      nextLabelZh: '完成体验',
      nextLabelEn: 'Got it',
      statusBadge: isInstallingPlugins || (!installReady && installedPluginCount === 0)
        ? {
            busy: true,
            tone: 'amber' as const,
            zh: `正在安装并插接技能插件 (${installedPluginCount}/4)…`,
            en: `Installing & docking plugins (${installedPluginCount}/4)…`,
          }
        : {
            busy: false,
            tone: 'green' as const,
            zh: '四个插件已插接就绪 · 自由拖拽拔插或点击展开',
            en: 'All 4 plugins mounted · Drag to hot-plug or click to expand',
          },
    },
  ];

  const safeIdx = Math.max(0, Math.min(steps.length - 1, stepIdx));
  const current = steps[safeIdx];
  const StepIcon = current.icon;

  // Collision-aware placement: keep card at bottom when clear; otherwise flip to top or wide side-rail
  const winW = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const winH = typeof window !== 'undefined' ? window.innerHeight : 900;
  const maxTargetBottom =
    targetRects.length > 0 ? Math.max(...targetRects.map((r) => r.top + r.height)) : 0;
  const minTargetTop =
    targetRects.length > 0 ? Math.min(...targetRects.map((r) => r.top)) : winH;
  const maxTargetRight =
    targetRects.length > 0 ? Math.max(...targetRects.map((r) => r.left + r.width)) : 0;

  const bottomClear = targetRects.length === 0 || maxTargetBottom <= winH - 182;
  const topClear = targetRects.length > 0 && minTargetTop >= 224;
  const rightRailClear =
    winW >= 1200 && targetRects.length > 0 && winW - maxTargetRight >= 360;

  const cardPositionClass = bottomClear
    ? 'bottom-3.5 left-1/2 w-[min(94vw,660px)] -translate-x-1/2'
    : topClear
      ? 'top-16 left-1/2 w-[min(94vw,660px)] -translate-x-1/2'
      : rightRailClear
        ? 'right-5 top-1/2 w-[330px] -translate-y-1/2'
        : 'bottom-3 left-1/2 w-[min(94vw,640px)] -translate-x-1/2';

  return (
    <div
      role="region"
      data-guide-step={safeIdx + 1}
      aria-label={lang === 'zh' ? '工作台三步交互导览' : 'Interactive 3-Step Workbench Tour'}
      className="fixed inset-0 z-50 overflow-hidden pointer-events-none"
    >
      {/* SVG Inverse Mask for Spotlight Cutout over Target Elements */}
      {targetRects.length > 0 ? (
        <svg className="absolute inset-0 h-full w-full pointer-events-auto">
          <defs>
            <mask id={maskId}>
              <rect x="0" y="0" width="100%" height="100%" fill="white" />
              {targetRects.map((rect, idx) => (
                <rect
                  key={idx}
                  x={rect.left - 8}
                  y={rect.top - 8}
                  width={rect.width + 16}
                  height={rect.height + 16}
                  rx="12"
                  fill="black"
                />
              ))}
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill="rgba(28, 27, 24, 0.58)"
            mask={`url(#${maskId})`}
          />
          {targetRects.map((rect, idx) => (
            <rect
              key={idx}
              x={rect.left - 8}
              y={rect.top - 8}
              width={rect.width + 16}
              height={rect.height + 16}
              rx="12"
              fill="none"
              stroke="#D94322"
              strokeWidth="3"
              strokeDasharray="6 4"
              className="animate-pulse"
            />
          ))}
        </svg>
      ) : (
        <div className="absolute inset-0 bg-[#1C1B18]/58 pointer-events-auto" />
      )}

      {/* Floating Guide Card (Bottom by default when clear; flips cleanly so spotlight target stays unobstructed) */}
      <div
        ref={cardRef}
        className={`absolute z-50 pointer-events-auto ${cardPositionClass}`}
      >
        <div className="ink-box relative rounded-2xl border-[2px] border-[#1C1B18] bg-[#FFFDF8] p-3.5 sm:p-4 shadow-[6px_6px_0px_#1C1B18] ring-3 ring-[#D94322]/45 text-[#1C1B18] animate-slide-up">
          {/* Header row */}
          <div className="flex items-center justify-between gap-2.5 border-b border-dashed border-[#1C1B18]/22 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-[#D94322] text-[11px] font-black text-[#FFFDF8] shadow-[1px_1px_0px_#1C1B18]">
                0{safeIdx + 1}
              </span>
              <h3 className="truncate text-xs sm:text-[13.5px] font-extrabold text-[#1C1B18]">
                {lang === 'zh' ? current.titleZh : current.titleEn}
              </h3>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                data-guide-status
                className={`hidden sm:inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  current.statusBadge.tone === 'amber'
                    ? 'border-[#B45309]/45 bg-[#FFF8EB] text-[#92400E]'
                    : 'border-[#1D6F42]/45 bg-[#ECFDF5] text-[#1D6F42]'
                }`}
              >
                {current.statusBadge.busy ? (
                  <Loader2 className="h-2.5 w-2.5 animate-spin shrink-0" />
                ) : (
                  <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
                )}
                <span className="max-w-[235px] truncate">
                  {lang === 'zh' ? current.statusBadge.zh : current.statusBadge.en}
                </span>
              </span>
              <button
                type="button"
                data-guide-close-btn
                onClick={onClose}
                aria-label={lang === 'zh' ? '关闭导览' : 'Close guide'}
                className="ink-box-interactive shrink-0 rounded-lg bg-[#FAF6EE] p-1 text-[#1C1B18] cursor-pointer hover:bg-[#EFE9DA]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Content body */}
          <div className="my-2 flex items-start gap-2.5 rounded-xl border-[1.5px] border-[#1C1B18] bg-[#FAF6EE] px-3 py-2 shadow-[2px_2px_0px_#1C1B18]">
            <div
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] shadow-[1.5px_1.5px_0px_#1C1B18]"
              style={{ color: current.color }}
            >
              <StepIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[11.5px] sm:text-xs leading-snug text-[#5A554C]">
                {lang === 'zh' ? current.descZh : current.descEn}
              </p>
              <div
                className={`sm:hidden inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${
                  current.statusBadge.tone === 'amber'
                    ? 'border-[#B45309]/45 bg-[#FFF8EB] text-[#92400E]'
                    : 'border-[#1D6F42]/45 bg-[#ECFDF5] text-[#1D6F42]'
                }`}
              >
                {current.statusBadge.busy ? (
                  <Loader2 className="h-2.5 w-2.5 animate-spin shrink-0" />
                ) : (
                  <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
                )}
                <span>{lang === 'zh' ? current.statusBadge.zh : current.statusBadge.en}</span>
              </div>
            </div>
          </div>

          {/* Footer controls & step dots */}
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-dashed border-[#1C1B18]/18">
            <div className="flex items-center gap-1.5">
              {steps.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    playStampSound();
                    onSelectStep(idx);
                  }}
                  className="flex h-6 min-w-5 items-center justify-center px-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322]"
                  aria-label={`Go to step ${idx + 1}`}
                >
                  <span
                    className={`block h-2 rounded-full transition-all ${
                      safeIdx === idx ? 'w-6 bg-[#D94322]' : 'w-2 bg-[#D94322]/30 hover:bg-[#D94322]/60'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-1 font-mono text-[10.5px] font-bold text-[#8C8578]">
                0{safeIdx + 1} / 03
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {safeIdx > 0 && (
                <button
                  type="button"
                  data-guide-prev-btn
                  onClick={() => {
                    playStampSound();
                    onSelectStep(safeIdx - 1);
                  }}
                  className="ink-box-interactive rounded-lg bg-[#FAF6EE] px-2.5 py-1 text-xs font-bold text-[#1C1B18] cursor-pointer"
                >
                  {lang === 'zh' ? '上一步' : 'Prev'}
                </button>
              )}

              {safeIdx < steps.length - 1 ? (
                <button
                  type="button"
                  data-guide-next-btn
                  onClick={() => {
                    playStampSound();
                    onSelectStep(safeIdx + 1);
                  }}
                  className="ink-box-interactive inline-flex items-center gap-1 rounded-lg bg-[#1C1B18] px-3 py-1 text-xs font-bold text-[#FAF6EE] cursor-pointer hover:bg-[#D94322]"
                >
                  <span>{lang === 'zh' ? current.nextLabelZh : current.nextLabelEn}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  data-guide-done-btn
                  onClick={() => {
                    playStampSound();
                    onClose();
                  }}
                  className="ink-box-interactive inline-flex items-center gap-1.5 rounded-lg bg-[#D94322] px-3 py-1 text-xs font-bold text-[#FFFDF8] shadow-[2px_2px_0px_#1C1B18] cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{lang === 'zh' ? current.nextLabelZh : current.nextLabelEn}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Cpu, Layers, Sparkles, X } from 'lucide-react';
import { Lang } from '../data/casebookData';
import { playStampSound } from '../utils/soundFx';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface GuidedTutorialModalProps {
  open: boolean;
  lang: Lang;
  onClose: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function GuidedTutorialModal({ open, lang, onClose }: GuidedTutorialModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  useBodyScrollLock(open);
  const [targetRects, setTargetRects] = useState<SpotlightRect[]>([]);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const maskId = `spotlight-mask-${useId().replace(/:/g, '')}`;

  // Always start from Step 1 whenever the guide is opened
  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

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

  // Measure target element positions for spotlight cutout highlight
  useEffect(() => {
    if (!open) {
      setTargetRects([]);
      return;
    }
    const updateRects = () => {
      const selectors =
        stepIdx === 1
          ? ['[data-drop-zone="skills-core"]']
          : stepIdx === 2
            ? ['[data-socket-plugin="casebook"]', '[data-socket-plugin="video-digest"]']
            : ['[data-agent-bar]'];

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
      setTargetRects(rects);
    };

    updateRects();
    const timerId = window.setTimeout(updateRects, 50);
    window.addEventListener('resize', updateRects);
    window.addEventListener('scroll', updateRects);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('resize', updateRects);
      window.removeEventListener('scroll', updateRects);
    };
  }, [open, stepIdx]);

  if (!open) return null;

  const steps = [
    {
      icon: Cpu,
      color: '#D94322',
      titleZh: '第一步：Agent 驱动与命令编译',
      titleEn: 'Step 1: Agent Prompt & CLI Compilation',
      descZh:
        '工作台顶部的 Agent 舞台支持 Dot、Codex、Grokbot 等任意 CLI 或云端探员。输入自然语言需求后，系统会实时将其编译为本地隔离的纯 CLI 指令与 24h Cron 部署契约。',
      descEn:
        'The Agent stage supports Dot, Codex, Grokbot, or any custom CLI/cloud agent. Natural language prompts compile instantly into isolated pure CLI commands and 24h Cron deployment contracts.',
    },
    {
      icon: Layers,
      color: '#235789',
      titleZh: '第二步：共有脚手架底座（Shared Host）',
      titleEn: 'Step 2: Central Skills Mechanical Core (Shared Scaffold)',
      descZh:
        '底座统一管理六大共有脚手架模块：--state 隔离目录（保证凭证绝不进 Git）、faster-whisper 本地 ASR、FFmpeg/Blender 媒体引擎、以及 24h Cron 离机接班状态机。',
      descEn:
        'The core unifies 6 foundational modules: isolated --state folders (keeping credentials out of Git), local ASR, FFmpeg/Blender multimedia engines, and 24h Cron daemon state machines.',
    },
    {
      icon: Sparkles,
      color: '#1D6F42',
      titleZh: '第三步：技能卡热插拔（Hot-Plug Cartridges）',
      titleEn: 'Step 3: Hot-Pluggable Skill Cartridges & Architecture',
      descZh:
        '「刷案簿」日报与「视频总结」作为独立外围插件，支持鼠标拖拽或点击“插接”入中心机械核心。两套流水线复用同一套 CLI 契约，做到即插即拔、零修改底座。',
      descEn:
        'Casebook self-audit and Video Digest operate as hot-pluggable skill cartridges. Drag or click to dock them into the mechanical core—enabling zero-change modularity on top of the shared CLI core.',
    },
  ];

  const current = steps[stepIdx];
  const StepIcon = current.icon;

  return (
    <div
      role="region"
      aria-label={lang === 'zh' ? '工作台架构导览与高光反相蒙版' : 'Workbench Architecture Tour with Spotlight Cutout'}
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
            fill="rgba(28, 27, 24, 0.65)"
            mask={`url(#${maskId})`}
          />
          {/* Spotlight Glowing Border Frames */}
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
        <div className="absolute inset-0 bg-[#1C1B18]/65 pointer-events-auto" />
      )}

      {/* Bottom-anchored guide card */}
      <div ref={cardRef} className="absolute bottom-6 left-1/2 z-50 w-[min(94vw,650px)] -translate-x-1/2 pointer-events-auto">
        <div className="ink-box relative rounded-2xl border-[2.5px] border-[#1C1B18] bg-[#FFFDF8] p-5 sm:p-6 shadow-[8px_8px_0px_#1C1B18] ring-4 ring-[#D94322]/50 text-[#1C1B18] animate-slide-up">
          {/* Header row */}
          <div className="flex items-center justify-between gap-3 border-b-[1.5px] border-dashed border-[#1C1B18]/25 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#D94322] text-xs font-black text-[#FFFDF8] shadow-[1px_1px_0px_#1C1B18]">
                0{stepIdx + 1}
              </span>
              <div>
                <span className="font-mono text-[10px] font-bold text-[#8C8578] uppercase tracking-wider">
                  {lang === 'zh' ? '架构导览 · 动态高光蒙版' : 'Architecture Tour · Spotlight'}
                </span>
                <h3 className="text-xs sm:text-sm font-extrabold text-[#1C1B18]">
                  {lang === 'zh' ? current.titleZh : current.titleEn}
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'zh' ? '关闭导览' : 'Close guide'}
              className="ink-box-interactive rounded-lg bg-[#FAF6EE] p-1.5 text-[#1C1B18] cursor-pointer hover:bg-[#EFE9DA]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Content body */}
          <div className="my-3 flex items-start gap-3 rounded-xl border-[1.5px] border-[#1C1B18] bg-[#FAF6EE] p-3.5 shadow-[2.5px_2.5px_0px_#1C1B18]">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] shadow-[2px_2px_0px_#1C1B18]"
              style={{ color: current.color }}
            >
              <StepIcon className="h-5 w-5" />
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-[#5A554C]">
              {lang === 'zh' ? current.descZh : current.descEn}
            </p>
          </div>

          {/* Footer controls & step dots */}
          <div className="flex items-center justify-between pt-2 border-t border-dashed border-[#1C1B18]/18">
            <div className="flex items-center gap-2">
              {steps.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    playStampSound();
                    setStepIdx(idx);
                  }}
                  className="flex h-7 min-w-6 items-center justify-center px-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322]"
                  aria-label={`Go to step ${idx + 1}`}
                >
                  <span
                    className={`block h-2 rounded-full transition-all ${
                      stepIdx === idx ? 'w-6 bg-[#D94322]' : 'w-2 bg-[#D94322]/30 hover:bg-[#D94322]/60'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-1 font-mono text-[11px] font-bold text-[#8C8578]">
                0{stepIdx + 1} / 03
              </span>
            </div>

            <div className="flex items-center gap-2">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playStampSound();
                    setStepIdx((i) => i - 1);
                  }}
                  className="ink-box-interactive rounded-lg bg-[#FAF6EE] px-3 py-1.5 text-xs font-bold text-[#1C1B18] cursor-pointer"
                >
                  {lang === 'zh' ? '上一步' : 'Prev'}
                </button>
              )}

              {stepIdx < steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    playStampSound();
                    setStepIdx((i) => i + 1);
                  }}
                  className="ink-box-interactive inline-flex items-center gap-1 rounded-lg bg-[#1C1B18] px-3.5 py-1.5 text-xs font-bold text-[#FAF6EE] cursor-pointer"
                >
                  <span>{lang === 'zh' ? '下一步' : 'Next'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    playStampSound();
                    onClose();
                  }}
                  className="ink-box-interactive inline-flex items-center gap-1.5 rounded-lg bg-[#D94322] px-4 py-1.5 text-xs font-bold text-[#FFFDF8] shadow-[2px_2px_0px_#1C1B18] cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{lang === 'zh' ? '完成体验' : 'Got it'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

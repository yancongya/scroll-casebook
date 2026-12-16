import { useEffect, useState } from 'react';
import { Check, Copy, Feather, Play, X } from 'lucide-react';
import { motion } from 'motion/react';
import { DeliveryFormat, Lang, PluginId } from '../data/casebookData';
import { getCopy } from '../data/i18n';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { PipelineBuildResult } from '../utils/pipelineBuilder';

interface TerminalModalProps {
  open: boolean;
  lang: Lang;
  pipeline: PipelineBuildResult;
  activePlugins: PluginId[];
  deliveryFormat: DeliveryFormat;
  isRunning: boolean;
  revealedLogCount: number;
  onRunPipeline: () => void;
  onClose: () => void;
}

type TerminalTab = 'cli' | 'json' | 'log';

export function TerminalModal({
  open,
  lang,
  pipeline,
  activePlugins,
  deliveryFormat,
  isRunning,
  revealedLogCount,
  onRunPipeline,
  onClose,
}: TerminalModalProps) {
  const t = getCopy(lang);
  useBodyScrollLock(open);
  const [tab, setTab] = useState<TerminalTab>('cli');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const visibleTab: TerminalTab = isRunning ? 'log' : tab;

  const activeText =
    visibleTab === 'cli'
      ? [pipeline.cliCommand, pipeline.cronCommand].filter(Boolean).join('\n\n')
      : visibleTab === 'json'
        ? pipeline.profileJson
        : pipeline.executionLog.slice(0, revealedLogCount).join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
    } catch {
      // ignore clipboard errors
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B18]/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'zh' ? '手绘 CLI 流水线输出' : 'Hand-Drawn CLI Output'}
        className="ink-box relative max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-[#FAF6EE] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-dashed border-[#1C1B18]/25 pb-3">
          <div className="flex items-center gap-2">
            <Feather className="h-4 w-4 text-[#D94322]" />
            <h2 className="text-base font-extrabold text-[#1C1B18]">
              {lang === 'zh' ? '手绘流水线 CLI 与运行墨迹' : 'Hand-Drawn Pipeline CLI & Trace'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'zh' ? '关闭弹窗' : 'Close dialog'}
            className="ink-box-interactive rounded-md bg-[#FFFDF8] p-1.5 text-[#1C1B18] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded border border-[#1C1B18]/25 bg-[#F4EEE1] p-0.5">
            {(
              [
                ['cli', t.colTerminal.tabCli],
                ['json', t.colTerminal.tabJson],
                ['log', t.colTerminal.tabLog],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  visibleTab === key
                    ? 'bg-[#1C1B18] text-[#FAF6EE]'
                    : 'text-[#5A554C] hover:text-[#1C1B18]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRunPipeline}
              className="ink-box-interactive inline-flex items-center gap-1.5 rounded bg-[#D94322] px-3 py-1.5 text-xs font-bold text-[#FFFDF8] cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>{isRunning ? t.toolbar.running : t.toolbar.runPipeline}</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="ink-box-interactive inline-flex items-center gap-1.5 rounded bg-[#FFFDF8] px-3 py-1.5 text-xs font-bold text-[#1C1B18] cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3 text-[#1D6F42]" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? t.colTerminal.copied : t.colTerminal.copyCli}</span>
            </button>
          </div>
        </div>

        <div className="relative mt-3 min-h-[200px] max-h-[340px] overflow-auto rounded-lg border-[1.5px] border-[#1C1B18]/30 bg-[#FFFDF8] p-3.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 left-7 w-px bg-[#D94322]/25"
          />
          <pre
            className={`pl-6 text-xs leading-relaxed text-[#1C1B18] font-mono ${
              visibleTab === 'log' ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
            }`}
          >
            {visibleTab === 'log'
              ? pipeline.executionLog.slice(0, revealedLogCount).map((line, i) => (
                  <motion.div
                    key={`${i}-${line.slice(0, 12)}`}
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.16 }}
                    className={
                      line.includes('[Bot.dot') ||
                      line.includes('打包器') ||
                      line.includes('bundler')
                        ? 'text-[#D94322] font-medium'
                        : 'text-[#1C1B18]'
                    }
                  >
                    {line}
                  </motion.div>
                ))
              : activeText}
          </pre>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A554C]">
          <span className="font-mono">
            {activePlugins.length === 0
              ? t.colTerminal.ticketEmpty
              : `${t.colTerminal.ticketTitle}: ${activePlugins
                  .map((id) =>
                    id === 'casebook'
                      ? `report.${deliveryFormat}`
                      : id === 'video-digest'
                        ? `lesson.${deliveryFormat === 'png' ? 'png' : deliveryFormat}`
                        : `github-daily.${deliveryFormat}`
                  )
                  .join(' · ')}`}
          </span>
        </div>
      </div>
    </div>
  );
}

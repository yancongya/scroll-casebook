import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { Lang, PERIOD_CRON_MAP, PeriodPreset } from '../data/casebookData';
import { getCopy } from '../data/i18n';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface DeployModalProps {
  open: boolean;
  lang: Lang;
  copiedPrompt: boolean;
  onCopyPrompt: () => void;
  onClose: () => void;
}

const PERIOD_ROWS: PeriodPreset[] = ['日', '周', '月', '季', '年'];

const QUICK_TRY_CLI = `python3 -m venv .venv && . .venv/bin/activate
python3 -m pip install Pillow
DEMO="$(mktemp -d)"
python3 tests/fixtures/make_period_sample.py > "$DEMO/snapshot.json"
python3 scripts/steward.py bundle "$DEMO/snapshot.json" --period 季 --on 2025-12-31 --out-dir "$DEMO/quarter"`;

export function DeployModal({
  open,
  lang,
  copiedPrompt,
  onCopyPrompt,
  onClose,
}: DeployModalProps) {
  const t = getCopy(lang);
  useBodyScrollLock(open);
  const [copiedTry, setCopiedTry] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopyTry = async () => {
    try {
      await navigator.clipboard.writeText(QUICK_TRY_CLI);
    } catch {
      // ignore clipboard errors
    }
    setCopiedTry(true);
    setTimeout(() => setCopiedTry(false), 1800);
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
        aria-label={t.deploySection.title}
        className="ink-box relative max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-[#FAF6EE] p-5 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b-[1.5px] border-dashed border-[#1C1B18]/25 pb-3.5">
          <div>
            <p className="text-[11px] font-bold tracking-wide text-[#D94322]">
              {t.deploySection.eyebrow}
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold text-[#1C1B18]">
              {t.deploySection.title}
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

        <p className="mt-3 text-xs leading-relaxed text-[#5A554C]">{t.deploySection.desc}</p>

        {/* Agent Prompt Box */}
        <div className="mt-4 rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] p-4">
          <p className="font-mono text-xs leading-relaxed text-[#1C1B18]">
            {t.deploySection.agentPrompt}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onCopyPrompt}
              className="ink-box-interactive inline-flex items-center gap-1.5 rounded-md bg-[#D94322] px-3.5 py-1.5 text-xs font-bold text-[#FFFDF8] cursor-pointer"
            >
              {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedPrompt ? t.ctaCopied : t.deploySection.copyPromptBtn}</span>
            </button>
            <a
              href="https://github.com/yancongya/scroll-casebook"
              target="_blank"
              rel="noreferrer"
              className="ink-box-interactive inline-flex items-center gap-1.5 rounded-md bg-[#FFFDF8] px-3.5 py-1.5 text-xs font-bold text-[#1C1B18]"
            >
              <span>{t.deploySection.githubLink}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] p-4 md:col-span-7 overflow-x-auto">
            <h3 className="text-xs font-bold text-[#1C1B18]">
              {t.deploySection.cronTableTitle}
            </h3>
            <table className="mt-2.5 w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#1C1B18]/25 text-[#5A554C]">
                  <th className="py-1.5 pr-2 font-semibold">
                    {lang === 'zh' ? '周期' : 'Period'}
                  </th>
                  <th className="py-1.5 pr-2 font-semibold">
                    {lang === 'zh' ? '错峰时刻' : 'Schedule'}
                  </th>
                  <th className="py-1.5 font-semibold">
                    {lang === 'zh' ? '手账看什么' : 'Focus'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-[#1C1B18]/20">
                {PERIOD_ROWS.map((p) => (
                  <tr key={p}>
                    <td className="py-2 pr-2 font-bold text-[#D94322]">{t.periods[p]}</td>
                    <td className="py-2 pr-2 font-mono text-[#1C1B18] whitespace-nowrap">
                      {lang === 'zh' ? PERIOD_CRON_MAP[p].scheduleZh : PERIOD_CRON_MAP[p].scheduleEn}
                    </td>
                    <td className="py-2 text-[#5A554C]">
                      {lang === 'zh' ? PERIOD_CRON_MAP[p].focusZh : PERIOD_CRON_MAP[p].focusEn}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border-[1.5px] border-[#1C1B18] bg-[#F4EEE1] p-4 md:col-span-5 flex flex-col justify-between">
            <div>
              <h3 className="text-xs font-bold text-[#1C1B18]">{t.deploySection.rulesTitle}</h3>
              <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-[#1C1B18]">
                {t.deploySection.rules.map((r, i) => (
                  <li key={i}>
                    <span className="font-mono font-bold text-[#D94322] mr-1">0{i + 1}.</span>
                    {r}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-3 border-t border-dashed border-[#1C1B18]/25 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#1C1B18]">
                  {t.deploySection.quickTryTitle}
                </span>
                <button
                  type="button"
                  onClick={handleCopyTry}
                  className="inline-flex items-center gap-1 rounded border border-[#1C1B18] bg-[#FFFDF8] px-2 py-0.5 text-[10px] font-semibold text-[#1C1B18] cursor-pointer"
                >
                  {copiedTry ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedTry ? t.colTerminal.copied : t.colTerminal.copyCli}</span>
                </button>
              </div>
              <pre className="mt-2 overflow-x-auto rounded border border-[#1C1B18]/20 bg-[#FFFDF8] p-2 text-[10.5px] font-mono text-[#1C1B18]">
                {QUICK_TRY_CLI}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

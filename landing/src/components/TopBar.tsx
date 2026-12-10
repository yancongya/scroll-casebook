import { Check, Copy, HelpCircle, Languages, RotateCcw } from 'lucide-react';
import { Lang } from '../data/casebookData';
import { getCopy } from '../data/i18n';

interface TopBarProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  speedMode: '1x' | '60x';
  onChangeSpeedMode: (mode: '1x' | '60x') => void;
  onReset: () => void;
  copiedPrompt: boolean;
  onCopyPrompt: () => void;
  onOpenTutorial: () => void;
  onCloseModals: () => void;
}

export function TopBar({
  lang,
  onChangeLang,
  speedMode,
  onChangeSpeedMode,
  onReset,
  copiedPrompt,
  onCopyPrompt,
  onOpenTutorial,
  onCloseModals,
}: TopBarProps) {
  const t = getCopy(lang);

  return (
    <header data-landing-nav className="sticky top-0 z-40 border-b border-[#1C1B18]/20 bg-[#FAF6EE]">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
        {/* Left: Unified Brand & Workbench Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCloseModals}
            className="text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322]"
          >
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[#1C1B18] whitespace-nowrap shrink-0">
              {t.brand}
            </h1>
          </button>
          <span aria-hidden="true" className="hidden xl:inline-block h-4 w-px bg-[#1C1B18]/20" />
          <span className="hidden xl:block truncate text-xs font-medium text-[#5A554C]">
            {t.heroTitle}
          </span>
        </div>

        {/* Right: Unified Workbench Controls + Primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Language switch"
            className="hidden sm:inline-flex ink-box-sm items-center rounded-md bg-[#FFFDF8] p-0.5"
          >
            <Languages className="ml-1.5 mr-1 h-3.5 w-3.5 text-[#5A554C]" />
            <button
              type="button"
              onClick={() => onChangeLang('zh')}
              className={`rounded px-2 py-0.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'zh'
                  ? 'bg-[#1C1B18] text-[#FAF6EE]'
                  : 'text-[#5A554C] hover:text-[#1C1B18]'
              }`}
            >
              中文
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`rounded px-2 py-0.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'en'
                  ? 'bg-[#1C1B18] text-[#FAF6EE]'
                  : 'text-[#5A554C] hover:text-[#1C1B18]'
              }`}
            >
              EN
            </button>
          </div>

          <div
            role="group"
            aria-label="24h simulation speed"
            className="hidden lg:inline-flex ink-box-sm items-center rounded-md bg-[#FFFDF8] p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeSpeedMode('1x')}
              className={`rounded px-2 py-0.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                speedMode === '1x'
                  ? 'bg-[#1C1B18] text-[#FAF6EE]'
                  : 'text-[#5A554C] hover:text-[#1C1B18]'
              }`}
            >
              {t.toolbar.speed1x}
            </button>
            <button
              type="button"
              onClick={() => onChangeSpeedMode('60x')}
              className={`rounded px-2 py-0.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                speedMode === '60x'
                  ? 'bg-[#D94322] text-[#FFFDF8]'
                  : 'text-[#5A554C] hover:text-[#1C1B18]'
              }`}
            >
              {t.toolbar.speed60x}
            </button>
          </div>

          <button
            type="button"
            onClick={onReset}
            className="hidden lg:inline-flex ink-box-interactive items-center gap-1 rounded-md bg-[#FFFDF8] px-2.5 py-1 text-xs font-semibold text-[#1C1B18] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.toolbar.reset}</span>
          </button>

          <button
            type="button"
            onClick={onOpenTutorial}
            aria-label={lang === 'zh' ? '打开架构导览' : 'Open architecture guide'}
            title={lang === 'zh' ? '架构导览' : 'Architecture guide'}
            className="ink-box-interactive inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#FFFDF8] text-[#1C1B18] hover:border-[#D94322] hover:text-[#D94322] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322]"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onCopyPrompt}
            className="ink-box-interactive inline-flex items-center gap-2 rounded-md bg-[#1C1B18] px-3.5 py-1.5 text-xs font-semibold text-[#FAF6EE] hover:bg-[#D94322] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322]"
          >
            {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedPrompt ? t.ctaCopied : t.ctaCopyAgent}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

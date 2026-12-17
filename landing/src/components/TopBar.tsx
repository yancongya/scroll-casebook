import { Check, Copy, Github, HelpCircle, Languages, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { Lang } from '../data/casebookData';
import { getCopy } from '../data/i18n';

const REPO_URL = 'https://github.com/yancongya/scroll-casebook';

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
  soundMuted: boolean;
  onToggleSound: () => void;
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
  soundMuted,
  onToggleSound,
}: TopBarProps) {
  const t = getCopy(lang);

  return (
    <header data-landing-nav className="sticky top-0 z-40 border-b border-[#1C1B18]/20 bg-[#FAF6EE]">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6">
        {/* Left: Unified Brand & Workbench Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onCloseModals}
            className="min-w-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322]"
          >
            <h1 className="truncate text-sm sm:text-base font-extrabold tracking-tight text-[#1C1B18]">
              <span className="sm:hidden">{t.brandShort}</span>
              <span className="hidden sm:inline">{t.brand}</span>
            </h1>
          </button>
          <span aria-hidden="true" className="hidden xl:inline-block h-4 w-px bg-[#1C1B18]/20" />
          <span className="hidden xl:block truncate text-xs font-medium text-[#5A554C]">
            {t.heroTitle}
          </span>
        </div>

        {/* Right: Unified Workbench Controls + Primary CTA */}
        <div className="flex items-center gap-1.5 shrink-0 sm:gap-2">
          <a
            href="#wechat-plugin"
            onClick={onCloseModals}
            className="inline-flex min-h-7 items-center rounded-md border border-[#2C6955] bg-[#E4EFE1] px-1.5 text-[11px] font-bold text-[#174D42] focus-visible:outline-2 focus-visible:outline-offset-2"
            aria-label={lang === 'zh' ? '第四个插件：微信总结' : 'Plugin 04: WeChat recap'}
          >
            <span aria-hidden="true">04</span><span className="ml-1 hidden sm:inline">{lang === 'zh' ? '微信' : 'WeChat'}</span>
          </a>
          <div
            role="group"
            aria-label="Language switch"
            className="inline-flex ink-box-sm items-center rounded-md bg-[#FFFDF8] p-0.5"
          >
            <Languages className="ml-1.5 mr-1 hidden h-3.5 w-3.5 text-[#5A554C] sm:block" />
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
            className="inline-flex ink-box-sm items-center rounded-md bg-[#FFFDF8] p-0.5"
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
              <span className="sm:hidden">{t.toolbar.speed1xShort}</span>
              <span className="hidden sm:inline">{t.toolbar.speed1x}</span>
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
              <span className="sm:hidden">{t.toolbar.speed60xShort}</span>
              <span className="hidden sm:inline">{t.toolbar.speed60x}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onReset}
            aria-label={t.toolbar.reset}
            title={t.toolbar.reset}
            className="inline-flex ink-box-interactive items-center gap-1 rounded-md bg-[#FFFDF8] px-2 py-1 text-xs font-semibold text-[#1C1B18] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.toolbar.reset}</span>
            <span className="sm:hidden max-[369px]:hidden">{t.toolbar.resetShort}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundMuted}
            aria-label={soundMuted ? t.toolbar.soundOff : t.toolbar.soundOn}
            title={soundMuted ? t.toolbar.soundOff : t.toolbar.soundOn}
            className={`ink-box-interactive hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#FFFDF8] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322] ${
              soundMuted
                ? 'text-[#8C8578] hover:border-[#1C1B18] hover:text-[#1C1B18]'
                : 'text-[#1C1B18] hover:border-[#D94322] hover:text-[#D94322]'
            }`}
          >
            {soundMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={t.toolbar.github}
            title={t.toolbar.github}
            className="ink-box-interactive hidden h-8 w-8 items-center justify-center rounded-md bg-[#FFFDF8] text-[#1C1B18] hover:border-[#D94322] hover:text-[#D94322] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322] sm:inline-flex"
          >
            <Github className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={onOpenTutorial}
            aria-label={t.toolbar.guide}
            title={t.toolbar.guide}
            className="ink-box-interactive hidden h-8 w-8 items-center justify-center rounded-md bg-[#FFFDF8] text-[#1C1B18] hover:border-[#D94322] hover:text-[#D94322] shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322] sm:inline-flex"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onCopyPrompt}
            aria-label={copiedPrompt ? t.ctaCopied : t.ctaCopyAgent}
            className="ink-box-interactive inline-flex items-center gap-2 rounded-md bg-[#1C1B18] px-3.5 py-1.5 max-[369px]:px-2 text-xs font-semibold text-[#FAF6EE] hover:bg-[#D94322] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322]"
          >
            {copiedPrompt ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">
              {copiedPrompt ? t.ctaCopied : t.ctaCopyAgent}
            </span>
            <span className="sm:hidden max-[369px]:hidden">{copiedPrompt ? t.ctaCopiedShort : t.ctaCopyShort}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

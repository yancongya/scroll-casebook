import { CSSProperties, FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Loader2, Play, RefreshCw, RotateCcw, Terminal } from 'lucide-react';
import { Lang } from '../data/casebookData';
import {
  AGENT_ADAPTERS,
  AGENT_SCENARIO_PRESETS,
  AgentId,
  AgentScenarioPreset,
  AgentTaskPhase,
  getAgentAdapter,
} from '../utils/agentPipeline';
import { AgentCharacterSvg } from './AgentCharacterSvg';
import {
  installAudioGestureUnlock,
  playIntroLeadSound,
  playIntroPopSound,
  playIntroSloganChime,
} from '../utils/soundFx';

const LEAD_BOT_INDEX = 2;
const WING_ORDER_DELAYS: Record<number, number> = {
  1: 40,
  3: 110,
  0: 180,
  4: 250,
};

interface AgentPipelineBarProps {
  lang: Lang;
  agentId: AgentId;
  customAgentName: string;
  promptText: string;
  taskPhase: AgentTaskPhase;
  installReady: boolean;
  introActive: boolean;
  slogan?: ReactNode;
  statusMessage: string;
  compiledCli: string;
  onSelectAgent: (id: AgentId) => void;
  onChangeCustomName: (name: string) => void;
  onChangePrompt: (text: string) => void;
  onSimulateInstall: (overridePrompt?: string) => void;
  onInstallPlugins?: () => void;
  onDispatchPrompt: (overridePrompt?: string) => void;
  onRandomizePrompt: () => void;
  onIntroSettled?: () => void;
  onClearStatus: () => void;
}

export function AgentPipelineBar({
  lang,
  agentId,
  customAgentName,
  promptText,
  taskPhase,
  installReady,
  introActive,
  slogan,
  statusMessage,
  compiledCli,
  onSelectAgent,
  onChangeCustomName,
  onChangePrompt,
  onSimulateInstall,
  onInstallPlugins,
  onDispatchPrompt,
  onRandomizePrompt,
  onIntroSettled,
  onClearStatus,
}: AgentPipelineBarProps) {
  const [lineupReady, setLineupReady] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
  const onIntroSettledRef = useRef(onIntroSettled);
  onIntroSettledRef.current = onIntroSettled;

  useEffect(() => {
    installAudioGestureUnlock();
    if (!introActive) {
      setLineupReady(true);
      return;
    }
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timers: number[] = [];
    const clearTimers = () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers = [];
    };
    const play = () => {
      clearTimers();
      if (motion.matches) {
        setLineupReady(true);
        timers.push(window.setTimeout(() => onIntroSettledRef.current?.(), 140));
        return;
      }
      setLineupReady(false);
      // Opening audio cues synchronized with centered lead bot, teammate hops, and slogan cel reveal
      timers.push(window.setTimeout(() => playIntroLeadSound(), 40));
      // Let center robot play its centered & enlarged loading animation (~1250ms),
      // then welcome teammates and adaptively shrink into lineup.
      timers.push(
        window.setTimeout(() => {
          setLineupReady(true);
          Object.entries(WING_ORDER_DELAYS).forEach(([slot, delayMs]) => {
            timers.push(window.setTimeout(() => playIntroPopSound(Number(slot)), delayMs));
          });
          timers.push(window.setTimeout(() => playIntroSloganChime(), 620));
          // Fire onIntroSettled right after slogan cel + speech-bubble strip finish settling
          timers.push(window.setTimeout(() => onIntroSettledRef.current?.(), 1040));
        }, 1250)
      );
    };
    play();
    motion.addEventListener('change', play);
    return () => {
      clearTimers();
      motion.removeEventListener('change', play);
    };
  }, [introActive]);

  const showLineup = !introActive || lineupReady;
  const activeIndex = Math.max(
    0,
    AGENT_ADAPTERS.findIndex((a) => a.id === agentId)
  );
  const activeAdapter = getAgentAdapter(agentId);
  const isBusy = taskPhase === 'preparing' || taskPhase === 'installing' || taskPhase === 'dispatching' || taskPhase === 'running';

  const activeDisplayName =
    agentId === 'custom' && customAgentName.trim()
      ? customAgentName.trim()
      : lang === 'zh'
        ? activeAdapter.labelZh
        : activeAdapter.labelEn;

  const pointerLeftPercent = activeIndex * 20 + 10;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isBusy || !installReady) return;
    onDispatchPrompt();
  };

  const handleTriggerPreset = (preset: AgentScenarioPreset) => {
    if (isBusy || (!installReady && preset.intent !== 'install')) return;
    const text = lang === 'zh' ? preset.promptZh : preset.promptEn;
    onChangePrompt(text);
    if (preset.intent === 'install') {
      onSimulateInstall(text);
    } else {
      onDispatchPrompt(text);
    }
  };

  return (
    <section
      data-agent-bar
      data-landing-lineup-ready={showLineup}
      data-landing-intro={introActive ? 'true' : 'false'}
      aria-label={lang === 'zh' ? 'Agent 角色驱动舞台' : 'Agent Character Stage'}
      className="relative flex flex-col items-center bg-transparent"
    >
      {/* Open-Paper Character Lineup (No enclosing panel card!) */}
      <div
        role="group"
        data-landing-lineup
        aria-label={lang === 'zh' ? '选择任意 CLI 或云端 Agent 角色' : 'Select CLI or Cloud Agent Character'}
        className={`grid w-full grid-cols-3 sm:grid-cols-5 items-end justify-items-center gap-1 sm:gap-2 pb-1.5 border-b border-dashed transition-colors duration-300 ${
          showLineup ? 'border-[#1C1B18]/25' : 'border-transparent'
        }`}
      >
        {AGENT_ADAPTERS.map((ag, i) => {
          const selected = agentId === ag.id;
          const isLead = i === LEAD_BOT_INDEX;
          const isLeadLoading = isLead && !showLineup;
          const wingDelayMs = WING_ORDER_DELAYS[i] ?? 120;
          const plateDelayMs = 460 + Math.abs(i - LEAD_BOT_INDEX) * 65;
          return (
            <div
              key={ag.id}
              data-landing-bot
              data-landing-lead={isLead ? '' : undefined}
              inert={!showLineup && !isLead}
              style={{
                '--wing-delay': `${wingDelayMs}ms`,
                '--plate-delay': `${plateDelayMs}ms`,
              } as CSSProperties}
              className="relative flex w-full min-w-0 flex-col items-center"
            >
            <button
              type="button"
              data-agent-option={ag.id}
              data-agent-active={selected ? 'true' : 'false'}
              aria-pressed={selected}
              onClick={() => onSelectAgent(ag.id)}
              className={`group relative flex flex-col items-center px-1.5 pt-0.5 pb-1 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D94322] rounded-lg ${
                isLeadLoading
                  ? 'opacity-100'
                  : selected
                    ? '-translate-y-1 scale-[1.03] opacity-100'
                    : 'opacity-78 hover:opacity-100 hover:-translate-y-1'
              }`}
            >
              {/* Hand-drawn Character Mascot Figure */}
              <div data-landing-bob><div data-landing-figure><AgentCharacterSvg
                agentId={ag.id}
                selected={selected}
                loading={isLeadLoading}
                phase={taskPhase}
                customName={ag.id === 'custom' ? customAgentName : undefined}
              /></div></div>
              {isLead && !showLineup && (
                <div data-landing-loader aria-hidden="true" className="mt-2 flex items-center gap-2">
                  <span className="landing-loader-dot" style={{ animationDelay: '0ms' }} />
                  <span className="landing-loader-dot" style={{ animationDelay: '160ms' }} />
                  <span className="landing-loader-dot" style={{ animationDelay: '320ms' }} />
                </div>
              )}

              <div data-landing-bot-label className="mt-0.5 flex min-w-0 flex-col items-center rounded-sm bg-[#FFFDF8]/85 px-1.5 py-0.5">
              <span
                style={selected ? { color: ag.color } : undefined}
                className={`mt-0.5 text-[11px] leading-none whitespace-nowrap transition-colors ${
                  selected
                    ? 'font-extrabold underline decoration-2 underline-offset-4'
                    : 'font-bold text-[#1C1B18]/80 group-hover:text-[#1C1B18]'
                }`}
              >
                {ag.id === 'custom' && !selected && customAgentName.trim()
                  ? customAgentName.trim()
                  : lang === 'zh'
                    ? ag.labelZh
                    : ag.labelEn}
              </span>

              {/* Quiet 1-line role descriptor OR inline editable badge for custom Agent */}
              {!(ag.id === 'custom' && selected) && (
                <span className="mt-1 hidden sm:block text-[9.5px] leading-none text-[#8C8578] whitespace-nowrap">
                  {lang === 'zh' ? ag.roleTagZh : ag.roleTagEn}
                </span>
              )}
              </div>
            </button>
            {ag.id === 'custom' && selected && (
                <input
                  type="text"
                  value={customAgentName}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onChangeCustomName(e.target.value)}
                  aria-label={lang === 'zh' ? '自定义 Agent 名称' : 'Custom Agent Name'}
                  placeholder={lang === 'zh' ? 'OpenClaw' : 'OpenClaw'}
                  className="mt-1 w-20 border-b border-dashed border-[#B45309] bg-transparent text-center font-mono text-[9.5px] font-bold leading-none text-[#B45309] focus:border-solid focus:outline-none"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Opening Slogan positioned between the bots and the centered command strip; collapses smoothly on Start */}
      {slogan}

      {/* Comic Speech-Bubble Command Strip with Dynamic Pointer Aimed at Selected Character */}
      <div
        data-agent-speech-hub
        className="relative mt-2.5 w-full max-w-[690px]"
      >
        {/* Dynamic Speech Bubble Upward Pointer aiming at active character (fades in once moved under bots) */}
        <div
          aria-hidden="true"
          data-speech-pointer
          style={{ left: `${pointerLeftPercent}%`, transform: 'translateX(-50%)' }}
          className="hidden sm:block pointer-events-none absolute -top-[9px] z-10 h-0 w-0 transition-[left,opacity] duration-200 ease-out border-x-[8px] border-x-transparent border-b-[9px] border-b-[#1C1B18]"
        >
          <span className="absolute -left-[6.5px] top-[2px] h-0 w-0 border-x-[6.5px] border-x-transparent border-b-[8px] border-b-[#FFFDF8]" />
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 rounded-xl border-[1.5px] border-[#1C1B18] bg-[#FFFDF8]/95 px-2.5 py-1.5 shadow-[2.5px_2.5px_0px_#1C1B18]"
        >
          <div className="relative flex-1 min-w-[200px]">
            <Terminal
              style={{ color: activeAdapter.color }}
              className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            />
            <input
              type="text"
              data-agent-prompt-input
              value={promptText}
              title={promptText || undefined}
              onChange={(e) => onChangePrompt(e.target.value)}
              aria-label={
                lang === 'zh' ? '输入自然语言需求或安装指令' : 'Enter Agent prompt or install command'
              }
              placeholder={
                lang === 'zh'
                  ? `对 ${activeDisplayName} 提需求（如：每天 08:30 出 B 站季报 PNG 并 24h 托管）`
                  : `Prompt ${activeDisplayName} (e.g. Daily 08:30 quarterly PNG via 24h Cron)...`
              }
              className="w-full rounded-md bg-transparent py-1 pl-7 pr-2 text-xs text-[#1C1B18] placeholder:text-[#8C8578] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {installReady ? (
              <>
                <button
                  type="button"
                  aria-label={lang === 'zh' ? '随机刷新提示词' : 'Randomize prompt'}
                  disabled={isBusy}
                  onClick={onRandomizePrompt}
                  title={lang === 'zh' ? '随机刷新输入框提示词' : 'Randomize input prompt'}
                  className="inline-flex items-center justify-center rounded-md border border-[#1C1B18]/45 bg-[#FAF6EE] p-1.5 text-[#1C1B18] transition-colors hover:border-[#D94322] hover:text-[#D94322] disabled:opacity-55 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>

                <button
                  type="submit"
                  data-agent-run-btn
                  disabled={isBusy}
                  style={{ backgroundColor: isBusy ? '#6D665A' : activeAdapter.color }}
                  className="inline-flex items-center gap-1 rounded-md border-[1.5px] border-[#1C1B18] px-2.5 py-1.5 text-[11px] font-bold text-[#FFFDF8] shadow-[1.5px_1.5px_0px_#1C1B18] transition-transform active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-65 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {taskPhase === 'dispatching' || taskPhase === 'running' ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Play className="h-3 w-3 fill-current" />
                  )}
                  <span>
                    {taskPhase === 'dispatching'
                      ? lang === 'zh'
                        ? '下发…'
                        : 'Dispatching…'
                      : taskPhase === 'running'
                        ? lang === 'zh'
                          ? '执行中…'
                          : 'Running…'
                        : lang === 'zh'
                          ? '开始任务'
                          : 'Run Task'}
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                data-agent-install-btn
                disabled={isBusy}
                onClick={() => {
                  if (taskPhase === 'scaffolds-ready' && onInstallPlugins) {
                    onInstallPlugins();
                  } else {
                    onSimulateInstall();
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[#1C1B18]/45 bg-[#FAF6EE] px-2.5 py-1.5 text-[11px] font-bold text-[#1C1B18] transition-colors hover:border-[#B45309] hover:text-[#B45309] disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {taskPhase === 'preparing' || taskPhase === 'installing' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B45309]" />
                ) : (
                  <Download className="h-3 w-3" />
                )}
                <span>
                  {taskPhase === 'preparing' || taskPhase === 'installing'
                    ? lang === 'zh'
                      ? '安装中…'
                      : 'Installing…'
                    : taskPhase === 'scaffolds-ready'
                      ? lang === 'zh'
                        ? '安装插件'
                        : 'Install Plugins'
                      : lang === 'zh'
                        ? '开始安装'
                        : 'Start Install'}
                </span>
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Unboxed Paper Margin Annotations: Interactive Scenario Links OR Compiled CLI Feedback */}
      <div data-landing-scenarios className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-[#5A554C]">
        {taskPhase === 'idle' ? (
          <>
            <span className="text-[#8C8578] font-medium">
              {lang === 'zh' ? '交互示例:' : 'Try:'}
            </span>
            {AGENT_SCENARIO_PRESETS.map((sc, i) => (
              <span key={sc.id} className="inline-flex items-center gap-2">
                {i > 0 && (
                  <span aria-hidden="true" className="text-[#8C8578]/60">
                    ·
                  </span>
                )}
                <button
                  type="button"
                  data-agent-scenario={sc.id}
                  disabled={isBusy || (!installReady && sc.intent !== 'install')}
                  onClick={() => handleTriggerPreset(sc)}
                  className="font-semibold text-[#1C1B18]/85 underline decoration-dashed decoration-[#1C1B18]/35 underline-offset-4 transition-colors hover:text-[#D94322] hover:decoration-[#D94322] whitespace-nowrap cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {lang === 'zh' ? sc.labelZh : sc.labelEn}
                </button>
              </span>
            ))}
            <span aria-hidden="true" className="hidden md:inline text-[#8C8578]/60">
              ·
            </span>
            <span className="hidden md:inline text-[10.5px] text-[#8C8578]">
              {lang === 'zh' ? '任意 Agent 接入同一纯 CLI 底座' : 'Any Agent plugs into the same pure CLI core'}
            </span>
          </>
        ) : (
          <div className="flex flex-wrap md:flex-nowrap items-center justify-center gap-2 max-w-[860px]">
            {taskPhase === 'done' || taskPhase === 'scaffolds-ready' ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[#1D6F42] shrink-0" />
            ) : (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94322] shrink-0" />
            )}
            <span role="status" className="font-bold text-[#1C1B18] truncate max-w-[460px]">{statusMessage}</span>
            {compiledCli && (
              <code title={lang === 'zh' ? '模拟命令，仅展示' : 'Illustrative command, not executed'} className="hidden lg:inline-block truncate max-w-[220px] rounded bg-[#EFE9DA]/85 px-1.5 py-0.5 font-mono text-[10px] text-[#5A554C]">
                $ {compiledCli}
              </code>
            )}
            {!isBusy && (
              <button
                type="button"
                onClick={onClearStatus}
                className="inline-flex min-h-[26px] items-center gap-1 px-1 font-semibold text-[#D94322] underline underline-offset-2 hover:text-[#1C1B18] whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{lang === 'zh' ? '重置' : 'Reset'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

import { useEffect, useMemo, useState } from 'react';
import {
  CustomSkillConfig,
  Lang,
  PeriodPreset,
  PluginId,
  ScaffoldModuleId,
  ScaffoldOptions,
  VideoPreset,
} from './data/casebookData';
import { getCopy } from './data/i18n';
import { buildPipelineOutput } from './utils/pipelineBuilder';
import { playPlugSound, playStampSound, playUnplugSound, setSoundMuted as applySoundMuted } from './utils/soundFx';
import { TopBar } from './components/TopBar';
import { SkyBackdrop } from './components/SkyBackdrop';
import { WorkbenchHero } from './components/WorkbenchHero';
import { PluginDetailModal } from './components/PluginDetailModal';
import { ScaffoldModal } from './components/ScaffoldModal';
import { DeployModal } from './components/DeployModal';
import { TerminalModal } from './components/TerminalModal';

const DEFAULT_PLUGINS: PluginId[] = [];
const DEFAULT_SCAFFOLD: ScaffoldOptions = {
  stateIsolation: true,
  cronHosted: true,
  agentEditorial: true,
  deliveryFormat: 'png',
};
const DEFAULT_CUSTOM_SKILL: CustomSkillConfig = {
  skillName: 'rss-digest',
  cronExpr: '15 9 * * *',
  sourceType: 'rss',
};
const LANG_KEY = 'scroll-casebook:lang-v1';
const SOUND_KEY = 'scroll-casebook:sound-muted-v1';

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_KEY);
      if (saved === 'zh' || saved === 'en') return saved;
    } catch {
      // Ignore storage access errors (private mode / disabled cookies)
    }
    return 'zh';
  });
  const [soundMuted, setSoundMuted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SOUND_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [activePlugins, setActivePlugins] = useState<PluginId[]>(DEFAULT_PLUGINS);
  const [casebookPeriod, setCasebookPeriod] = useState<PeriodPreset>('季');
  const [videoPreset, setVideoPreset] = useState<VideoPreset>('timeline');
  const [scaffold, setScaffold] = useState<ScaffoldOptions>(DEFAULT_SCAFFOLD);
  const [customSkill, setCustomSkill] = useState<CustomSkillConfig>(DEFAULT_CUSTOM_SKILL);

  const [speedMode, setSpeedMode] = useState<'1x' | '60x'>('60x');
  const [simulatedMinutes, setSimulatedMinutes] = useState<number>(8 * 60 + 30);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  // Sky stays hidden through the intro + assembly flow; a finished install fades it in.
  const [skyRevealed, setSkyRevealed] = useState<boolean>(false);
  const [revealedLogCount, setRevealedLogCount] = useState<number>(8);
  const [pulseNonce, setPulseNonce] = useState<number>(0);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  const [modalPluginId, setModalPluginId] = useState<PluginId | null>(null);
  const [scaffoldModalId, setScaffoldModalId] = useState<ScaffoldModuleId | null>(null);
  const [deployModalOpen, setDeployModalOpen] = useState<boolean>(false);
  const [terminalModalOpen, setTerminalModalOpen] = useState<boolean>(false);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(false);
  const [toasts, setToasts] = useState<{ id: string; title: string; desc: string; color?: string }[]>([]);

  const addToast = (title: string, desc: string, color = '#D94322') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev.slice(-2), { id, title, desc, color }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  };

  const pipeline = useMemo(
    () =>
      buildPipelineOutput({
        activePlugins,
        casebookPeriod,
        videoPreset,
        scaffold,
        customSkill,
        lang,
      }),
    [activePlugins, casebookPeriod, videoPreset, scaffold, customSkill, lang]
  );

  // Persist language & sound preference so a refresh keeps the reader's setup
  useEffect(() => {
    try {
      window.localStorage.setItem(LANG_KEY, lang);
      document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
      document.title = getCopy(lang).metaTitle;
    } catch {
      // Ignore storage access errors
    }
  }, [lang]);

  useEffect(() => {
    applySoundMuted(soundMuted);
    try {
      window.localStorage.setItem(SOUND_KEY, soundMuted ? '1' : '0');
    } catch {
      // Ignore storage access errors
    }
  }, [soundMuted]);

  // 24h Bot.dot simulated clock timer
  useEffect(() => {
    const intervalMs = speedMode === '60x' ? 180 : 4000;
    const stepMinutes = speedMode === '60x' ? 12 : 1;
    const timer = window.setInterval(() => {
      setSimulatedMinutes((prev) => (prev + stepMinutes) % 1440);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [speedMode]);

  // Animated ink log playback when clicking "Run Sketch Demo" inside TerminalModal
  useEffect(() => {
    if (!isRunning) return;
    setRevealedLogCount(1);
    const total = pipeline.executionLog.length;
    let current = 1;
    const timer = window.setInterval(() => {
      current += 1;
      setRevealedLogCount(current);
      if (current >= total) {
        window.clearInterval(timer);
        window.setTimeout(() => setIsRunning(false), 600);
      }
    }, 360);
    return () => window.clearInterval(timer);
  }, [isRunning, pipeline.executionLog.length]);

  const bumpPulse = () => setPulseNonce((n) => n + 1);

  const handleSetPlugins = (next: PluginId[]) => {
    const added = next.some((id) => !activePlugins.includes(id));
    const removed = activePlugins.some((id) => !next.includes(id));
    if (added) {
      playPlugSound();
    } else if (removed) {
      playUnplugSound();
    }
    setActivePlugins(next);
    bumpPulse();
  };

  const handleTogglePlugin = (id: PluginId) => {
    const currentlyMounted = activePlugins.includes(id);
    if (currentlyMounted) {
      playUnplugSound();
    } else {
      playPlugSound();
    }
    const next = currentlyMounted
      ? activePlugins.filter((item) => item !== id)
      : [...activePlugins, id];
    setActivePlugins(next);
    bumpPulse();

    const pluginName =
      id === 'casebook'
        ? lang === 'zh'
          ? '刷案簿 · 日报'
          : 'Scroll Casebook'
        : lang === 'zh'
          ? '视频总结 · 研读'
          : 'Video Digest';
    const accentColor = id === 'casebook' ? '#D94322' : '#235789';
    if (currentlyMounted) {
      addToast(
        lang === 'zh' ? `插件热拔出 · ${pluginName}` : `Unplugged · ${pluginName}`,
        lang === 'zh' ? '已从机械核心卸载，共有脚手架保持运行' : 'Ejected from core; shared scaffold stays active',
        accentColor
      );
    } else {
      addToast(
        lang === 'zh' ? `插件热插拔 · ${pluginName}已接入` : `Hot-Plugged · ${pluginName}`,
        lang === 'zh' ? '已接入 Skills 机械核心，CLI 管线已同步' : 'Docked into Skills core & CLI pipeline synced',
        accentColor
      );
    }
  };

  const handleChangePeriod = (period: PeriodPreset) => {
    playStampSound();
    setCasebookPeriod(period);
    setActivePlugins((prev) => (prev.includes('casebook') ? prev : [...prev, 'casebook']));
    bumpPulse();
    addToast(
      lang === 'zh' ? `周期印章 · 已切至「${period}报」` : `Period Stamp · ${period}`,
      lang === 'zh' ? '刷案簿 CLI 参数与预计产物小票已更新' : 'Casebook CLI flags & projected bundle updated',
      '#D94322'
    );
  };

  const handleChangeVideoPreset = (preset: VideoPreset) => {
    playStampSound();
    setVideoPreset(preset);
    setActivePlugins((prev) => (prev.includes('video-digest') ? prev : [...prev, 'video-digest']));
    bumpPulse();
    const presetLabel = getCopy(lang).colPlugins.videoPresets[preset];
    addToast(
      lang === 'zh' ? `研读预设 · 已切至「${presetLabel}」` : `Video Preset · ${presetLabel}`,
      lang === 'zh'
        ? preset === 'blender'
          ? '已激活本地 Blender + Goal 闭环复刻参数'
          : '视频拆解模板与 CLI 命令已同步切换'
        : 'Video digest pipeline & CLI flags synced',
      '#235789'
    );
  };

  const handleChangeScaffold = (next: ScaffoldOptions) => {
    playStampSound();
    setScaffold(next);
    bumpPulse();
    addToast(
      lang === 'zh' ? '共有脚手架配置已更新' : 'Shared Scaffold Updated',
      lang === 'zh'
        ? `当前交付格式：${next.deliveryFormat.toUpperCase()}`
        : `Delivery format: ${next.deliveryFormat.toUpperCase()}`,
      '#1D6F42'
    );
  };

  const handleRunPipeline = () => {
    bumpPulse();
    setIsRunning(true);
  };

  const handleReset = () => {
    playStampSound();
    setActivePlugins(DEFAULT_PLUGINS);
    setCasebookPeriod('季');
    setVideoPreset('timeline');
    setScaffold(DEFAULT_SCAFFOLD);
    setCustomSkill(DEFAULT_CUSTOM_SKILL);
    setSpeedMode('60x');
    setSimulatedMinutes(8 * 60 + 30);
    setIsRunning(false);
    setSkyRevealed(false);
    setRevealedLogCount(8);
    setTutorialOpen(false);
    setResetSignal((n) => n + 1);
    bumpPulse();
    addToast(
      lang === 'zh' ? '工作台插槽已重置' : 'Workbench Sockets Reset',
      lang === 'zh' ? '已恢复初始待命状态并清空挂载插件' : 'Restored standby state & cleared mounted plugins',
      '#1C1B18'
    );
  };

  const handleCopyPrompt = async () => {
    const promptText = getCopy(lang).deploySection.agentPrompt;
    try {
      await navigator.clipboard.writeText(promptText);
    } catch {
      // ignore clipboard errors
    }
    setCopiedPrompt(true);
    addToast(
      lang === 'zh' ? '已复制 Agent 接入指令' : 'Agent Prompt Copied',
      lang === 'zh' ? '可直接发送给 Dot、Codex 或云端 Agent' : 'Ready to paste into Dot, Codex, or any cloud agent',
      '#1D6F42'
    );
    window.setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handleOpenPluginModal = (id: PluginId) => {
    setScaffoldModalId(null);
    setDeployModalOpen(false);
    setTerminalModalOpen(false);
    setTutorialOpen(false);
    setModalPluginId(id);
  };

  const handleOpenScaffoldModal = (id: ScaffoldModuleId) => {
    setModalPluginId(null);
    setDeployModalOpen(false);
    setTerminalModalOpen(false);
    setTutorialOpen(false);
    setScaffoldModalId(id);
  };

  const handleOpenDeployModal = () => {
    setModalPluginId(null);
    setScaffoldModalId(null);
    setTerminalModalOpen(false);
    setTutorialOpen(false);
    setDeployModalOpen(true);
  };

  const handleOpenTerminalModal = () => {
    setModalPluginId(null);
    setScaffoldModalId(null);
    setDeployModalOpen(false);
    setTutorialOpen(false);
    setTerminalModalOpen(true);
  };

  const handleOpenTutorial = () => {
    playStampSound();
    setModalPluginId(null);
    setScaffoldModalId(null);
    setDeployModalOpen(false);
    setTerminalModalOpen(false);
    setTutorialOpen(true);
  };

  const handleCloseModals = () => {
    setModalPluginId(null);
    setScaffoldModalId(null);
    setDeployModalOpen(false);
    setTerminalModalOpen(false);
    setTutorialOpen(false);
  };

  return (
    <div className="relative min-h-screen bg-[#FAF6EE] text-[#1C1B18]">
      <SkyBackdrop simulatedMinutes={simulatedMinutes} active={skyRevealed} />
      <TopBar
        lang={lang}
        onChangeLang={setLang}
        speedMode={speedMode}
        onChangeSpeedMode={setSpeedMode}
        onReset={handleReset}
        copiedPrompt={copiedPrompt}
        onCopyPrompt={handleCopyPrompt}
        onOpenTutorial={handleOpenTutorial}
        onCloseModals={handleCloseModals}
        soundMuted={soundMuted}
        onToggleSound={() => setSoundMuted((prev) => !prev)}
      />
      <main className="relative z-10">
        <WorkbenchHero
          lang={lang}
          onChangeLang={setLang}
          activePlugins={activePlugins}
          onSetPlugins={handleSetPlugins}
          onTogglePlugin={handleTogglePlugin}
          onOpenPluginModal={handleOpenPluginModal}
          onOpenScaffoldModal={handleOpenScaffoldModal}
          onOpenTerminalModal={handleOpenTerminalModal}
          onOpenDeployModal={handleOpenDeployModal}
          casebookPeriod={casebookPeriod}
          onChangePeriod={handleChangePeriod}
          videoPreset={videoPreset}
          onChangeVideoPreset={handleChangeVideoPreset}
          scaffold={scaffold}
          onChangeScaffold={handleChangeScaffold}
          speedMode={speedMode}
          onChangeSpeedMode={setSpeedMode}
          simulatedMinutes={simulatedMinutes}
          isRunning={isRunning}
          pulseNonce={pulseNonce}
          onBumpPulse={bumpPulse}
          onInstallComplete={() => setSkyRevealed(true)}
          pipeline={pipeline}
          resetSignal={resetSignal}
          onReset={handleReset}
          tutorialOpen={tutorialOpen}
          onChangeTutorialOpen={setTutorialOpen}
          onNotify={addToast}
        />
      </main>

      {/* Toast Notification Container */}
      <aside aria-label="Notifications" className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((to) => (
          <div
            key={to.id}
            className="pointer-events-auto ink-box animate-slide-up rounded-lg border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] p-3 shadow-[4px_4px_0px_#1C1B18]"
          >
            <h4 className="font-bold text-xs text-[#1C1B18] flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: to.color ?? '#D94322' }}
              />
              {to.title}
            </h4>
            <p className="mt-1 text-[11px] text-[#5A554C] leading-relaxed">{to.desc}</p>
          </div>
        ))}
      </aside>

      <PluginDetailModal
        pluginId={modalPluginId}
        lang={lang}
        isMounted={modalPluginId ? activePlugins.includes(modalPluginId) : false}
        onToggleMount={handleTogglePlugin}
        casebookPeriod={casebookPeriod}
        onChangePeriod={handleChangePeriod}
        videoPreset={videoPreset}
        onChangeVideoPreset={handleChangeVideoPreset}
        onClose={() => setModalPluginId(null)}
      />

      <ScaffoldModal
        moduleId={scaffoldModalId}
        onSelectModule={setScaffoldModalId}
        lang={lang}
        onClose={() => setScaffoldModalId(null)}
      />

      <DeployModal
        open={deployModalOpen}
        lang={lang}
        copiedPrompt={copiedPrompt}
        onCopyPrompt={handleCopyPrompt}
        onClose={() => setDeployModalOpen(false)}
      />

      <TerminalModal
        open={terminalModalOpen}
        lang={lang}
        pipeline={pipeline}
        activePlugins={activePlugins}
        deliveryFormat={scaffold.deliveryFormat}
        isRunning={isRunning}
        revealedLogCount={revealedLogCount}
        onRunPipeline={handleRunPipeline}
        onClose={() => setTerminalModalOpen(false)}
      />
    </div>
  );
}

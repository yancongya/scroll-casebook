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
import { playPlugSound, playStampSound, playUnplugSound } from './utils/soundFx';
import { TopBar } from './components/TopBar';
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

export default function App() {
  const [lang, setLang] = useState<Lang>('zh');
  const [activePlugins, setActivePlugins] = useState<PluginId[]>(DEFAULT_PLUGINS);
  const [casebookPeriod, setCasebookPeriod] = useState<PeriodPreset>('季');
  const [videoPreset, setVideoPreset] = useState<VideoPreset>('timeline');
  const [scaffold, setScaffold] = useState<ScaffoldOptions>(DEFAULT_SCAFFOLD);
  const [customSkill, setCustomSkill] = useState<CustomSkillConfig>(DEFAULT_CUSTOM_SKILL);

  const [speedMode, setSpeedMode] = useState<'1x' | '60x'>('1x');
  const [simulatedMinutes, setSimulatedMinutes] = useState<number>(8 * 60 + 30);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [revealedLogCount, setRevealedLogCount] = useState<number>(8);
  const [pulseNonce, setPulseNonce] = useState<number>(0);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  const [modalPluginId, setModalPluginId] = useState<PluginId | null>(null);
  const [scaffoldModalId, setScaffoldModalId] = useState<ScaffoldModuleId | null>(null);
  const [deployModalOpen, setDeployModalOpen] = useState<boolean>(false);
  const [terminalModalOpen, setTerminalModalOpen] = useState<boolean>(false);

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
  };

  const handleChangePeriod = (period: PeriodPreset) => {
    playStampSound();
    setCasebookPeriod(period);
    setActivePlugins((prev) => (prev.includes('casebook') ? prev : [...prev, 'casebook']));
    bumpPulse();
  };

  const handleChangeVideoPreset = (preset: VideoPreset) => {
    playStampSound();
    setVideoPreset(preset);
    setActivePlugins((prev) => (prev.includes('video-digest') ? prev : [...prev, 'video-digest']));
    bumpPulse();
  };

  const handleChangeScaffold = (next: ScaffoldOptions) => {
    playStampSound();
    setScaffold(next);
    bumpPulse();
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
    setSpeedMode('1x');
    setSimulatedMinutes(8 * 60 + 30);
    setIsRunning(false);
    setRevealedLogCount(8);
    setResetSignal((n) => n + 1);
    bumpPulse();
  };

  const handleCopyPrompt = async () => {
    const promptText = getCopy(lang).deploySection.agentPrompt;
    try {
      await navigator.clipboard.writeText(promptText);
    } catch {
      // ignore clipboard errors
    }
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handleOpenPluginModal = (id: PluginId) => {
    setScaffoldModalId(null);
    setDeployModalOpen(false);
    setTerminalModalOpen(false);
    setModalPluginId(id);
  };

  const handleOpenScaffoldModal = (id: ScaffoldModuleId) => {
    setModalPluginId(null);
    setDeployModalOpen(false);
    setTerminalModalOpen(false);
    setScaffoldModalId(id);
  };

  const handleOpenDeployModal = () => {
    setModalPluginId(null);
    setScaffoldModalId(null);
    setTerminalModalOpen(false);
    setDeployModalOpen(true);
  };

  const handleOpenTerminalModal = () => {
    setModalPluginId(null);
    setScaffoldModalId(null);
    setDeployModalOpen(false);
    setTerminalModalOpen(true);
  };

  const handleCloseModals = () => {
    setModalPluginId(null);
    setScaffoldModalId(null);
    setDeployModalOpen(false);
    setTerminalModalOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#1C1B18]">
      <TopBar
        lang={lang}
        onChangeLang={setLang}
        speedMode={speedMode}
        onChangeSpeedMode={setSpeedMode}
        onReset={handleReset}
        copiedPrompt={copiedPrompt}
        onCopyPrompt={handleCopyPrompt}
        onCloseModals={handleCloseModals}
      />
      <main>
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
          pipeline={pipeline}
          resetSignal={resetSignal}
          onReset={handleReset}
        />
      </main>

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

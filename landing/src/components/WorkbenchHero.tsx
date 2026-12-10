import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Braces,
  Clock,
  Cog,
  Download,
  FileImage,
  FileText,
  Film,
  Globe,
  GripHorizontal,
  Languages,
  Layers,
  Loader2,
  Mic,
  Play,
  Plug,
  RotateCcw,
  Terminal,
  TerminalSquare,
  Zap,
} from 'lucide-react';
import {
  Lang,
  PeriodPreset,
  PluginId,
  ScaffoldModuleId,
  ScaffoldOptions,
  VideoPreset,
} from '../data/casebookData';
import {
  ArtifactFormat,
  GeneratedArtifactBatch,
  generatePluginArtifacts,
} from '../data/mockArtifacts';
import { getCopy } from '../data/i18n';
import {
  clampOffset2D,
  computeEdgeGapToCore,
  CORD_EDGE_TOLERANCE,
  CORD_MIN_STRETCH,
  CORD_SNAP_HOLD_MS,
  DEFAULT_PLUGIN_OFFSETS,
  DragSession,
  DragToken,
  getMagneticDockOffset,
  isPointInDropZone,
  Offset2D,
  resolvePluginDrop,
  SNAP_ACCEPT_GAP,
} from '../utils/dragDropHelpers';
import {
  formatSimulatedClock,
  isNightWindow,
  PipelineBuildResult,
} from '../utils/pipelineBuilder';
import {
  playCableSnapSound,
  playDispatchSound,
  playDoneChime,
  playDuckHonkSound,
  playMagneticTick,
  playPlugSound,
  playScaffoldBuiltSound,
  playStampSound,
} from '../utils/soundFx';
import {
  AgentId,
  AgentTaskPhase,
  compileAgentPrompt,
  getAgentAdapter,
} from '../utils/agentPipeline';
import { AgentPipelineBar } from './AgentPipelineBar';
import { ArtifactPreviewModal } from './ArtifactPreviewModal';
import { GuidedTutorialModal } from './GuidedTutorialModal';
import { moveScout, PluginCardPreview, resetScout, StudyCardScanOverlay } from './PluginArtwork';
import { ScallionDuckStage } from './ScallionDuckStage';
import type { PanelMode } from './ScallionDuckStage';
import type { DragVisualState } from './SketchCanvasStage';

const SketchCanvasStage = lazy(() =>
  import('./SketchCanvasStage').then((m) => ({ default: m.SketchCanvasStage }))
);

interface WorkbenchHeroProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  activePlugins: PluginId[];
  onSetPlugins: (next: PluginId[]) => void;
  onTogglePlugin: (id: PluginId) => void;
  onOpenPluginModal: (id: PluginId) => void;
  onOpenScaffoldModal: (id: ScaffoldModuleId) => void;
  onOpenTerminalModal: () => void;
  onOpenDeployModal: () => void;
  casebookPeriod: PeriodPreset;
  onChangePeriod: (period: PeriodPreset) => void;
  videoPreset: VideoPreset;
  onChangeVideoPreset: (preset: VideoPreset) => void;
  scaffold: ScaffoldOptions;
  onChangeScaffold: (next: ScaffoldOptions) => void;
  speedMode: '1x' | '60x';
  onChangeSpeedMode: (mode: '1x' | '60x') => void;
  simulatedMinutes: number;
  isRunning: boolean;
  pulseNonce: number;
  onBumpPulse: () => void;
  /** Fires once the assembly + hot-plug flow has fully settled. */
  onInstallComplete: () => void;
  pipeline: PipelineBuildResult;
  resetSignal: number;
  onReset: () => void;
  tutorialOpen: boolean;
  onChangeTutorialOpen: (open: boolean) => void;
  onNotify: (title: string, desc: string, color?: string) => void;
}

const PERIODS: PeriodPreset[] = ['日', '周', '月', '季', '年'];
const VIDEO_PRESETS: VideoPreset[] = ['timeline', 'deep-read', 'mindmap', 'blender'];
const PANEL_MODE_ORDER: PanelMode[] = ['install', 'run', 'turbo'];
const GUIDE_SEEN_KEY = 'scroll-casebook:guide-seen-v1';

/**
 * The side-rail workbench (hit-testing, free 2D drag, absolute cartridges) only
 * makes sense on a wide *and* landscape stage. A portrait window stays on the
 * tray layout even when it is 1024px+ wide, mirroring the CSS media query.
 */
const isRailLayout = (): boolean =>
  typeof window === 'undefined'
    ? true
    : window.innerWidth >= 1024 && window.innerWidth > window.innerHeight;

function hasSeenGuide(): boolean {
  try {
    return window.localStorage.getItem(GUIDE_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markGuideSeen(): void {
  try {
    window.localStorage.setItem(GUIDE_SEEN_KEY, '1');
  } catch {
    // Private mode or blocked storage: fall back to always showing the guide
  }
}
const ARTIFACT_FORMAT_ICONS: Record<ArtifactFormat, typeof FileImage> = {
  png: FileImage,
  html: Globe,
  md: FileText,
  json: Braces,
};

export function WorkbenchHero({
  lang,
  onChangeLang,
  activePlugins,
  onSetPlugins,
  onTogglePlugin,
  onOpenPluginModal,
  onOpenScaffoldModal,
  onOpenTerminalModal,
  onOpenDeployModal,
  casebookPeriod,
  onChangePeriod,
  videoPreset,
  onChangeVideoPreset,
  scaffold,
  onChangeScaffold,
  speedMode,
  onChangeSpeedMode,
  simulatedMinutes,
  isRunning,
  pulseNonce,
  onBumpPulse,
  onInstallComplete,
  resetSignal,
  onReset,
  tutorialOpen,
  onChangeTutorialOpen,
  onNotify,
}: WorkbenchHeroProps) {
  const t = getCopy(lang);
  const landingHubRef = useRef<HTMLDivElement>(null);
  const landingScaffoldRef = useRef<HTMLDivElement>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const coreDropRef = useRef<HTMLDivElement | null>(null);

  const clockStr = formatSimulatedClock(simulatedMinutes);
  const nightActive = isNightWindow(simulatedMinutes);
  const skillMountedCount = activePlugins.length;
  const isCasebookMounted = activePlugins.includes('casebook');
  const isVideoMounted = activePlugins.includes('video-digest');

  const [isDesktop, setIsDesktop] = useState<boolean>(() => isRailLayout());
  const [stageBounds, setStageBounds] = useState<{ maxX: number; maxY: number }>({
    maxX: 540,
    maxY: 280,
  });
  const [pluginOffsets, setPluginOffsets] = useState<Record<PluginId, Offset2D>>(
    DEFAULT_PLUGIN_OFFSETS
  );

  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const [overCore, setOverCore] = useState(false);
  const [frontPlugin, setFrontPlugin] = useState<PluginId>('casebook');
  /** 0 → cable relaxed, 1 → cable fully strained and about to give way. */
  const [cordStrain, setCordStrain] = useState(0);

  const [coreDragOffset, setCoreDragOffset] = useState<Offset2D>({ x: 0, y: 0 });
  const [isCoreDragging, setIsCoreDragging] = useState<boolean>(false);
  const coreDragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleCorePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('a')) return;
    setIsCoreDragging(true);
    coreDragStartRef.current = { x: e.clientX, y: e.clientY };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleCorePointerMove = (e: React.PointerEvent) => {
    if (!isCoreDragging) return;
    const dx = e.clientX - coreDragStartRef.current.x;
    const dy = e.clientY - coreDragStartRef.current.y;
    const maxX = 38;
    const maxY = 28;
    const rubberBand = (val: number, max: number) => {
      if (Math.abs(val) <= max) return val;
      const excess = Math.abs(val) - max;
      const dampened = max + (excess * max) / (excess + max * 1.8);
      return Math.sign(val) * dampened;
    };
    setCoreDragOffset({
      x: rubberBand(dx, maxX),
      y: rubberBand(dy, maxY),
    });
  };

  const handleCorePointerUp = (e: React.PointerEvent) => {
    if (!isCoreDragging) return;
    setIsCoreDragging(false);
    setCoreDragOffset({ x: 0, y: 0 });
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const [agentId, setAgentId] = useState<AgentId>('dot');
  const [customAgentName, setCustomAgentName] = useState<string>('OpenClaw');
  const [promptText, setPromptText] = useState<string>(() => getCopy(lang).deploySection.agentPrompt);
  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  // Defaults to turbo because the page now boots at 60x (see App's speedMode).
  const [panelMode, setPanelMode] = useState<PanelMode>('turbo');
  /**
   * Live mirror of panelMode. The mode dial cycles off this ref instead of the
   * render closure: a burst of clicks inside one frame would otherwise all read
   * the same stale value and land on the same next mode.
   */
  const panelModeRef = useRef<PanelMode>('turbo');
  const applyPanelMode = (mode: PanelMode) => {
    panelModeRef.current = mode;
    setPanelMode(mode);
  };
  const blueprintTimelineMs = 1200;

  // Quietly preload p5 workbench canvas after landing paints so clicking Install
  // mounts the connecting conduit immediately on frame 1.
  useEffect(() => {
    const idle = window.setTimeout(() => {
      void import('./SketchCanvasStage');
    }, 350);
    return () => window.clearTimeout(idle);
  }, []);

  const addToast = (title: string, desc: string, color = '#D94322') => {
    onNotify(title, desc, color);
  };

  const handleRandomizePrompt = () => {
    playStampSound();
    const listZh = [
      '每天 08:30 帮我出 B 站季报 PNG，并交给 24h Cron 离机托管',
      '用 ASR 提取公开 BV 视频字幕并拆解成思维导图课件',
      '安装 scroll-casebook 并校验 6 大共有脚手架',
      '每周一自动抓取历史观看手账并生成 Markdown 研读快照',
      '复刻指定 Blender 3D 资产，目标阀值 88 分并启用 Goal 机制',
    ];
    const listEn = [
      'Generate quarterly Bilibili journal PNG daily at 08:30 via 24h Cron',
      'Extract BV video captions with ASR and build a mindmap study digest',
      'Install scroll-casebook and check all 6 shared scaffolds',
      'Auto-fetch weekly watch journal every Monday into Markdown snapshot',
      'Ensure local Blender tool, set target goal threshold 88 and run Goal loop',
    ];
    const pool = lang === 'zh' ? listZh : listEn;
    const current = promptText;
    let next = pool[Math.floor(Math.random() * pool.length)];
    if (next === current && pool.length > 1) {
      next = pool[(pool.indexOf(current) + 1) % pool.length];
    }
    setPromptText(next);
  };

  const [taskPhase, setTaskPhase] = useState<AgentTaskPhase>('idle');
  const [installReady, setInstallReady] = useState(false);
  const [revealedScaffoldCount, setRevealedScaffoldCount] = useState<number>(6);
  const [installedPlugins, setInstalledPlugins] = useState<PluginId[]>([]);
  const [spawningPlugin, setSpawningPlugin] = useState<PluginId | null>(null);
  const [generatingPlugins, setGeneratingPlugins] = useState<PluginId[]>([]);
  const [artifactBurstNonce, setArtifactBurstNonce] = useState<number>(0);
  const [artifactBatches, setArtifactBatches] = useState<
    Partial<Record<PluginId, GeneratedArtifactBatch>>
  >({});
  const [revealedArtifacts, setRevealedArtifacts] = useState<Partial<Record<PluginId, number>>>({});
  const [seenArtifactIds, setSeenArtifactIds] = useState<Record<string, boolean>>({});
  const [artifactPreview, setArtifactPreview] = useState<{
    pluginId: PluginId;
    artifactId: string;
  } | null>(null);
  const agentTimersRef = useRef<number[]>([]);
  const prevSnapActiveRef = useRef(false);
  const cordSnappedRef = useRef(false);
  /** Guards against a single pointerup being served by two live listeners (duplicate plug sound / toasts). */
  const dropHandledRef = useRef(false);
  /** Cable-strain dwell: the cord only gives way after being pinned at the edge. */
  const cordHoldTimerRef = useRef<number | null>(null);
  const cordStrainTickerRef = useRef<number | null>(null);
  const cordHoldStartRef = useRef(0);
  const suppressNextClickRef = useRef(false);

  const [statusMessage, setStatusMessage] = useState<string>(
    lang === 'zh'
      ? '请点击上方「一键安装与装配底座」或输入指令让 Agent 接管'
      : 'Click "Install & Assemble Scaffold" above or enter a prompt'
  );
  const [compiledCli, setCompiledCli] = useState<string>('');
  const [highlightedScaffold, setHighlightedScaffold] = useState<ScaffoldModuleId | null>(null);
  const [duckBubbleText, setDuckBubbleText] = useState<string | null>(null);

  const clearAgentTimers = () => {
    agentTimersRef.current.forEach((id) => window.clearTimeout(id));
    agentTimersRef.current = [];
  };

  useEffect(() => {
    return () => clearAgentTimers();
  }, []);

  useEffect(() => {
    if (activePlugins.length > 0) {
      setInstalledPlugins((prev) => Array.from(new Set([...prev, ...activePlugins])));
    }
  }, [activePlugins]);

  useEffect(() => {
    const updateBounds = () => {
      const desktop = isRailLayout();
      setIsDesktop(desktop);
      const container = stageContainerRef.current;
      if (container) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        setStageBounds({
          maxX: Math.max(360, Math.floor(w / 2 - 156)),
          maxY: Math.max(240, Math.floor(h / 2 - 72)),
        });
      }
    };
    updateBounds();
    window.addEventListener('resize', updateBounds);
    const observer =
      typeof ResizeObserver !== 'undefined' && stageContainerRef.current
        ? new ResizeObserver(updateBounds)
        : null;
    if (observer && stageContainerRef.current) {
      observer.observe(stageContainerRef.current);
    }
    return () => {
      window.removeEventListener('resize', updateBounds);
      observer?.disconnect();
    };
  }, []);

  const prevResetSignalRef = useRef<number>(resetSignal);
  useEffect(() => {
    if (resetSignal > 0 && resetSignal !== prevResetSignalRef.current) {
      prevResetSignalRef.current = resetSignal;
      clearAgentTimers();
      setPluginOffsets(DEFAULT_PLUGIN_OFFSETS);
      setPromptText(getCopy(lang).deploySection.agentPrompt);
      setWorkbenchOpen(false);
      setInstallReady(false);
      setTaskPhase('idle');
      setStatusMessage(
        lang === 'zh'
          ? '请点击上方「一键安装与装配底座」或输入指令让 Agent 接管'
          : 'Click "Install & Assemble Scaffold" above or enter a prompt'
      );
      setCompiledCli('');
      setHighlightedScaffold(null);
      setDuckBubbleText(null);
      setRevealedScaffoldCount(6);
      setInstalledPlugins([]);
      setSpawningPlugin(null);
      setGeneratingPlugins([]);
      setArtifactBatches({});
      setRevealedArtifacts({});
      setSeenArtifactIds({});
      setArtifactPreview(null);
      applyPanelMode(speedMode === '60x' ? 'turbo' : 'run');
    }
  }, [resetSignal, lang, speedMode]);

  // Keep the header speed dial and the panel mode dial in sync. Reading the ref
  // (not panelMode) keeps this effect keyed to speedMode only, so the burst path
  // above can never be overwritten by a lagging render.
  useEffect(() => {
    const current = panelModeRef.current;
    if (speedMode === '60x' && current !== 'turbo') {
      applyPanelMode('turbo');
    } else if (speedMode === '1x' && current === 'turbo') {
      applyPanelMode('run');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speedMode]);

  const activeAdapter = getAgentAdapter(agentId);
  const agentDisplayLabel =
    agentId === 'custom' && customAgentName.trim()
      ? customAgentName.trim()
      : lang === 'zh'
        ? activeAdapter.labelZh
        : activeAdapter.labelEn;

  const spawnPluginWithPop = (id: PluginId, targetList: PluginId[]) => {
    setSpawningPlugin(id);
    onSetPlugins(targetList);
    setInstalledPlugins((prev) => Array.from(new Set([...prev, id])));
    const tid = window.setTimeout(() => setSpawningPlugin((curr) => (curr === id ? null : curr)), 500);
    agentTimersRef.current.push(tid);
  };

  const handleSelectAgent = (nextAgent: AgentId) => {
    setAgentId(nextAgent);
    playStampSound();
    onBumpPulse();
    if (workbenchOpen) {
      const adapter = getAgentAdapter(nextAgent);
      const label =
        nextAgent === 'custom' && customAgentName.trim()
          ? customAgentName.trim()
          : lang === 'zh'
            ? adapter.labelZh
            : adapter.labelEn;
      addToast(
        lang === 'zh' ? `Agent 驱动已切换 · ${label}` : `Agent Switched · ${label}`,
        lang === 'zh' ? '底层共有脚手架与双插件零改动接管' : 'Shared CLI core & plugins seamlessly handed over',
        adapter.color
      );
    }
  };

  const handleResetMobile = () => {
    onReset();
    clearAgentTimers();
    setWorkbenchOpen(false);
    setTaskPhase('idle');
    setInstallReady(false);
    setRevealedScaffoldCount(6);
    setInstalledPlugins([]);
    setStatusMessage(
      lang === 'zh'
        ? '请点击上方「一键安装与装配底座」或输入指令让 Agent 接管'
        : 'Click "Install & Assemble Scaffold" above or enter a prompt'
    );
    setCompiledCli('');
    setHighlightedScaffold(null);
    setDuckBubbleText(null);
    setGeneratingPlugins([]);
    setArtifactBatches({});
    setRevealedArtifacts({});
    setSeenArtifactIds({});
    setArtifactPreview(null);
    applyPanelMode(speedMode === '60x' ? 'turbo' : 'run');
  };

  const handleSimulateInstall = (overridePrompt?: string) => {
    if (['preparing', 'installing', 'dispatching', 'running'].includes(taskPhase)) return;
    clearAgentTimers();
    const effectiveText =
      overridePrompt ??
      (promptText.trim() ||
        (lang === 'zh'
          ? '安装 scroll-casebook 并校验 6 大共有脚手架'
          : 'Install scroll-casebook and check all 6 shared scaffolds'));
    const compiled = compileAgentPrompt({
      agentId,
      customAgentName,
      promptText: effectiveText,
      currentPlugins: activePlugins,
      currentPeriod: casebookPeriod,
      currentVideoPreset: videoPreset,
      forceInstall: true,
      lang,
    });

    playDispatchSound();
    onBumpPulse();
    const settleMs = workbenchOpen || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : blueprintTimelineMs;
    const installStart = settleMs;
    setWorkbenchOpen(true);
    setInstallReady(false);
    setTaskPhase('preparing');
    setStatusMessage(lang === 'zh' ? '绘制底座中 · 即将装配' : 'Drafting scaffold · preparing assembly');
    setCompiledCli('');
    setHighlightedScaffold(null);
    setDuckBubbleText(lang === 'zh' ? '底座待机 · 准备装配' : 'Standby · preparing assembly');
    agentTimersRef.current.push(window.setTimeout(() => {
      setTaskPhase('installing');
      setCompiledCli(compiled.wrappedCli);
    }, installStart));
    setRevealedScaffoldCount(0);
    setInstalledPlugins([]);
    setSpawningPlugin(null);
    if (activePlugins.length > 0) {
      onSetPlugins([]);
    }

    const scaffoldStepMs = 380;
    compiled.installSteps.forEach((step, idx) => {
      const tid = window.setTimeout(() => {
        setRevealedScaffoldCount(idx + 1);
        setHighlightedScaffold(step.moduleId);
        playMagneticTick();
        setStatusMessage(
          lang === 'zh'
            ? `${agentDisplayLabel} 绘制共有脚手架 (${idx + 1}/6): ${step.labelZh}`
            : `${agentDisplayLabel} scaffold (${idx + 1}/6): ${step.labelEn}`
        );
        setDuckBubbleText(
          lang === 'zh'
            ? `装配脚手架 ${idx + 1}/6: ${step.moduleId}`
            : `Scaffold ${idx + 1}/6: ${step.moduleId}`
        );
        onBumpPulse();
      }, installStart + idx * scaffoldStepMs + 90);
      agentTimersRef.current.push(tid);
    });

    const scaffoldFinishTime = installStart + compiled.installSteps.length * scaffoldStepMs + 180;
    agentTimersRef.current.push(
      window.setTimeout(() => {
        playScaffoldBuiltSound();
        onBumpPulse();
        addToast(
          lang === 'zh' ? '共有脚手架安装完成' : 'Shared Scaffold Installed',
          lang === 'zh' ? '6 大底座模块、状态隔离与运行工具已通电就绪' : '6 core modules & state isolation ready'
        );
      }, scaffoldFinishTime)
    );

    const plugin1Start = scaffoldFinishTime + 450;
    const p1Tid = window.setTimeout(() => {
      setHighlightedScaffold(null);
      setStatusMessage(
        lang === 'zh'
          ? `${agentDisplayLabel} 正在下载并插接技能插件 (1/2): 刷案簿 · 日报`
          : `${agentDisplayLabel} installing plugin (1/2): Scroll Casebook`
      );
      setDuckBubbleText(lang === 'zh' ? '下载安装插件 1/2: 刷案簿!' : 'Installing Casebook 1/2!');
      spawnPluginWithPop('casebook', ['casebook']);
      addToast(
        lang === 'zh' ? '插件热插拔 · 刷案簿日报已接入' : 'Plugin Hot-Plug · Casebook Plugged',
        lang === 'zh' ? '只读快照、周期预设与四件套产物已就位' : 'Read-only snapshot & bundle online'
      );
    }, plugin1Start);
    agentTimersRef.current.push(p1Tid);

    const plugin2Start = plugin1Start + 750;
    const p2Tid = window.setTimeout(() => {
      setStatusMessage(
        lang === 'zh'
          ? `${agentDisplayLabel} 正在下载并插接技能插件 (2/2): 视频总结`
          : `${agentDisplayLabel} installing plugin (2/2): Video Digest`
      );
      setDuckBubbleText(
        lang === 'zh' ? '下载安装插件 2/2: 视频总结!' : 'Installing Video Digest 2/2!'
      );
      spawnPluginWithPop('video-digest', ['casebook', 'video-digest']);
      addToast(
        lang === 'zh' ? '插件热插拔 · 视频总结已接入' : 'Plugin Hot-Plug · Video Digest Plugged',
        lang === 'zh' ? '字幕 ASR 与结构化研读预设已就位' : 'ASR subtitles & structured study ready'
      );
    }, plugin2Start);
    agentTimersRef.current.push(p2Tid);

    const finishId = window.setTimeout(() => {
      setHighlightedScaffold(null);
      setTaskPhase('done');
      setInstallReady(true);
      applyPanelMode(speedMode === '60x' ? 'turbo' : 'run');
      playDoneChime();
      onBumpPulse();
      setStatusMessage(
        lang === 'zh'
          ? `${agentDisplayLabel} 安装体检通过 · 6 大脚手架与双插件已就绪`
          : `${agentDisplayLabel} setup verified · 6 scaffolds & plugins ready`
      );
      setDuckBubbleText(lang === 'zh' ? '出发巡航！双插件与底座已就位' : 'Scaffolds & plugins online!');
      const guideAlreadySeen = hasSeenGuide();
      addToast(
        lang === 'zh' ? '全部安装与热插拔就绪！' : 'Full Installation & Hot-Plugging Complete!',
        guideAlreadySeen
          ? lang === 'zh'
            ? '需要复盘架构可随时点右上角「?」重开导览'
            : 'Re-open the architecture tour anytime from the “?” button'
          : lang === 'zh'
            ? '正在为您展开三步架构指导说明…'
            : 'Opening 3-step architecture tour…'
      );
      if (!guideAlreadySeen) {
        markGuideSeen();
        const tutorialTid = window.setTimeout(() => onChangeTutorialOpen(true), 650);
        agentTimersRef.current.push(tutorialTid);
      }
      const clearBubbleId = window.setTimeout(() => setDuckBubbleText(null), 2000);
      agentTimersRef.current.push(clearBubbleId);
      // Let the finished assembly read for a beat, then fade the day/night sky in.
      const skyRevealId = window.setTimeout(() => onInstallComplete(), 600);
      agentTimersRef.current.push(skyRevealId);
    }, plugin2Start + 850);
    agentTimersRef.current.push(finishId);
  };

  /** Panel mode dial: install (assembly pose, no auto-replay) → run (1x) → turbo (60x default). */
  const selectPanelMode = (mode: PanelMode) => {
    applyPanelMode(mode);
    onChangeSpeedMode(mode === 'turbo' ? '60x' : '1x');
    playStampSound();
    onBumpPulse();
    if (mode === 'install') {
      // Mode switch only parks the panel in the assembly pose — running the build
      // stays an explicit action via the Install button.
      setStatusMessage(
        lang === 'zh'
          ? '安装态 · 面板停在装配姿态，点「模拟安装」才会真跑一遍'
          : 'Install mode · bay parked at the assembly pose; hit Install to run the build'
      );
      addToast(
        lang === 'zh' ? '已切至安装态' : 'Switched to Install',
        lang === 'zh'
          ? '仅切换面板姿态，不会自动重跑装配流程'
          : 'Pose only — the assembly flow is not replayed',
        '#B45309'
      );
      return;
    }
    setStatusMessage(
      mode === 'turbo'
        ? lang === 'zh'
          ? '加速态 · 60x 昼夜推演，脚手架满负荷跑动'
          : 'Turbo · 60x day/night simulation at full load'
        : lang === 'zh'
          ? '默认运行态 · 1x 实时巡逻，插件按需热插拔'
          : 'Default run · 1x live patrol, hot-plug on demand'
    );
    addToast(
      mode === 'turbo'
        ? lang === 'zh'
          ? '已切至加速态'
          : 'Switched to Turbo'
        : lang === 'zh'
          ? '已切至默认运行态'
          : 'Switched to Default Run',
      mode === 'turbo'
        ? lang === 'zh'
          ? '挂机时钟已提至 60x，齿轮组全速咬合'
          : 'Clock boosted to 60x; gear train at full mesh'
        : lang === 'zh'
          ? '挂机时钟回到 1x，等待下一次热插拔'
          : 'Clock back to 1x, standing by for hot-plug',
      mode === 'turbo' ? '#23627F' : '#1D6F42'
    );
  };

  const cyclePanelMode = () => {
    // Read the live ref, not the closure: rapid clicks land in one frame and
    // would otherwise all compute the same successor.
    const idx = PANEL_MODE_ORDER.indexOf(panelModeRef.current);
    selectPanelMode(PANEL_MODE_ORDER[(idx + 1) % PANEL_MODE_ORDER.length]);
  };

  /** Current mode dial glyph (single cycling button, no text label). */
  const ModeIcon = panelMode === 'install' ? Download : panelMode === 'run' ? Play : Zap;
  /** Install mode is a stance, not a re-run: show it on the core only when no build is active. */
  const installPose = panelMode === 'install' && !['preparing', 'installing'].includes(taskPhase);

  const handleDispatchPrompt = (overridePrompt?: string) => {
    if (!installReady || ['preparing', 'installing', 'dispatching', 'running'].includes(taskPhase)) return;
    const effectiveText =
      overridePrompt ??
      (promptText.trim() ||
        (lang === 'zh'
          ? '每天 08:30 帮我出 B 站季报 PNG，并交给 24h Cron 离机托管'
          : 'Generate quarterly Bilibili journal PNG daily at 08:30 via 24h Cron'));
    const compiled = compileAgentPrompt({
      agentId,
      customAgentName,
      promptText: effectiveText,
      currentPlugins: activePlugins,
      currentPeriod: casebookPeriod,
      currentVideoPreset: videoPreset,
      lang,
    });

    clearAgentTimers();
    playDispatchSound();
    onBumpPulse();
    setTaskPhase('dispatching');
    setGeneratingPlugins([]);
    setCompiledCli(compiled.wrappedCli);
    setStatusMessage(lang === 'zh' ? compiled.summaryZh : compiled.summaryEn);
    setDuckBubbleText(
      lang === 'zh' ? `收到 ${agentDisplayLabel} 指令!` : `Got ${agentDisplayLabel} order!`
    );

    const targets = compiled.targetPlugins;
    setRevealedArtifacts((prev) => {
      const next = { ...prev };
      targets.forEach((pid) => {
        next[pid] = 0;
      });
      return next;
    });

    // Instantly ensure scaffolds & plugins are ready for task execution
    if (revealedScaffoldCount < 6) {
      setRevealedScaffoldCount(6);
    }
    const missingTargets = targets.filter((p) => !installedPlugins.includes(p));
    if (missingTargets.length > 0) {
      const nextPlugins = Array.from(new Set([...activePlugins, ...missingTargets]));
      onSetPlugins(nextPlugins);
      setInstalledPlugins((prev) => Array.from(new Set([...prev, ...missingTargets])));
    }

    const effectivePeriod = compiled.detectedPeriod ?? casebookPeriod;
    const effectiveVideoPreset = compiled.detectedVideoPreset ?? videoPreset;
    const nowTime = `${clockStr}:08`;

    const runId = window.setTimeout(() => {
      setTaskPhase('running');
      const finalTargetList = Array.from(new Set([...activePlugins, ...targets]));
      onSetPlugins(finalTargetList);

      if (compiled.detectedPeriod) {
        onChangePeriod(compiled.detectedPeriod);
      }
      if (compiled.detectedVideoPreset) {
        onChangeVideoPreset(compiled.detectedVideoPreset);
      }
      if (compiled.enableCron && !scaffold.cronHosted) {
        onChangeScaffold({ ...scaffold, cronHosted: true });
      }

      const freshBatches: Partial<Record<PluginId, GeneratedArtifactBatch>> = {};
      targets.forEach((pid) => {
        freshBatches[pid] = generatePluginArtifacts({
          pluginId: pid,
          casebookPeriod: effectivePeriod,
          videoPreset: effectiveVideoPreset,
          lang,
          timestampStr: nowTime,
        });
      });
      setArtifactBatches((prev) => ({ ...prev, ...freshBatches }));
      setGeneratingPlugins(targets);
      setHighlightedScaffold(targets.includes('video-digest') ? 'asr' : 'stats-core');
      playDuckHonkSound();
      setDuckBubbleText(
        lang === 'zh'
          ? `${agentDisplayLabel} 驱动插件出件中!`
          : `${agentDisplayLabel} emitting outputs!`
      );
      onBumpPulse();
    }, 380);
    agentTimersRef.current.push(runId);

    // Progressive output pipeline emission: 4 real artifact tags pop onto target cards sequentially
    [660, 890, 1120, 1360].forEach((ms, idx) => {
      const stepCount = idx + 1;
      const emitTid = window.setTimeout(() => {
        if (stepCount === 3) {
          setHighlightedScaffold('render-bundle');
          setDuckBubbleText(
            lang === 'zh' ? '正在打包 PNG / HTML / MD / JSON…' : 'Bundling PNG / HTML / MD / JSON…'
          );
        }
        if (stepCount === 1 || stepCount === 4) {
          playMagneticTick();
          setArtifactBurstNonce((n) => n + 1);
        }
        setRevealedArtifacts((prev) => {
          const next = { ...prev };
          targets.forEach((pid) => {
            next[pid] = stepCount;
          });
          return next;
        });
      }, ms);
      agentTimersRef.current.push(emitTid);
    });

    const doneId = window.setTimeout(() => {
      setTaskPhase('done');
      setGeneratingPlugins([]);
      setHighlightedScaffold(null);
      setRevealedArtifacts((prev) => {
        const next = { ...prev };
        targets.forEach((pid) => {
          next[pid] = 4;
        });
        return next;
      });
      setArtifactBurstNonce((n) => n + 1);
      playDoneChime();
      onBumpPulse();
      setStatusMessage(
        lang === 'zh'
          ? `${agentDisplayLabel} 任务完成 · 已从插件产出 4 类文件，点卡片标签即可预览`
          : `${agentDisplayLabel} completed · click emitted tags on cards to preview`
      );
      setDuckBubbleText(
        lang === 'zh' ? '产物已出件！点卡片图标直接查看' : 'Outputs ready! Click card tags to view'
      );
      addToast(
        lang === 'zh' ? `产物已出件 · ${agentDisplayLabel}` : `Outputs Ready · ${agentDisplayLabel}`,
        lang === 'zh'
          ? '已在插件卡片生成 PNG / HTML / MD / JSON 图标标签，点击即可查看'
          : 'PNG / HTML / MD / JSON tags emitted on plugin cards — click to preview',
        '#1D6F42'
      );
      const clearBubbleId = window.setTimeout(() => setDuckBubbleText(null), 2400);
      agentTimersRef.current.push(clearBubbleId);
    }, 1650);
    agentTimersRef.current.push(doneId);
  };

  const startDrag = (token: DragToken, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    prevSnapActiveRef.current = false;
    cordSnappedRef.current = false;
    dropHandledRef.current = false;
    cancelCordHold(true);
    if (token.kind === 'plugin') {
      setFrontPlugin(token.id);
    }
    setDragSession({
      token,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      isDragging: false,
    });
  };

  /** Stop the cable-strain dwell (and reset its progress unless the cord already broke). */
  const cancelCordHold = (force = false) => {
    if (cordHoldTimerRef.current !== null) {
      window.clearTimeout(cordHoldTimerRef.current);
      cordHoldTimerRef.current = null;
    }
    if (cordStrainTickerRef.current !== null) {
      window.clearInterval(cordStrainTickerRef.current);
      cordStrainTickerRef.current = null;
    }
    cordHoldStartRef.current = 0;
    if (force || !cordSnappedRef.current) setCordStrain(0);
  };

  /** Start (or keep) straining the cable while the cartridge is pinned at the drag boundary. */
  const armCordHold = () => {
    if (cordHoldTimerRef.current !== null || cordSnappedRef.current) return;
    cordHoldStartRef.current = performance.now();
    cordHoldTimerRef.current = window.setTimeout(() => {
      cordHoldTimerRef.current = null;
      if (cordStrainTickerRef.current !== null) {
        window.clearInterval(cordStrainTickerRef.current);
        cordStrainTickerRef.current = null;
      }
      cordSnappedRef.current = true;
      setCordStrain(1);
      setOverCore(false);
      playCableSnapSound();
    }, CORD_SNAP_HOLD_MS);
    if (cordStrainTickerRef.current === null) {
      cordStrainTickerRef.current = window.setInterval(() => {
        const started = cordHoldStartRef.current;
        const progress = started > 0 ? (performance.now() - started) / CORD_SNAP_HOLD_MS : 0;
        setCordStrain(Math.min(1, Math.max(0, progress)));
        if (progress >= 1 && cordStrainTickerRef.current !== null) {
          window.clearInterval(cordStrainTickerRef.current);
          cordStrainTickerRef.current = null;
        }
      }, 40);
    }
  };

  useEffect(
    () => () => {
      if (cordHoldTimerRef.current !== null) window.clearTimeout(cordHoldTimerRef.current);
      if (cordStrainTickerRef.current !== null) window.clearInterval(cordStrainTickerRef.current);
    },
    []
  );

  const getCoreHalfWidth = () => {
    const rect = coreDropRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0) return rect.width / 2;
    return typeof window !== 'undefined' && window.innerWidth >= 1280 ? 300 : 260;
  };

  /** Live half-height of the Core, so gap maths matches the rendered box. */
  const getCoreHalfHeight = () => {
    const rect = coreDropRef.current?.getBoundingClientRect();
    return rect && rect.height > 0 ? rect.height / 2 : 250;
  };

  /** Live half-extents of a plugin card (cards change height with content). */
  const getPluginHalfSize = (id: PluginId) => {
    const el = document.querySelector<HTMLElement>(`[data-socket-plugin="${id}"]`);
    const rect = el?.getBoundingClientRect();
    return {
      halfW: rect && rect.width > 0 ? rect.width / 2 : 148,
      halfH: rect && rect.height > 0 ? rect.height / 2 : 140,
    };
  };

  const getCoreCenterOffsetY = () => {
    const cEl = stageContainerRef.current;
    const hEl = coreDropRef.current;
    if (!cEl || !hEl) return 0;
    const cRect = cEl.getBoundingClientRect();
    const hRect = hEl.getBoundingClientRect();
    return hRect.top + hRect.height * 0.5 - (cRect.top + cRect.height * 0.5);
  };

  useEffect(() => {
    if (!dragSession) return;

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - dragSession.startX;
      const dy = ev.clientY - dragSession.startY;
      const movedEnough = dragSession.isDragging || Math.hypot(dx, dy) > 5;

      if (movedEnough) {
        suppressNextClickRef.current = true;
      }

      const coreEl = coreDropRef.current;
      let snapHot = false;
      let liveOff: Offset2D | null = null;
      if (coreEl && movedEnough) {
        const rect = coreEl.getBoundingClientRect();
        const pointerInsideCore = isPointInDropZone(ev.clientX, ev.clientY, rect, 20);
        if (dragSession.token.kind === 'plugin') {
          liveOff = clampOffset2D(
            {
              x: dragSession.token.originOffset.x + dx,
              y: dragSession.token.originOffset.y + dy,
            },
            stageBounds.maxX,
            stageBounds.maxY
          );
          const pluginHalf = getPluginHalfSize(dragSession.token.id);
          const edgeGap = computeEdgeGapToCore(
            liveOff,
            getCoreHalfWidth(),
            pluginHalf.halfW,
            getCoreHalfHeight(),
            pluginHalf.halfH,
            getCoreCenterOffsetY()
          );
          snapHot = pointerInsideCore || edgeGap <= SNAP_ACCEPT_GAP;
        } else {
          snapHot = pointerInsideCore;
        }
      }

      // Cable strain: a mounted cartridge must be pushed all the way to the drag
      // boundary and *held* there before the cord gives way (CORD_SNAP_HOLD_MS).
      if (dragSession.token.kind === 'plugin' && movedEnough) {
        const tok = dragSession.token;
        const canStrain = tok.currentlyMounted && !snapHot && !cordSnappedRef.current;
        const pinnedAtEdge =
          liveOff !== null &&
          ((Math.abs(liveOff.x) >= stageBounds.maxX - CORD_EDGE_TOLERANCE &&
            Math.abs(liveOff.x) - Math.abs(tok.originOffset.x) >= CORD_MIN_STRETCH) ||
            (Math.abs(liveOff.y) >= stageBounds.maxY - CORD_EDGE_TOLERANCE &&
              Math.abs(liveOff.y) - Math.abs(tok.originOffset.y) >= CORD_MIN_STRETCH));
        if (canStrain && pinnedAtEdge) {
          armCordHold();
        } else if (!cordSnappedRef.current) {
          cancelCordHold();
        }
      }

      if (snapHot && !prevSnapActiveRef.current && dragSession.token.kind === 'plugin') {
        playMagneticTick();
      }
      prevSnapActiveRef.current = snapHot;
      setOverCore(snapHot);

      setDragSession((prev) =>
        prev
          ? {
              ...prev,
              x: ev.clientX,
              y: ev.clientY,
              isDragging: movedEnough,
            }
          : null
      );
    };

    const handleUp = (ev: PointerEvent) => {
      if (dropHandledRef.current) return;
      dropHandledRef.current = true;
      if (dragSession.isDragging) {
        const coreEl = coreDropRef.current;
        const coreRect = coreEl?.getBoundingClientRect();
        const pointerInsideCore = coreRect
          ? isPointInDropZone(ev.clientX, ev.clientY, coreRect, 20)
          : false;

        const tok = dragSession.token;
        if (tok.kind === 'plugin') {
          const dx = ev.clientX - dragSession.startX;
          const dy = ev.clientY - dragSession.startY;
          const rawDropped = clampOffset2D(
            { x: tok.originOffset.x + dx, y: tok.originOffset.y + dy },
            stageBounds.maxX,
            stageBounds.maxY
          );
          const coreHalf = getCoreHalfWidth();
          const coreOffY = getCoreCenterOffsetY();
          const pluginHalf = getPluginHalfSize(tok.id);
          const edgeGap = computeEdgeGapToCore(
            rawDropped,
            coreHalf,
            pluginHalf.halfW,
            getCoreHalfHeight(),
            pluginHalf.halfH,
            coreOffY
          );
          const snapped = pointerInsideCore || edgeGap <= SNAP_ACCEPT_GAP;
          // Only the cable actually giving way (1s held at the boundary) unplugs.
          const shouldUnplug = tok.currentlyMounted && !snapped && cordSnappedRef.current;

          const { nextPlugins, changed } = resolvePluginDrop(
            activePlugins,
            tok.id,
            snapped,
            tok.currentlyMounted,
            shouldUnplug ? 999 : 0,
            500
          );
          if (changed) {
            onSetPlugins(nextPlugins);
            const mountedNow = nextPlugins.includes(tok.id);
            const pluginName =
              tok.id === 'casebook'
                ? lang === 'zh'
                  ? '刷案簿 · 日报'
                  : 'Scroll Casebook'
                : lang === 'zh'
                  ? '视频总结 · 研读'
                  : 'Video Digest';
            const accent = tok.id === 'casebook' ? '#D94322' : '#235789';
            if (mountedNow) {
              addToast(
                lang === 'zh' ? `拖拽热插拔 · ${pluginName}已接入` : `Hot-Plugged · ${pluginName}`,
                lang === 'zh' ? '已磁吸接入机械核心，CLI 管线已同步' : 'Snapped into core; CLI pipeline synced',
                accent
              );
            } else {
              addToast(
                lang === 'zh' ? `拖拽热拔出 · ${pluginName}已卸载` : `Unplugged · ${pluginName}`,
                lang === 'zh' ? '已拖离核心并卸载，共有脚手架继续待命' : 'Ejected from core; shared scaffold remains online',
                accent
              );
            }
          } else if (snapped && isDesktop) {
            playPlugSound();
          }

          if (isDesktop) {
            const finalOffset = snapped
              ? clampOffset2D(
                  getMagneticDockOffset(rawDropped, tok.originOffset, coreHalf + 152, coreOffY, 248),
                  stageBounds.maxX,
                  stageBounds.maxY
                )
              : rawDropped;
            setPluginOffsets((prev) => ({
              ...prev,
              [tok.id]: finalOffset,
            }));
          }
        } else if (pointerInsideCore) {
          if (tok.kind === 'period') {
            onChangePeriod(tok.value);
          } else if (tok.kind === 'video-preset') {
            onChangeVideoPreset(tok.value);
          } else if (tok.kind === 'format') {
            onChangeScaffold({ ...scaffold, deliveryFormat: tok.value });
          }
        }

        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 50);
      }

      prevSnapActiveRef.current = false;
      cordSnappedRef.current = false;
      cancelCordHold(true);
      setOverCore(false);
      setDragSession(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [
    dragSession,
    activePlugins,
    onSetPlugins,
    onChangePeriod,
    onChangeVideoPreset,
    onChangeScaffold,
    scaffold,
    isDesktop,
    stageBounds,
  ]);

  const getLivePluginOffset = (id: PluginId): Offset2D => {
    const base = pluginOffsets[id];
    if (
      isDesktop &&
      dragSession &&
      dragSession.isDragging &&
      dragSession.token.kind === 'plugin' &&
      dragSession.token.id === id
    ) {
      const dx = dragSession.x - dragSession.startX;
      const dy = dragSession.y - dragSession.startY;
      return clampOffset2D(
        {
          x: dragSession.token.originOffset.x + dx,
          y: dragSession.token.originOffset.y + dy,
        },
        stageBounds.maxX,
        stageBounds.maxY
      );
    }
    return clampOffset2D(base, stageBounds.maxX, stageBounds.maxY);
  };

  const dragVisual: DragVisualState | null = (() => {
    if (!dragSession || !dragSession.isDragging) return null;
    if (dragSession.token.kind === 'plugin') {
      const tok = dragSession.token;
      const liveOff = getLivePluginOffset(tok.id);
      const coreHalf = getCoreHalfWidth();
      const coreOffY = getCoreCenterOffsetY();
      const pluginHalf = getPluginHalfSize(tok.id);
      const edgeGap = computeEdgeGapToCore(
        liveOff,
        coreHalf,
        pluginHalf.halfW,
        getCoreHalfHeight(),
        pluginHalf.halfH,
        coreOffY
      );
      const proximity = Math.max(0.08, Math.min(1, 1 - Math.max(0, edgeGap) / 220));
      const snapDockOffset = overCore
        ? clampOffset2D(
            getMagneticDockOffset(liveOff, tok.originOffset, coreHalf + 152, coreOffY, 248),
            stageBounds.maxX,
            stageBounds.maxY
          )
        : null;
      return {
        kind: 'plugin',
        pluginId: tok.id,
        x: dragSession.x,
        y: dragSession.y,
        overDropZone: overCore,
        proximity,
        snapDockOffset,
        cordSnapped: tok.currentlyMounted && !overCore && cordSnappedRef.current,
        cordStrain: tok.currentlyMounted && !overCore ? cordStrain : 0,
      };
    }
    return {
      kind: dragSession.token.kind,
      x: dragSession.x,
      y: dragSession.y,
      overDropZone: overCore,
    };
  })();

  const getDragGhostLabel = () => {
    if (!dragSession || dragSession.token.kind === 'plugin') return '';
    const tok = dragSession.token;
    if (tok.kind === 'period') return `${tok.value}`;
    if (tok.kind === 'video-preset') return t.colPlugins.videoPresets[tok.value];
    return tok.value.toUpperCase();
  };

  const casebookPos = getLivePluginOffset('casebook');
  const videoPos = getLivePluginOffset('video-digest');

  const isDraggingPlugin = (id: PluginId) =>
    Boolean(
      dragSession?.isDragging &&
        dragSession.token.kind === 'plugin' &&
        dragSession.token.id === id
    );

  /** Thin rail that fills while the cable is strained at the boundary, then the cord breaks. */
  const cordStrainRail = (id: PluginId, accent: string) =>
    isDraggingPlugin(id) && cordStrain > 0 ? (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 bottom-1 h-[3px] overflow-hidden rounded-full bg-[#1C1B18]/15"
      >
        <div
          className="h-full rounded-full transition-[width] duration-75 ease-linear"
          style={{ width: `${Math.round(cordStrain * 100)}%`, backgroundColor: accent }}
        />
      </div>
    ) : null;

  return (
    <section
      id="workbench"
      ref={stageContainerRef}
      data-landing-phase={taskPhase}
      data-landing-stage={workbenchOpen ? 'workbench' : 'intro'}
      data-plugin-layout={isDesktop ? 'rail' : 'tray'}
      className="drafting-paper relative flex flex-col gap-4 px-4 py-4 sm:px-6 lg:block lg:overflow-hidden"
    >
      {/* Full-bleed Procedural p5.js Mechanical Drafting Layer */}
      <div data-landing-canvas aria-hidden="true">
        {workbenchOpen && (
          <Suspense fallback={null}>
            <SketchCanvasStage
              activePlugins={activePlugins}
              generatingPlugins={generatingPlugins}
              artifactBurstNonce={artifactBurstNonce}
              isRunning={isRunning}
              speedMode={speedMode}
              simulatedMinutes={simulatedMinutes}
              pulseNonce={pulseNonce}
              dragVisual={dragVisual}
              agentVisual={{
                agentId,
                phase: taskPhase,
                color: activeAdapter.color,
              }}
              containerRef={stageContainerRef}
            />
          </Suspense>
        )}
      </div>

      {/* Mobile / Tablet Compact Header & Controls (placed above Agent bar so vertical conduit stays clear) */}
      <div data-landing-mobile-tools className="relative z-20 flex flex-col gap-2 lg:hidden">
        <p className="text-xs text-[#5A554C]">{t.heroTitle}</p>
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Mobile language switch"
            className="ink-box-sm inline-flex items-center rounded-md bg-[#FFFDF8] p-0.5 sm:hidden"
          >
            <Languages className="ml-1.5 mr-1 h-3.5 w-3.5 text-[#5A554C]" />
            <button
              type="button"
              onClick={() => onChangeLang('zh')}
              className={`min-h-[30px] rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                lang === 'zh' ? 'bg-[#1C1B18] text-[#FAF6EE]' : 'text-[#5A554C]'
              }`}
            >
              中文
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`min-h-[30px] rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                lang === 'en' ? 'bg-[#1C1B18] text-[#FAF6EE]' : 'text-[#5A554C]'
              }`}
            >
              EN
            </button>
          </div>
          <div
            role="group"
            aria-label="Mobile speed switch"
            className="ink-box-sm inline-flex items-center rounded-md bg-[#FFFDF8] p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeSpeedMode('1x')}
              aria-label={t.toolbar.speed1x}
              className={`min-h-[30px] rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                speedMode === '1x' ? 'bg-[#1C1B18] text-[#FAF6EE]' : 'text-[#5A554C]'
              }`}
            >
              1x
            </button>
            <button
              type="button"
              onClick={() => onChangeSpeedMode('60x')}
              aria-label={t.toolbar.speed60x}
              className={`min-h-[30px] rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                speedMode === '60x' ? 'bg-[#D94322] text-[#FFFDF8]' : 'text-[#5A554C]'
              }`}
            >
              60x
            </button>
          </div>
          <button
            type="button"
            onClick={handleResetMobile}
            className="ink-box-interactive inline-flex min-h-[30px] items-center gap-1 rounded-md bg-[#FFFDF8] px-2.5 py-1 text-xs font-semibold text-[#1C1B18] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.toolbar.reset}</span>
          </button>
        </div>
      </div>

      {/* TOP HUB: Agnostic CLI / Cloud Agent Character Stage */}
      <div ref={landingHubRef} data-landing-hub className="relative z-20 lg:absolute lg:left-1/2 lg:w-[700px] xl:w-[760px] lg:-translate-x-1/2">
        <AgentPipelineBar
          key={resetSignal}
          introActive={!workbenchOpen}
          lang={lang}
          agentId={agentId}
          customAgentName={customAgentName}
          promptText={promptText}
          taskPhase={taskPhase}
          installReady={installReady}
          statusMessage={statusMessage}
          compiledCli={compiledCli}
          onSelectAgent={handleSelectAgent}
          onChangeCustomName={setCustomAgentName}
          onChangePrompt={setPromptText}
          onSimulateInstall={handleSimulateInstall}
          onDispatchPrompt={handleDispatchPrompt}
          onRandomizePrompt={handleRandomizePrompt}
          onClearStatus={() => {
            clearAgentTimers();
            setTaskPhase('idle');
            setStatusMessage('');
            setCompiledCli('');
            setHighlightedScaffold(null);
            setDuckBubbleText(null);
          }}
          slogan={
            <div data-landing-slogan aria-hidden={workbenchOpen} className="relative z-10 mx-auto w-[min(900px,calc(100vw-2rem))] text-center">
              <div className="slogan-cel-inner break-words">
                <p className="mb-2 inline-flex items-center justify-center gap-2 font-mono text-[11px] font-bold tracking-[0.22em] text-[#A63B24]">
                  <span aria-hidden="true" className="slogan-cel-spark">✦</span>
                  <span>
                    {lang === 'zh'
                      ? '可插拔 CLI 底座 · 技能卡热插拔 · 24H CRON 托管'
                      : 'PLUGGABLE CLI CORE · HOT-SWAPPABLE SKILLS · 24H CRON'}
                  </span>
                  <span aria-hidden="true" className="slogan-cel-spark slogan-cel-spark-alt">✦</span>
                </p>
                <h2 className="relative inline-block text-[clamp(1.65rem,4.1vw,2.9rem)] font-black leading-tight tracking-tight text-[#1C1B18]">
                  <span className="slogan-cel-jitter inline-block">
                    {lang === 'zh' ? (
                      <>
                        一套脚手架打底，技能插件<span className="text-[#D94322]">即插即拔</span>。
                      </>
                    ) : (
                      <>
                        One shared scaffold. <span className="text-[#D94322]">Hot-plug</span> any skill.
                      </>
                    )}
                  </span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 360 16"
                    preserveAspectRatio="none"
                    className="slogan-cel-underline mx-auto mt-0.5 block h-3 w-[82%] max-w-[380px] overflow-visible"
                  >
                    <path
                      d="M4 9 C 68 3, 140 13, 212 6 C 276 2, 326 11, 356 7"
                      fill="none"
                      stroke="#D94322"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeDasharray="6 4"
                    />
                  </svg>
                </h2>
                <p className="mx-auto mt-2.5 max-w-[560px] text-xs leading-relaxed text-[#5A554C] sm:text-sm">
                  {lang === 'zh'
                    ? '选顺手的 Agent 当司机，拖入「自我视奸日报」或「视频总结」热插拔开跑——也能按同一契约扩展自己的 Skill，交给云端 24 小时交卷。'
                    : 'Pick any Agent as driver, hot-plug Daily Casebook or Video Digest straight into the core—or wire your own skill onto the same 24h Cron scaffold.'}
                </p>
                <p className="mt-2 font-mono text-[10px] tracking-wider text-[#8C8578]">
                  {lang === 'zh'
                    ? '浏览器内纯演示 · 点下方「模拟安装」展开脚手架与热插拔插槽'
                    : 'Browser-only demo · Click Install below to open scaffold & hot-plug bays'}
                </p>
              </div>
            </div>
          }
        />
      </div>

      {/* CENTER: OPEN MECHANICAL SKILLS CORE (Centered in the middle of the page) */}
      <div ref={landingScaffoldRef} data-landing-scaffold inert={!workbenchOpen} aria-hidden={!workbenchOpen} className="relative z-10 lg:absolute lg:left-1/2 lg:top-1/2 lg:-translate-x-1/2 lg:-translate-y-1/2 lg:w-[540px] xl:w-[600px]">

        <div
          ref={coreDropRef}
          data-drop-zone="skills-core"
          data-socket-hub
          data-blueprint-shell
          onPointerDown={handleCorePointerDown}
          onPointerMove={handleCorePointerMove}
          onPointerUp={handleCorePointerUp}
          onPointerCancel={handleCorePointerUp}
          style={{
            transform: `translate(${coreDragOffset.x}px, ${coreDragOffset.y}px)`,
            transition: isCoreDragging ? 'none' : 'transform 450ms cubic-bezier(0.175, 0.885, 0.32, 1.275), border-color 200ms, box-shadow 200ms',
          }}
          className={`relative rounded-xl border-[1.5px] bg-[#FFFDF8]/95 p-3.5 cursor-grab active:cursor-grabbing hover:border-[#D94322] hover:shadow-[5px_5px_0px_#1C1B18] ${
            overCore
              ? 'border-[#D94322] shadow-[6px_6px_0px_#D94322]'
              : 'border-[#1C1B18]/85 shadow-[3px_3px_0px_#1C1B18]'
          }`}
        >
          <svg data-blueprint-outline className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
            <rect x=".25" y=".35" width="99.5" height="99.3" rx="2" pathLength="1" fill="none" stroke="#1C1B18" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
          {installPose && (
            <div data-core-pose className="pointer-events-none absolute inset-0 z-20 rounded-xl" aria-hidden="true">
              <div className="absolute inset-[3px] overflow-hidden rounded-[9px]">
                <div className="absolute inset-0 rounded-[9px] border-[1.5px] border-dashed border-[#B45309]/45" />
                <div className="core-pose-scan absolute inset-x-0 top-0 h-10 bg-[linear-gradient(to_bottom,rgba(180,83,9,0)_0%,rgba(180,83,9,0.14)_50%,rgba(180,83,9,0)_100%)]" />
              </div>
              <span className="core-pose-tag absolute -bottom-[9px] left-5 rounded border-[1.5px] border-[#B45309] bg-[#FFFDF8] px-1.5 py-[1px] font-mono text-[9.5px] font-bold tracking-[0.08em] text-[#B45309]">
                {lang === 'zh' ? '装配姿态' : 'ASSEMBLY POSE'}
              </span>
            </div>
          )}
          {/* Core Header Row: Shared Scaffold Title + Bot.dot Cron Clock + 2-Skill Counter */}
          <div data-blueprint-header className="relative flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Cog className="h-4 w-4 text-[#D94322] shrink-0" />
              <h2 className="text-sm font-extrabold text-[#1C1B18] truncate">
                <span className="sm:hidden">{t.colScaffold.titleShort}</span>
                <span className="hidden sm:inline">{t.colScaffold.title}</span>
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenDeployModal}
                title={lang === 'zh' ? '查看 24h Bot.dot 挂机指南' : 'Open 24h Bot Hosting Guide'}
                className="inline-flex min-h-[26px] items-center gap-1 rounded border border-dashed border-[#1C1B18]/30 bg-[#FFFDF8]/85 px-2 py-1 font-mono text-[11px] font-bold text-[#1C1B18] tabular-nums cursor-pointer hover:border-[#B45309] hover:text-[#B45309]"
              >
                <Clock className="h-3 w-3 text-[#B45309]" />
                <span>{clockStr}</span>
                <span className="text-[10px] font-sans font-semibold text-[#5A554C]">
                  {nightActive
                    ? lang === 'zh'
                      ? '夜班'
                      : 'Night'
                    : lang === 'zh'
                      ? '日班'
                      : 'Day'}
                </span>
              </button>
              <span className="font-mono text-xs font-bold text-[#D94322] tabular-nums">
                {skillMountedCount}/2
              </span>
              <button
                type="button"
                onClick={cyclePanelMode}
                data-panel-mode={panelMode}
                aria-label={`${t.colScaffold.modes[panelMode]} · ${t.colScaffold.modeCycle}`}
                title={`${t.colScaffold.modes[panelMode]} · ${t.colScaffold.modeCycle}`}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] pl-[3px] pr-1 shadow-[1.5px_1.5px_0_#1C1B18] transition-[box-shadow,transform] duration-100 cursor-pointer hover:shadow-[2.5px_2.5px_0_#1C1B18] active:translate-x-[1.5px] active:translate-y-[1.5px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94322]"
              >
                <span
                  key={panelMode}
                  className={`animate-artifact-pop inline-flex h-5 w-5 items-center justify-center rounded ${
                    panelMode === 'turbo'
                      ? 'bg-[#D94322] text-[#FFFDF8]'
                      : panelMode === 'install'
                        ? 'bg-[#B45309] text-[#FFFDF8]'
                        : 'bg-[#1C1B18] text-[#FAF6EE]'
                  }`}
                >
                  <ModeIcon className="h-3 w-3" />
                </span>
                <span aria-hidden="true" className="flex flex-col items-center gap-[2px] pr-0.5">
                  {PANEL_MODE_ORDER.map((mode) => (
                    <span
                      key={mode}
                      className={`block h-[3px] w-[3px] rounded-full transition-colors duration-150 ${
                        panelMode === mode ? 'bg-[#1C1B18]' : 'bg-[#1C1B18]/20'
                      }`}
                    />
                  ))}
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenTerminalModal}
                className="inline-flex min-h-[26px] items-center gap-1 rounded border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] px-2 py-1 text-[11px] font-bold text-[#1C1B18] whitespace-nowrap cursor-pointer hover:bg-[#1C1B18] hover:text-[#FAF6EE] transition-colors"
              >
                <Terminal className="h-3 w-3" />
                <span>CLI</span>
              </button>
            </div>
          </div>

          {/* Adaptive-Squeeze Mechanical Gearbox: Full-Panel by Default, Squeezes Smoothly as Rows Draw In */}
          <div
            data-mechanical-gearbox
            data-blueprint-bay
            className={`mt-2 rounded-lg border border-dashed border-[#1C1B18]/35 bg-[#FFFDF8]/45 transition-[height] duration-300 ease-out ${
              revealedScaffoldCount === 0
                ? 'h-[304px] sm:h-[322px]'
                : revealedScaffoldCount <= 3
                  ? 'h-[234px] sm:h-[250px] mb-2'
                  : 'h-[168px] sm:h-[186px] mb-2'
            }`}
          >
            <ScallionDuckStage
              lang={lang}
              activePlugins={activePlugins}
              speedMode={speedMode}
              isRunning={isRunning}
              isNight={nightActive}
              clockStr={clockStr}
              simulatedMinutes={simulatedMinutes}
              mascotForm={
                // The install pose always shows the commander mascot (the
                // chin-resting build overseer), even after the scaffold is
                // complete and the tricycle would normally have taken over.
                panelMode === 'install' ||
                revealedScaffoldCount < 6 ||
                installedPlugins.length === 0 ||
                taskPhase === 'installing'
                  ? 'commander'
                  : 'tricycle'
              }
              externalTurbo={taskPhase === 'dispatching' || taskPhase === 'running'}
              externalBubbleText={duckBubbleText}
              standbyEmpty={revealedScaffoldCount === 0}
              onBoostPulse={onBumpPulse}
              mode={panelMode}
              onCycleMode={cyclePanelMode}
            />
          </div>

          {/* Interactive Shared Scaffolding Matrix (Hidden until Install/Simulation, Draws Row-by-Row!) */}
          {revealedScaffoldCount > 0 && (
            <div className="animate-scaffold-draw rounded-lg bg-[#FFFDF8]/92 px-3 py-2.5 border border-[#1C1B18]/20 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="font-bold text-[#1C1B18]">
                  {lang === 'zh'
                    ? `共有脚手架矩阵（${revealedScaffoldCount}/6 底座模块就绪）`
                    : `Shared Host Scaffolding (${revealedScaffoldCount}/6 Ready)`}
                </span>
                <span className="text-[#8C8578]">
                  {lang === 'zh' ? '点击任意模块查看源码与 CLI →' : 'Click any module to inspect →'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {revealedScaffoldCount >= 1 && (
                  <button
                    type="button"
                    data-scaffold-module="bili-cli"
                    onClick={() => {
                      playStampSound();
                      onOpenScaffoldModal('bili-cli');
                    }}
                    className={`animate-scaffold-draw group rounded-md border-[1.5px] px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#D94322] hover:bg-[#FFFDF8] hover:shadow-[2.5px_2.5px_0px_#D94322] focus-visible:outline-2 focus-visible:outline-[#D94322] cursor-pointer ${
                      highlightedScaffold === 'bili-cli'
                        ? '-translate-y-0.5 border-[#D94322] bg-[#FFFDF8] shadow-[2.5px_2.5px_0px_#D94322]'
                        : 'border-[#1C1B18]/35 bg-[#FAF6EE]/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-[#1C1B18]">
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <TerminalSquare className="h-3.5 w-3.5 text-[#D94322] shrink-0" />
                        <span className="truncate group-hover:text-[#D94322] transition-colors">
                          {lang === 'zh' ? 'bili-cli 隔离' : 'bili-cli Auth'}
                        </span>
                      </span>
                      <ArrowUpRight className="h-3 w-3 text-[#8C8578] group-hover:text-[#D94322] transition-colors shrink-0" />
                    </div>
                    <p className="mt-0.5 text-[10px] leading-tight text-[#5A554C] truncate">
                      {lang === 'zh'
                        ? '--auth-home / --state 隔离'
                        : 'bili / bili-report isolation'}
                    </p>
                  </button>
                )}

                {revealedScaffoldCount >= 2 && (
                  <button
                    type="button"
                    data-scaffold-module="asr"
                    onClick={() => {
                      playStampSound();
                      onOpenScaffoldModal('asr');
                    }}
                    className={`animate-scaffold-draw group rounded-md border-[1.5px] px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#235789] hover:bg-[#FFFDF8] hover:shadow-[2.5px_2.5px_0px_#235789] focus-visible:outline-2 focus-visible:outline-[#235789] cursor-pointer ${
                      highlightedScaffold === 'asr'
                        ? '-translate-y-0.5 border-[#235789] bg-[#FFFDF8] shadow-[2.5px_2.5px_0px_#235789]'
                        : 'border-[#1C1B18]/35 bg-[#FAF6EE]/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-[#1C1B18]">
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <Mic className="h-3.5 w-3.5 text-[#235789] shrink-0" />
                        <span className="truncate group-hover:text-[#235789] transition-colors">
                          {lang === 'zh' ? 'ASR 语音识别' : 'ASR Speech'}
                        </span>
                      </span>
                      <ArrowUpRight className="h-3 w-3 text-[#8C8578] group-hover:text-[#235789] transition-colors shrink-0" />
                    </div>
                    <p className="mt-0.5 text-[10px] leading-tight text-[#5A554C] truncate">
                      {lang === 'zh'
                        ? 'faster-whisper + 字幕提取'
                        : 'faster-whisper int8 + captions'}
                    </p>
                  </button>
                )}

                {revealedScaffoldCount >= 3 && (
                  <button
                    type="button"
                    data-scaffold-module="media-tools"
                    onClick={() => {
                      playStampSound();
                      onOpenScaffoldModal('media-tools');
                    }}
                    className={`animate-scaffold-draw group rounded-md border-[1.5px] px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#1D6F42] hover:bg-[#FFFDF8] hover:shadow-[2.5px_2.5px_0px_#1D6F42] focus-visible:outline-2 focus-visible:outline-[#1D6F42] cursor-pointer ${
                      highlightedScaffold === 'media-tools'
                        ? '-translate-y-0.5 border-[#1D6F42] bg-[#FFFDF8] shadow-[2.5px_2.5px_0px_#1D6F42]'
                        : 'border-[#1C1B18]/35 bg-[#FAF6EE]/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-[#1C1B18]">
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <Film className="h-3.5 w-3.5 text-[#1D6F42] shrink-0" />
                        <span className="truncate group-hover:text-[#1D6F42] transition-colors">
                          {lang === 'zh' ? 'FFmpeg / OCR / 3D' : 'Media & 3D'}
                        </span>
                      </span>
                      <ArrowUpRight className="h-3 w-3 text-[#8C8578] group-hover:text-[#1D6F42] transition-colors shrink-0" />
                    </div>
                    <p className="mt-0.5 text-[10px] leading-tight text-[#5A554C] truncate">
                      {lang === 'zh'
                        ? 'ffmpeg · tesseract · blender'
                        : 'ffmpeg · tesseract · blender'}
                    </p>
                  </button>
                )}

                {revealedScaffoldCount >= 4 && (
                  <button
                    type="button"
                    data-scaffold-module="cron-daemon"
                    onClick={() => {
                      playStampSound();
                      onOpenScaffoldModal('cron-daemon');
                    }}
                    className={`animate-scaffold-draw group rounded-md border-[1.5px] px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#B45309] hover:bg-[#FFFDF8] hover:shadow-[2.5px_2.5px_0px_#B45309] focus-visible:outline-2 focus-visible:outline-[#B45309] cursor-pointer ${
                      highlightedScaffold === 'cron-daemon'
                        ? '-translate-y-0.5 border-[#B45309] bg-[#FFFDF8] shadow-[2.5px_2.5px_0px_#B45309]'
                        : 'border-[#1C1B18]/35 bg-[#FAF6EE]/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-[#1C1B18]">
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <Clock className="h-3.5 w-3.5 text-[#B45309] shrink-0" />
                        <span className="truncate group-hover:text-[#B45309] transition-colors">
                          {lang === 'zh' ? '24h Cron 托管' : '24h Cron'}
                        </span>
                      </span>
                      <ArrowUpRight className="h-3 w-3 text-[#8C8578] group-hover:text-[#B45309] transition-colors shrink-0" />
                    </div>
                    <p className="mt-0.5 text-[10px] leading-tight text-[#5A554C] truncate">
                      {lang === 'zh'
                        ? 'report_cron.py 离机接班'
                        : 'claim → send → commit'}
                    </p>
                  </button>
                )}

                {revealedScaffoldCount >= 5 && (
                  <button
                    type="button"
                    data-scaffold-module="stats-core"
                    onClick={() => {
                      playStampSound();
                      onOpenScaffoldModal('stats-core');
                    }}
                    className={`animate-scaffold-draw group rounded-md border-[1.5px] px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#D94322] hover:bg-[#FFFDF8] hover:shadow-[2.5px_2.5px_0px_#D94322] focus-visible:outline-2 focus-visible:outline-[#D94322] cursor-pointer ${
                      highlightedScaffold === 'stats-core'
                        ? '-translate-y-0.5 border-[#D94322] bg-[#FFFDF8] shadow-[2.5px_2.5px_0px_#D94322]'
                        : 'border-[#1C1B18]/35 bg-[#FAF6EE]/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-[#1C1B18]">
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <BarChart3 className="h-3.5 w-3.5 text-[#D94322] shrink-0" />
                        <span className="truncate group-hover:text-[#D94322] transition-colors">
                          {lang === 'zh' ? '采样与统计底座' : 'Stats Core'}
                        </span>
                      </span>
                      <ArrowUpRight className="h-3 w-3 text-[#8C8578] group-hover:text-[#D94322] transition-colors shrink-0" />
                    </div>
                    <p className="mt-0.5 text-[10px] leading-tight text-[#5A554C] truncate">
                      {lang === 'zh'
                        ? 'snapshot-v1 + bili-report/v1'
                        : 'snapshot-v1 + report_core'}
                    </p>
                  </button>
                )}

                {revealedScaffoldCount >= 6 && (
                  <button
                    type="button"
                    data-scaffold-module="render-bundle"
                    onClick={() => {
                      playStampSound();
                      onOpenScaffoldModal('render-bundle');
                    }}
                    className={`animate-scaffold-draw group rounded-md border-[1.5px] px-2.5 py-1.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#1D6F42] hover:bg-[#FFFDF8] hover:shadow-[2.5px_2.5px_0px_#1D6F42] focus-visible:outline-2 focus-visible:outline-[#1D6F42] cursor-pointer ${
                      highlightedScaffold === 'render-bundle'
                        ? '-translate-y-0.5 border-[#1D6F42] bg-[#FFFDF8] shadow-[2.5px_2.5px_0px_#1D6F42]'
                        : 'border-[#1C1B18]/35 bg-[#FAF6EE]/85'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-[#1C1B18]">
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <Layers className="h-3.5 w-3.5 text-[#1D6F42] shrink-0" />
                        <span className="truncate group-hover:text-[#1D6F42] transition-colors">
                          {lang === 'zh' ? '多端渲染与复盘' : 'Render & Bundle'}
                        </span>
                      </span>
                      <ArrowUpRight className="h-3 w-3 text-[#8C8578] group-hover:text-[#1D6F42] transition-colors shrink-0" />
                    </div>
                    <p className="mt-0.5 text-[10px] leading-tight text-[#5A554C] truncate">
                      {lang === 'zh'
                        ? '四件套手账 + agent_evidence'
                        : 'PNG/HTML/MD/JSON + evidence'}
                    </p>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Plugin tray: under the scaffold the two skill cards flow as an adaptive grid
          (1 column on phones, 2 side-by-side from sm). On lg it collapses to
          `contents`, so both cartridges stay absolutely positioned & freely draggable. */}
      <div data-plugin-tray className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:contents">

      {/* FREELY 2D-DRAGGABLE PLUGIN CARTRIDGE 1: Casebook (Hidden until Downloaded/Installed!) */}
      {installedPlugins.includes('casebook') && (
      <div
        data-plugin-cartridge="casebook"
        style={
          isDesktop
            ? spawningPlugin === 'casebook'
              ? {
                  transform: 'translate(calc(-50% + 0px), calc(-50% + 20px)) scale(0.35)',
                  opacity: 0,
                  pointerEvents: 'none',
                }
              : {
                  transform: `translate(calc(-50% + ${casebookPos.x}px), calc(-50% + ${casebookPos.y}px)) scale(1)`,
                  opacity: 1,
                }
            : undefined
        }
        className={`${!isDesktop ? 'animate-scaffold-draw ' : ''}lg:absolute lg:left-1/2 lg:top-1/2 lg:w-[296px] ${
          isDraggingPlugin('casebook')
            ? 'z-30'
            : `${frontPlugin === 'casebook' ? 'z-25' : 'z-20'} transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]`
        }`}
      >
      <article
        data-socket-plugin="casebook"
        onPointerMoveCapture={moveScout}
        onPointerLeave={resetScout}
        onPointerDown={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest('button')) return;
          startDrag(
            {
              kind: 'plugin',
              id: 'casebook',
              currentlyMounted: isCasebookMounted,
              originOffset: casebookPos,
            },
            e
          );
        }}
        onClick={(e) => {
          if (suppressNextClickRef.current) return;
          const target = e.target as HTMLElement;
          if (target.closest('button')) return;
          onOpenPluginModal('casebook');
        }}
        className={`group plugin-skill-card drafting-paper relative overflow-hidden rounded-xl px-4 py-3.5 select-none cursor-pointer w-full ${
          isDraggingPlugin('casebook')
            ? overCore
              ? 'cursor-grabbing shadow-[6px_6px_0px_#D94322] ring-2 ring-[#D94322]'
              : 'cursor-grabbing shadow-[5px_5px_0px_#1C1B18] ring-2 ring-[#D94322]/75'
            : 'transition-[background-color,border-color,box-shadow] duration-200'
        } ${
          isCasebookMounted
            ? 'ink-box bg-[#FFFDF8] hover:border-[#D94322] hover:shadow-[5px_5px_0px_#D94322]'
            : 'border-[1.5px] border-dashed border-[#1C1B18]/45 bg-[#F4EEE1]/90 hover:border-[#D94322] hover:shadow-[4px_4px_0px_#1C1B18]'
        }`}
      >
        {cordStrainRail('casebook', '#D94322')}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              aria-label={
                lang === 'zh' ? '拖拽刷案簿插件至画布或核心' : 'Drag Casebook module'
              }
              onPointerDown={(e) => {
                e.stopPropagation();
                startDrag(
                  {
                    kind: 'plugin',
                    id: 'casebook',
                    currentlyMounted: isCasebookMounted,
                    originOffset: casebookPos,
                  },
                  e
                );
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8C8578] hover:text-[#1C1B18] cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripHorizontal className="h-3.5 w-3.5" />
            </button>
            <h2 className="text-[15px] font-extrabold tracking-tight text-[#1C1B18] truncate">
              <button
                type="button"
                onClick={() => onOpenPluginModal('casebook')}
                className="text-left group-hover:text-[#D94322] hover:underline decoration-[#D94322] underline-offset-2 cursor-pointer transition-colors"
              >
                {t.colPlugins.casebookTitle}
              </button>
            </h2>
          </div>

          <button
            type="button"
            aria-pressed={isCasebookMounted}
            onClick={() => onTogglePlugin('casebook')}
            className={`inline-flex min-h-[26px] items-center gap-1 rounded border-[1.5px] border-[#1C1B18] px-2 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              isCasebookMounted
                ? 'bg-[#D94322] text-[#FFFDF8]'
                : 'bg-[#FFFDF8] text-[#1C1B18] hover:bg-[#F4EEE1]'
            }`}
          >
            <Plug className="h-3 w-3" />
            <span>{isCasebookMounted ? t.colPlugins.mounted : lang === 'zh' ? '插接' : 'Plug'}</span>
          </button>
        </div>

        <div className="relative z-10 mt-2.5 space-y-1">
          <p className="text-[13px] font-bold leading-snug text-[#1C1B18]">
            {t.colPlugins.casebookHook}
          </p>
          <p className="text-[12.5px] leading-[1.55] text-[#5A554C]">
            {t.colPlugins.casebookDesc}
          </p>
        </div>

        <PluginCardPreview id="casebook" lang={lang} />

        {/* Tucked Casebook Period Presets */}
        <div className="relative z-10 mt-2.5 flex items-center justify-between border-t border-dashed border-[#1C1B18]/18 pt-2">
          <span className="text-[11px] font-semibold text-[#8C8578]">
            {lang === 'zh' ? '周期' : 'Period'}
          </span>
          <div className="flex items-center gap-0.5">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                data-drag-preset={`period-${p}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  startDrag({ kind: 'period', value: p }, e);
                }}
                onClick={() => {
                  if (suppressNextClickRef.current) return;
                  onChangePeriod(p);
                }}
                className={`inline-flex min-h-[26px] items-center rounded px-1.5 py-1 text-[11.5px] font-bold transition-colors cursor-grab active:cursor-grabbing whitespace-nowrap ${
                  casebookPeriod === p
                    ? 'border border-[#1C1B18] bg-[#FAF6EE] text-[#D94322]'
                    : 'border border-transparent text-[#5A554C] hover:text-[#1C1B18]'
                }`}
              >
                {t.periods[p]}
              </button>
            ))}
          </div>
        </div>
      </article>

      {/* External Floating Output Artifact Capsules outside Casebook Card */}
      {(generatingPlugins.includes('casebook') ||
        ((revealedArtifacts.casebook ?? 0) > 0 && Boolean(artifactBatches.casebook))) && (
        <div
          data-artifact-tray="casebook"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="relative mt-2 flex flex-wrap items-center justify-center gap-1.5 px-1"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 h-2 border-l-[1.5px] border-dashed border-[#1D6F42]/60"
          />
          {generatingPlugins.includes('casebook') && (revealedArtifacts.casebook ?? 0) === 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#1D6F42]/50 bg-[#FFFDF8] px-2.5 py-1 text-[10.5px] font-bold text-[#1D6F42] shadow-[1.5px_1.5px_0_#1D6F42]">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>{lang === 'zh' ? '流水线出件中…' : 'Emitting…'}</span>
            </span>
          )}
          {(artifactBatches.casebook?.items ?? [])
            .slice(0, revealedArtifacts.casebook ?? 0)
            .map((item) => {
              const Icon = ARTIFACT_FORMAT_ICONS[item.format];
              const unseen = !seenArtifactIds[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  data-artifact-btn={item.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    playStampSound();
                    setSeenArtifactIds((prev) => ({ ...prev, [item.id]: true }));
                    setArtifactPreview({ pluginId: 'casebook', artifactId: item.id });
                  }}
                  className="animate-artifact-pop group/art inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] px-2.5 py-1 text-[10.5px] font-extrabold text-[#1C1B18] shadow-[2px_2px_0_#1C1B18] hover:-translate-y-0.5 hover:bg-[#1C1B18] hover:text-[#FAF6EE] cursor-pointer transition-all"
                >
                  <Icon
                    className="h-3 w-3 shrink-0"
                    style={{ color: item.accentColor }}
                  />
                  <span>{lang === 'zh' ? item.shortLabelZh : item.shortLabelEn}</span>
                  {unseen && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[#D94322] shrink-0"
                    />
                  )}
                </button>
              );
            })}
        </div>
      )}
      </div>
      )}

      {/* (Only 2 real Skills exist in scroll-casebook: casebook & video-digest, plus standalone cron-daemon below) */}

      {/* FREELY 2D-DRAGGABLE PLUGIN CARTRIDGE 2: Video Digest (Hidden until Downloaded/Installed!) */}
      {installedPlugins.includes('video-digest') && (
      <div
        data-plugin-cartridge="video-digest"
        style={
          isDesktop
            ? spawningPlugin === 'video-digest'
              ? {
                  transform: 'translate(calc(-50% + 0px), calc(-50% + 20px)) scale(0.35)',
                  opacity: 0,
                  pointerEvents: 'none',
                }
              : {
                  transform: `translate(calc(-50% + ${videoPos.x}px), calc(-50% + ${videoPos.y}px)) scale(1)`,
                  opacity: 1,
                }
            : undefined
        }
        className={`${!isDesktop ? 'animate-scaffold-draw ' : ''}lg:absolute lg:left-1/2 lg:top-1/2 lg:w-[296px] ${
          isDraggingPlugin('video-digest')
            ? 'z-30'
            : `${frontPlugin === 'video-digest' ? 'z-25' : 'z-20'} transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]`
        }`}
      >
      <article
        data-socket-plugin="video-digest"
        onPointerMoveCapture={moveScout}
        onPointerLeave={resetScout}
        onPointerDown={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest('button')) return;
          startDrag(
            {
              kind: 'plugin',
              id: 'video-digest',
              currentlyMounted: isVideoMounted,
              originOffset: videoPos,
            },
            e
          );
        }}
        onClick={(e) => {
          if (suppressNextClickRef.current) return;
          const target = e.target as HTMLElement;
          if (target.closest('button')) return;
          onOpenPluginModal('video-digest');
        }}
        className={`group plugin-skill-card drafting-paper relative overflow-hidden rounded-xl px-4 py-3.5 select-none cursor-pointer w-full ${
          isDraggingPlugin('video-digest')
            ? overCore
              ? 'cursor-grabbing shadow-[6px_6px_0px_#D94322] ring-2 ring-[#D94322]'
              : 'cursor-grabbing shadow-[5px_5px_0px_#1C1B18] ring-2 ring-[#235789]'
            : 'transition-[background-color,border-color,box-shadow] duration-200'
        } ${
          isVideoMounted
            ? 'ink-box bg-[#FFFDF8] hover:border-[#235789] hover:shadow-[5px_5px_0px_#235789]'
            : 'border-[1.5px] border-dashed border-[#1C1B18]/45 bg-[#F4EEE1]/90 hover:border-[#235789] hover:shadow-[4px_4px_0px_#1C1B18]'
        }`}
      >
        <StudyCardScanOverlay />
        {cordStrainRail('video-digest', '#235789')}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              aria-label={
                lang === 'zh' ? '拖拽视频总结插件至画布或核心' : 'Drag Video Digest module'
              }
              onPointerDown={(e) => {
                e.stopPropagation();
                startDrag(
                  {
                    kind: 'plugin',
                    id: 'video-digest',
                    currentlyMounted: isVideoMounted,
                    originOffset: videoPos,
                  },
                  e
                );
              }}
              className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8C8578] hover:text-[#1C1B18] cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripHorizontal className="h-3.5 w-3.5" />
            </button>
            <h2 className="text-[15px] font-extrabold tracking-tight text-[#1C1B18] truncate">
              <button
                type="button"
                onClick={() => onOpenPluginModal('video-digest')}
                className="text-left group-hover:text-[#235789] hover:underline decoration-[#235789] underline-offset-2 cursor-pointer transition-colors"
              >
                {t.colPlugins.videoTitle}
              </button>
            </h2>
          </div>

          <button
            type="button"
            aria-pressed={isVideoMounted}
            onClick={() => onTogglePlugin('video-digest')}
            className={`inline-flex min-h-[26px] items-center gap-1 rounded border-[1.5px] border-[#1C1B18] px-2 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              isVideoMounted
                ? 'bg-[#235789] text-[#FFFDF8]'
                : 'bg-[#FFFDF8] text-[#1C1B18] hover:bg-[#F4EEE1]'
            }`}
          >
            <Plug className="h-3 w-3" />
            <span>{isVideoMounted ? t.colPlugins.mounted : lang === 'zh' ? '插接' : 'Plug'}</span>
          </button>
        </div>

        <div className="relative z-10 mt-2.5 space-y-1">
          <p className="text-[13px] font-bold leading-snug text-[#1C1B18]">
            {t.colPlugins.videoHook}
          </p>
          <p className="text-[12.5px] leading-[1.55] text-[#5A554C]">
            {t.colPlugins.videoDesc}
          </p>
        </div>

        <PluginCardPreview id="video-digest" lang={lang} />

        {/* Tucked Video Presets */}
        <div className="relative z-10 mt-2.5 flex flex-wrap items-center justify-between gap-1 border-t border-dashed border-[#1C1B18]/18 pt-2">
          {VIDEO_PRESETS.map((vp) => (
            <button
              key={vp}
              type="button"
              data-drag-preset={`video-${vp}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                startDrag({ kind: 'video-preset', value: vp }, e);
              }}
              onClick={() => {
                if (suppressNextClickRef.current) return;
                onChangeVideoPreset(vp);
              }}
              className={`inline-flex min-h-[26px] items-center rounded px-1.5 py-1 text-[11.5px] font-semibold transition-colors cursor-grab active:cursor-grabbing whitespace-nowrap ${
                videoPreset === vp
                  ? 'border border-[#1C1B18] bg-[#FAF6EE] text-[#235789]'
                  : 'border border-transparent text-[#5A554C] hover:text-[#1C1B18]'
              }`}
            >
              {t.colPlugins.videoPresets[vp]}
            </button>
          ))}
        </div>
      </article>

      {/* External Floating Output Artifact Capsules outside Video Digest Card */}
      {(generatingPlugins.includes('video-digest') ||
        ((revealedArtifacts['video-digest'] ?? 0) > 0 &&
          Boolean(artifactBatches['video-digest']))) && (
        <div
          data-artifact-tray="video-digest"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="relative mt-2 flex flex-wrap items-center justify-center gap-1.5 px-1"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 h-2 border-l-[1.5px] border-dashed border-[#1D6F42]/60"
          />
          {generatingPlugins.includes('video-digest') &&
            (revealedArtifacts['video-digest'] ?? 0) === 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#1D6F42]/50 bg-[#FFFDF8] px-2.5 py-1 text-[10.5px] font-bold text-[#1D6F42] shadow-[1.5px_1.5px_0_#1D6F42]">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>{lang === 'zh' ? '流水线出件中…' : 'Emitting…'}</span>
              </span>
            )}
          {(artifactBatches['video-digest']?.items ?? [])
            .slice(0, revealedArtifacts['video-digest'] ?? 0)
            .map((item) => {
              const Icon = ARTIFACT_FORMAT_ICONS[item.format];
              const unseen = !seenArtifactIds[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  data-artifact-btn={item.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    playStampSound();
                    setSeenArtifactIds((prev) => ({ ...prev, [item.id]: true }));
                    setArtifactPreview({ pluginId: 'video-digest', artifactId: item.id });
                  }}
                  className="animate-artifact-pop group/art inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] px-2.5 py-1 text-[10.5px] font-extrabold text-[#1C1B18] shadow-[2px_2px_0_#1C1B18] hover:-translate-y-0.5 hover:bg-[#1C1B18] hover:text-[#FAF6EE] cursor-pointer transition-all"
                >
                  <Icon
                    className="h-3 w-3 shrink-0"
                    style={{ color: item.accentColor }}
                  />
                  <span>{lang === 'zh' ? item.shortLabelZh : item.shortLabelEn}</span>
                  {unseen && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[#235789] shrink-0"
                    />
                  )}
                </button>
              );
            })}
        </div>
      )}
      </div>
      )}

      </div>

      {/* Floating Ghost only when dragging Preset / Format Stamp onto Core */}
      {dragSession && dragSession.isDragging && dragSession.token.kind !== 'plugin' && (
        <div
          aria-hidden="true"
          style={{
            left: dragSession.x,
            top: dragSession.y,
            transform: 'translate(-50%, -50%) rotate(-3deg)',
          }}
          className={`pointer-events-none fixed z-50 rounded-md border-[1.5px] px-3 py-1.5 text-xs font-extrabold shadow-[3px_3px_0px_#1C1B18] whitespace-nowrap ${
            overCore
              ? 'border-[#D94322] bg-[#D94322] text-[#FFFDF8]'
              : 'border-[#1C1B18] bg-[#FFFDF8] text-[#1C1B18]'
          }`}
        >
          {getDragGhostLabel()}
          {overCore ? (lang === 'zh' ? ' · 松手盖章生效' : ' · Drop Stamp') : ''}
        </div>
      )}

      <GuidedTutorialModal
        open={tutorialOpen}
        lang={lang}
        onClose={() => {
          markGuideSeen();
          onChangeTutorialOpen(false);
        }}
      />

      <ArtifactPreviewModal
        batch={artifactPreview ? artifactBatches[artifactPreview.pluginId] ?? null : null}
        initialArtifactId={artifactPreview?.artifactId ?? null}
        lang={lang}
        onClose={() => setArtifactPreview(null)}
      />
    </section>
  );
}

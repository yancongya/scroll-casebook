import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Clock,
  Cog,
  Download,
  Film,
  Languages,
  Layers,
  Mic,
  Play,
  RotateCcw,
  Terminal,
  TerminalSquare,
  Zap,
} from 'lucide-react';
import {
  GithubFocusPreset,
  Lang,
  PeriodPreset,
  PluginId,
  ScaffoldModuleId,
  ScaffoldOptions,
  VideoPreset,
} from '../data/casebookData';
import {
  GeneratedArtifactBatch,
  generatePluginArtifacts,
} from '../data/mockArtifacts';
import { getCopy } from '../data/i18n';
import {
  clampOffset2D,
  computeAdaptiveExpandLayout,
  computeEdgeGapToCore,
  computePullDamping,
  computeThresholdStep,
  CONNECT_LOCK_HOLD_MS,
  CORD_SNAP_HOLD_MS,
  DEFAULT_PLUGIN_DOCK_SIDES,
  DEFAULT_PLUGIN_OFFSETS,
  DockSide,
  DragSession,
  DragToken,
  getUnpluggedEjectOffset,
  getUsbCompactDimensions,
  getUsbFlushDockOffset,
  isPointInDropZone,
  Offset2D,
  resolveDockSide,
  SNAP_ACCEPT_GAP,
  USB_EXPANDED_ESTIMATED_HEIGHT,
  USB_EXPANDED_WIDTH,
  USB_PORT_ANCHOR_Y,
  USB_PULL_UNPLUG_DISTANCE,
} from '../utils/dragDropHelpers';
import {
  formatSimulatedClock,
  isNightWindow,
  PipelineBuildResult,
} from '../utils/pipelineBuilder';
import {
  playCableSnapSound,
  playConnectReadyChime,
  playConnectThresholdTick,
  playDisconnectThresholdTick,
  playDispatchSound,
  playDoneChime,
  playDuckHonkSound,
  playMagneticTick,
  playPlugSound,
  playScaffoldBuiltSound,
  playStampSound,
  playThresholdAbortSound,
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
import { PluginUsbDongle } from './PluginUsbDongle';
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
  githubFocus: GithubFocusPreset;
  onChangeGithubFocus: (focus: GithubFocusPreset) => void;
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
  githubFocus,
  onChangeGithubFocus,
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
  const isGithubMounted = activePlugins.includes('github-daily');

  const [isDesktop, setIsDesktop] = useState<boolean>(() => isRailLayout());
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1440,
    height: 820,
  });
  const [stageBounds, setStageBounds] = useState<{ maxX: number; maxY: number }>({
    maxX: 560,
    maxY: 290,
  });
  const [pluginOffsets, setPluginOffsets] = useState<Record<PluginId, Offset2D>>(
    DEFAULT_PLUGIN_OFFSETS
  );
  const [pluginDockSides, setPluginDockSides] = useState<Record<PluginId, DockSide>>(
    DEFAULT_PLUGIN_DOCK_SIDES
  );
  const [expandedPlugins, setExpandedPlugins] = useState<Record<PluginId, boolean>>({
    casebook: false,
    'video-digest': false,
    'github-daily': false,
  });
  const anyPluginExpanded =
    expandedPlugins.casebook || expandedPlugins['video-digest'] || expandedPlugins['github-daily'];

  const [dragSession, setDragSession] = useState<DragSession | null>(null);
  const [overCore, setOverCore] = useState(false);
  const [frontPlugin, setFrontPlugin] = useState<PluginId>('casebook');
  /** 0 → resting in socket, 1 → pulled past distance+time damping threshold and popped free. */
  const [cordStrain, setCordStrain] = useState(0);
  /** 0 → outside dock bay, 1 → held past magnetic connect lock threshold. */
  const [connectProgress, setConnectProgress] = useState(0);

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
      '早上 08:30 整理 GitHub PR 收件箱、贡献热力图、上游雷达与热榜推荐',
      '安装 scroll-casebook 并校验 6 大共有脚手架',
      '每周一自动抓取历史观看手账并生成 Markdown 研读快照',
      '复刻指定 Blender 3D 资产，目标阀值 88 分并启用 Goal 机制',
    ];
    const listEn = [
      'Generate quarterly Bilibili journal PNG daily at 08:30 via 24h Cron',
      'Extract BV video captions with ASR and build a mindmap study digest',
      'Compile my GitHub PR inbox, heatmap, upstream radar, and picks at 08:30',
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
  const [tutorialStepIdx, setTutorialStepIdx] = useState(0);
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
  const pluginPhaseStartedRef = useRef(false);
  const prevSnapActiveRef = useRef(false);
  const cordSnappedRef = useRef(false);
  /** Guards against a single pointerup being served by two live listeners (duplicate plug sound / toasts). */
  const dropHandledRef = useRef(false);
  /** Cable-strain dwell: the cord only gives way after being pinned at the edge. */
  const cordHoldTimerRef = useRef<number | null>(null);
  const cordStrainTickerRef = useRef<number | null>(null);
  const cordHoldStartRef = useRef(0);
  const disconnectLastStepRef = useRef(-1);
  const preStretchTriggeredRef = useRef(false);
  /** Connect-lock dwell: ascending magnetic coil ticks + ready chime inside snap bay. */
  const connectHoldTimerRef = useRef<number | null>(null);
  const connectTickerRef = useRef<number | null>(null);
  const connectHoldStartRef = useRef(0);
  const connectLockedRef = useRef(false);
  const connectLastStepRef = useRef(-1);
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
        setStageSize({ width: w, height: h });
        setStageBounds({
          maxX: Math.max(380, Math.floor(w / 2 - 96)),
          maxY: Math.max(250, Math.floor(h / 2 - 48)),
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
      setPluginDockSides(DEFAULT_PLUGIN_DOCK_SIDES);
      setExpandedPlugins({ casebook: false, 'video-digest': false, 'github-daily': false });
      setPromptText(getCopy(lang).deploySection.agentPrompt);
      setWorkbenchOpen(false);
      setInstallReady(false);
      setTutorialStepIdx(0);
      setTaskPhase('idle');
      pluginPhaseStartedRef.current = false;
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

  useEffect(() => {
    if (tutorialOpen) {
      setTutorialStepIdx(0);
    }
  }, [tutorialOpen]);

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
    const side: DockSide =
      id === 'casebook' ? 'left' : id === 'video-digest' ? 'right' : 'bottom';
    const coreHalfW = getCoreHalfWidth();
    const coreHalfH = getCoreHalfHeight();
    const coreOffY = getCoreCenterOffsetY();
    const dims = getUsbCompactDimensions(side);
    const seedOffset =
      side === 'bottom'
        ? { x: 0, y: coreOffY + coreHalfH + 100 }
        : { x: side === 'left' ? -(coreHalfW + 100) : coreHalfW + 100, y: coreOffY };
    const flush = clampOffset2D(
      getUsbFlushDockOffset(
        seedOffset,
        side,
        coreHalfW,
        coreHalfH,
        coreOffY,
        dims.width / 2,
        dims.height / 2
      ),
      stageBounds.maxX,
      stageBounds.maxY
    );
    setPluginDockSides((prev) => ({ ...prev, [id]: side }));
    setPluginOffsets((prev) => ({ ...prev, [id]: flush }));
    setExpandedPlugins((prev) => ({ ...prev, [id]: false }));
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
        lang === 'zh' ? '底层共有脚手架与三插件零改动接管' : 'Shared CLI core & 3 plugins seamlessly handed over',
        adapter.color
      );
    }
  };

  const handleResetMobile = () => {
    onReset();
    clearAgentTimers();
    setPluginOffsets(DEFAULT_PLUGIN_OFFSETS);
    setPluginDockSides(DEFAULT_PLUGIN_DOCK_SIDES);
    setExpandedPlugins({ casebook: false, 'video-digest': false, 'github-daily': false });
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
    pluginPhaseStartedRef.current = false;
  };

  const schedulePluginInstallPhase = (initialDelayMs: number) => {
    pluginPhaseStartedRef.current = true;
    const plugin1Start = initialDelayMs;
    const p1Tid = window.setTimeout(() => {
      setHighlightedScaffold(null);
      setStatusMessage(
        lang === 'zh'
          ? `${agentDisplayLabel} 正在下载并插接技能插件 (1/3): B站 · 观看日报`
          : `${agentDisplayLabel} installing plugin (1/3): Bilibili Daily`
      );
      setDuckBubbleText(lang === 'zh' ? '下载安装插件 1/3: B站日报!' : 'Installing Bilibili Daily 1/3!');
      spawnPluginWithPop('casebook', ['casebook']);
      addToast(
        lang === 'zh' ? '插件热插拔 · B站日报已接入' : 'Plugin Hot-Plug · Bilibili Daily Plugged',
        lang === 'zh' ? '只读快照、周期预设与四件套产物已就位' : 'Read-only snapshot & bundle online'
      );
    }, plugin1Start);
    agentTimersRef.current.push(p1Tid);

    const plugin2Start = plugin1Start + 620;
    const p2Tid = window.setTimeout(() => {
      setStatusMessage(
        lang === 'zh'
          ? `${agentDisplayLabel} 正在下载并插接技能插件 (2/3): 视频总结`
          : `${agentDisplayLabel} installing plugin (2/3): Video Digest`
      );
      setDuckBubbleText(
        lang === 'zh' ? '下载安装插件 2/3: 视频总结!' : 'Installing Video Digest 2/3!'
      );
      spawnPluginWithPop('video-digest', ['casebook', 'video-digest']);
      addToast(
        lang === 'zh' ? '插件热插拔 · 视频总结已接入' : 'Plugin Hot-Plug · Video Digest Plugged',
        lang === 'zh' ? '字幕 ASR 与结构化研读预设已就位' : 'ASR subtitles & structured study ready',
        '#235789'
      );
    }, plugin2Start);
    agentTimersRef.current.push(p2Tid);

    const plugin3Start = plugin2Start + 620;
    const p3Tid = window.setTimeout(() => {
      setStatusMessage(
        lang === 'zh'
          ? `${agentDisplayLabel} 正在下载并插接技能插件 (3/3): GitHub 日报`
          : `${agentDisplayLabel} installing plugin (3/3): GitHub Daily`
      );
      setDuckBubbleText(
        lang === 'zh' ? '下载安装插件 3/3: GitHub 日报!' : 'Installing GitHub Daily 3/3!'
      );
      spawnPluginWithPop('github-daily', ['casebook', 'video-digest', 'github-daily']);
      addToast(
        lang === 'zh' ? '插件热插拔 · GitHub 日报已接入' : 'Plugin Hot-Plug · GitHub Daily Plugged',
        lang === 'zh' ? 'PR 队列、52 周贡献热力与上游雷达已就位' : 'PR triage, 52w heatmap & radar ready',
        '#1D6F42'
      );
    }, plugin3Start);
    agentTimersRef.current.push(p3Tid);

    const finishId = window.setTimeout(() => {
      setHighlightedScaffold(null);
      setTaskPhase('done');
      setInstallReady(true);
      applyPanelMode(speedMode === '60x' ? 'turbo' : 'run');
      playDoneChime();
      onBumpPulse();
      setStatusMessage(
        lang === 'zh'
          ? `${agentDisplayLabel} 安装体检通过 · 6 大脚手架与三插件已就绪`
          : `${agentDisplayLabel} setup verified · 6 scaffolds & 3 plugins ready`
      );
      setDuckBubbleText(lang === 'zh' ? '出发巡航！三插件与底座已就位' : 'Scaffolds & 3 plugins online!');
      addToast(
        lang === 'zh' ? '全部安装与热插拔就绪！' : 'Full Installation & Hot-Plugging Complete!',
        lang === 'zh'
          ? '需要复盘架构可随时点右上角「?」重开导览'
          : 'Re-open the architecture tour anytime from the “?” button'
      );
      const clearBubbleId = window.setTimeout(() => setDuckBubbleText(null), 2000);
      agentTimersRef.current.push(clearBubbleId);
      // Let the finished assembly read for a beat, then fade the day/night sky in.
      const skyRevealId = window.setTimeout(() => onInstallComplete(), 600);
      agentTimersRef.current.push(skyRevealId);
    }, plugin3Start + 760);
    agentTimersRef.current.push(finishId);
  };

  const handleInstallPluginsOnly = () => {
    if (installReady || installedPlugins.length >= 3) return;
    if (['dispatching', 'running'].includes(taskPhase)) return;
    clearAgentTimers();
    const effectiveText =
      promptText.trim() ||
      (lang === 'zh'
        ? '安装 scroll-casebook 并校验 6 大共有脚手架'
        : 'Install scroll-casebook and check all 6 shared scaffolds');
    if (!compiledCli) {
      const compiled = compileAgentPrompt({
        agentId,
        customAgentName,
        promptText: effectiveText,
        currentPlugins: activePlugins,
        currentPeriod: casebookPeriod,
        currentVideoPreset: videoPreset,
        currentGithubFocus: githubFocus,
        forceInstall: true,
        lang,
      });
      setCompiledCli(compiled.wrappedCli);
    }
    setWorkbenchOpen(true);
    setRevealedScaffoldCount(6);
    setHighlightedScaffold(null);
    setTaskPhase('installing');
    playDispatchSound();
    onBumpPulse();
    setStatusMessage(
      lang === 'zh'
        ? `${agentDisplayLabel} 准备接入技能插件 (1/3): B站 · 观看日报`
        : `${agentDisplayLabel} preparing plugin hot-plug (1/3): Bilibili Daily`
    );
    schedulePluginInstallPhase(120);
  };

  const handleSimulateInstall = (
    overridePrompt?: string,
    options?: { stopAfterScaffolds?: boolean }
  ) => {
    if (['preparing', 'installing', 'dispatching', 'running'].includes(taskPhase)) return;
    const stopAfterScaffolds = Boolean(options?.stopAfterScaffolds);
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
      currentGithubFocus: githubFocus,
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
    pluginPhaseStartedRef.current = false;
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
        setHighlightedScaffold(null);
        playScaffoldBuiltSound();
        onBumpPulse();
        if (stopAfterScaffolds) {
          setTaskPhase('scaffolds-ready');
          setStatusMessage(
            lang === 'zh'
              ? '6 大共有脚手架安装完成（暂未装插件）· 请在导览点击「下一步」安装插件'
              : '6 shared scaffolds installed (no plugins yet) · Click Next to install plugins'
          );
          setDuckBubbleText(
            lang === 'zh' ? '底座已就位！下一步装插件' : 'Scaffolds built! Next for plugins'
          );
          addToast(
            lang === 'zh' ? '共有脚手架安装完成（插件待安装）' : 'Shared Scaffolds Ready (Plugins Pending)',
            lang === 'zh'
              ? '6 大底座模块已就绪，点击导览「下一步」开始热插插件'
              : '6 core modules active; click Next in tour to install plugins'
          );
        } else {
          addToast(
            lang === 'zh' ? '共有脚手架安装完成' : 'Shared Scaffold Installed',
            lang === 'zh' ? '6 大底座模块、状态隔离与运行工具已通电就绪' : '6 core modules & state isolation ready'
          );
        }
      }, scaffoldFinishTime)
    );

    if (!stopAfterScaffolds) {
      schedulePluginInstallPhase(scaffoldFinishTime + 450);
    }
  };

  const handleIntroSettled = () => {
    if (hasSeenGuide() || workbenchOpen || taskPhase !== 'idle' || tutorialOpen) return;
    markGuideSeen();
    setTutorialStepIdx(0);
    onChangeTutorialOpen(true);
  };

  const handleGuideStepSelect = (nextStep: number) => {
    const clamped = Math.max(0, Math.min(2, nextStep));
    setTutorialStepIdx(clamped);

    if (clamped === 1) {
      // Step 1 -> Step 2: run shared host scaffold installation ONLY (plugins wait for Step 3)
      if (!installReady && !workbenchOpen && taskPhase === 'idle') {
        handleSimulateInstall(undefined, { stopAfterScaffolds: true });
      }
      return;
    }

    if (clamped === 2) {
      // Step 2 -> Step 3: now install all three hot-pluggable skill plugins
      if (!installReady && installedPlugins.length < 3 && !pluginPhaseStartedRef.current) {
        handleInstallPluginsOnly();
      }
    }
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
      currentGithubFocus: githubFocus,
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
    const effectiveGithubFocus = compiled.detectedGithubFocus ?? githubFocus;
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
      if (compiled.detectedGithubFocus) {
        onChangeGithubFocus(compiled.detectedGithubFocus);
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
          githubFocus: effectiveGithubFocus,
          lang,
          timestampStr: nowTime,
        });
      });
      setArtifactBatches((prev) => ({ ...prev, ...freshBatches }));
      setGeneratingPlugins(targets);
      setHighlightedScaffold(
        targets.includes('video-digest')
          ? 'asr'
          : targets.includes('github-daily')
            ? 'cron-daemon'
            : 'stats-core'
      );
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

  /** Independent per-plugin task trigger mounted on both compact USB & expanded card buttons. */
  const handleRunPluginTask = (id: PluginId) => {
    if (['preparing', 'installing', 'dispatching', 'running'].includes(taskPhase)) return;

    const singleTaskPromptsZh: Record<PluginId, string> = {
      casebook: `运行 B站 观看手账，按「${casebookPeriod}」生成 4 件套`,
      'video-digest': `运行视频研读 (${t.colPlugins.videoPresets[videoPreset]})，抽取音视频字幕关键帧并打包`,
      'github-daily': `运行 GitHub 仓库与 PR (${t.colPlugins.githubPresets[githubFocus]}) 整理`,
    };
    const singleTaskPromptsEn: Record<PluginId, string> = {
      casebook: `Run Bilibili journal (${t.periods[casebookPeriod]}) and export 4-format bundle`,
      'video-digest': `Run Video digest (${t.colPlugins.videoPresets[videoPreset]}) and capture media + study bundle`,
      'github-daily': `Run GitHub repo & PR (${t.colPlugins.githubPresets[githubFocus]}) daily brief`,
    };
    const pluginLabel =
      id === 'casebook'
        ? lang === 'zh'
          ? 'B站 · 观看日报'
          : 'Bilibili Daily'
        : id === 'video-digest'
          ? lang === 'zh'
            ? '视频总结 · 研读'
            : 'Video Digest'
          : lang === 'zh'
            ? 'GitHub · 私人日报'
            : 'GitHub Daily';
    const pluginAccent = id === 'casebook' ? '#D94322' : id === 'video-digest' ? '#235789' : '#1D6F42';

    const compiled = compileAgentPrompt({
      agentId,
      customAgentName,
      promptText: lang === 'zh' ? singleTaskPromptsZh[id] : singleTaskPromptsEn[id],
      currentPlugins: [id],
      currentPeriod: casebookPeriod,
      currentVideoPreset: videoPreset,
      currentGithubFocus: githubFocus,
      lang,
    });

    clearAgentTimers();
    playDispatchSound();
    onBumpPulse();
    setWorkbenchOpen(true);
    setFrontPlugin(id);
    if (revealedScaffoldCount < 6) {
      setRevealedScaffoldCount(6);
    }
    if (!installedPlugins.includes(id)) {
      setInstalledPlugins((prev) => Array.from(new Set([...prev, id])));
    }
    if (!activePlugins.includes(id)) {
      onSetPlugins([...activePlugins, id]);
      if (isDesktop) {
        const coreHalfW = getCoreHalfWidth();
        const coreHalfH = getCoreHalfHeight();
        const coreOffY = getCoreCenterOffsetY();
        const side = pluginDockSides[id] ?? 'right';
        const dims = getUsbCompactDimensions(side);
        setPluginOffsets((prev) => ({
          ...prev,
          [id]: clampOffset2D(
            getUsbFlushDockOffset(
              prev[id],
              side,
              coreHalfW,
              coreHalfH,
              coreOffY,
              dims.width / 2,
              dims.height / 2
            ),
            stageBounds.maxX,
            stageBounds.maxY
          ),
        }));
      }
    }

    setTaskPhase('dispatching');
    setGeneratingPlugins([]);
    setCompiledCli(compiled.wrappedCli);
    setRevealedArtifacts((prev) => ({ ...prev, [id]: 0 }));
    setStatusMessage(
      lang === 'zh'
        ? `${pluginLabel} 单独启动任务 · ${agentDisplayLabel} 正在执行流水线`
        : `${pluginLabel} started independently · ${agentDisplayLabel} executing pipeline`
    );
    setDuckBubbleText(lang === 'zh' ? `独立启动 ${pluginLabel}!` : `Running ${pluginLabel}!`);

    const nowTime = `${clockStr}:08`;
    const runTid = window.setTimeout(() => {
      setTaskPhase('running');
      const freshBatch = generatePluginArtifacts({
        pluginId: id,
        casebookPeriod,
        videoPreset,
        githubFocus,
        lang,
        timestampStr: nowTime,
      });
      setArtifactBatches((prev) => ({ ...prev, [id]: freshBatch }));
      setGeneratingPlugins([id]);
      setHighlightedScaffold(
        id === 'video-digest' ? 'asr' : id === 'github-daily' ? 'cron-daemon' : 'stats-core'
      );
      playDuckHonkSound();
      setDuckBubbleText(lang === 'zh' ? `${pluginLabel} 产出生成中!` : `${pluginLabel} emitting!`);
      onBumpPulse();
    }, 240);
    agentTimersRef.current.push(runTid);

    [460, 680, 900, 1120].forEach((ms, idx) => {
      const stepCount = idx + 1;
      const emitTid = window.setTimeout(() => {
        if (stepCount === 3) {
          setHighlightedScaffold('render-bundle');
        }
        if (stepCount === 1 || stepCount === 4) {
          playMagneticTick();
          setArtifactBurstNonce((n) => n + 1);
        }
        setRevealedArtifacts((prev) => ({ ...prev, [id]: stepCount }));
      }, ms);
      agentTimersRef.current.push(emitTid);
    });

    const doneTid = window.setTimeout(() => {
      setInstallReady(true);
      setTaskPhase('done');
      setGeneratingPlugins([]);
      setHighlightedScaffold(null);
      setRevealedArtifacts((prev) => ({ ...prev, [id]: 4 }));
      setArtifactBurstNonce((n) => n + 1);
      playDoneChime();
      onBumpPulse();
      setStatusMessage(
        lang === 'zh'
          ? `${pluginLabel} 任务完成 · 点外侧产物徽章或「查看产出」预览`
          : `${pluginLabel} completed · click emitted tags to preview`
      );
      setDuckBubbleText(lang === 'zh' ? `${pluginLabel} 产物已就绪!` : `${pluginLabel} ready!`);
      addToast(
        lang === 'zh' ? `独立任务完成 · ${pluginLabel}` : `Task Ready · ${pluginLabel}`,
        lang === 'zh'
          ? '已生成该插件的最新 Stage 1 + Stage 2 真实产物'
          : 'Fresh Stage 1 + Stage 2 artifacts emitted for this plugin',
        pluginAccent
      );
      const clearBubbleTid = window.setTimeout(() => setDuckBubbleText(null), 2200);
      agentTimersRef.current.push(clearBubbleTid);
    }, 1360);
    agentTimersRef.current.push(doneTid);
  };

  const startDrag = (token: DragToken, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    prevSnapActiveRef.current = false;
    cordSnappedRef.current = false;
    dropHandledRef.current = false;
    preStretchTriggeredRef.current = false;
    cancelCordHold(true, false);
    cancelConnectHold(false);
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

  /** Stop the outward pull damping timer, optionally firing a recoil cue if aborted mid-threshold. */
  const cancelCordHold = (force = false, playAbort = false) => {
    const wasArmed = cordHoldTimerRef.current !== null && !cordSnappedRef.current;
    if (cordHoldTimerRef.current !== null) {
      window.clearTimeout(cordHoldTimerRef.current);
      cordHoldTimerRef.current = null;
    }
    if (cordStrainTickerRef.current !== null) {
      window.clearInterval(cordStrainTickerRef.current);
      cordStrainTickerRef.current = null;
    }
    cordHoldStartRef.current = 0;
    disconnectLastStepRef.current = -1;
    if (wasArmed && playAbort) {
      playThresholdAbortSound('disconnect');
    }
    if (force || !cordSnappedRef.current) setCordStrain(0);
  };

  /** Stop the magnetic connect threshold timer, optionally firing a disengage cue if pulled away early. */
  const cancelConnectHold = (playAbort = false) => {
    const wasActive = connectHoldTimerRef.current !== null || connectLockedRef.current;
    if (connectHoldTimerRef.current !== null) {
      window.clearTimeout(connectHoldTimerRef.current);
      connectHoldTimerRef.current = null;
    }
    if (connectTickerRef.current !== null) {
      window.clearInterval(connectTickerRef.current);
      connectTickerRef.current = null;
    }
    connectHoldStartRef.current = 0;
    connectLockedRef.current = false;
    connectLastStepRef.current = -1;
    setConnectProgress(0);
    if (wasActive && playAbort) {
      playThresholdAbortSound('connect');
    }
  };

  /** Start (or keep) the magnetic connect align hold timer once inside Core's snap zone. */
  const armConnectHold = () => {
    if (connectHoldTimerRef.current !== null || connectLockedRef.current) return;
    connectHoldStartRef.current = performance.now();
    connectLastStepRef.current = 0;
    setConnectProgress(0.18);
    playConnectThresholdTick(0.15);

    connectHoldTimerRef.current = window.setTimeout(() => {
      connectHoldTimerRef.current = null;
      if (connectTickerRef.current !== null) {
        window.clearInterval(connectTickerRef.current);
        connectTickerRef.current = null;
      }
      connectLockedRef.current = true;
      setConnectProgress(1);
      playConnectReadyChime();
    }, CONNECT_LOCK_HOLD_MS);

    if (connectTickerRef.current === null) {
      connectTickerRef.current = window.setInterval(() => {
        const started = connectHoldStartRef.current;
        const holdProgress =
          started > 0 ? Math.min(1, (performance.now() - started) / CONNECT_LOCK_HOLD_MS) : 0;
        const visualRatio = Math.min(1, 0.18 + holdProgress * 0.82);
        setConnectProgress(visualRatio);
        const step = computeThresholdStep(holdProgress, 4);
        if (step > connectLastStepRef.current && holdProgress < 0.98) {
          connectLastStepRef.current = step;
          playConnectThresholdTick(0.15 + holdProgress * 0.85);
        }
        if (holdProgress >= 1 && connectTickerRef.current !== null) {
          window.clearInterval(connectTickerRef.current);
          connectTickerRef.current = null;
        }
      }, 36);
    }
  };

  /** Start (or keep) the damping hold timer once pulled beyond USB_PULL_UNPLUG_DISTANCE. */
  const armCordHold = (pluginId: PluginId, baseRatio: number) => {
    if (cordHoldTimerRef.current !== null || cordSnappedRef.current) return;
    cordHoldStartRef.current = performance.now();
    disconnectLastStepRef.current = 0;
    playDisconnectThresholdTick(0.28);

    cordHoldTimerRef.current = window.setTimeout(() => {
      cordHoldTimerRef.current = null;
      if (cordStrainTickerRef.current !== null) {
        window.clearInterval(cordStrainTickerRef.current);
        cordStrainTickerRef.current = null;
      }
      cordSnappedRef.current = true;
      disconnectLastStepRef.current = -1;
      setCordStrain(1);
      setOverCore(false);
      playCableSnapSound();
      onSetPlugins(activePlugins.filter((id) => id !== pluginId));
      const pluginName =
        pluginId === 'casebook'
          ? lang === 'zh'
            ? 'B站 · 观看日报'
            : 'Bilibili Daily'
          : pluginId === 'video-digest'
            ? lang === 'zh'
              ? '视频总结 · 研读'
              : 'Video Digest'
            : lang === 'zh'
              ? 'GitHub · 私人日报'
              : 'GitHub Daily';
      const accent =
        pluginId === 'casebook' ? '#D94322' : pluginId === 'video-digest' ? '#235789' : '#1D6F42';
      addToast(
        lang === 'zh' ? `阻尼拔出 · ${pluginName}已卸载` : `Unplugged · ${pluginName}`,
        lang === 'zh' ? '拉过阻尼阈值已断开插口，松手或重新靠近即可插回' : 'Pulled past threshold; drag back to Core to re-plug',
        accent
      );
    }, CORD_SNAP_HOLD_MS);
    if (cordStrainTickerRef.current === null) {
      cordStrainTickerRef.current = window.setInterval(() => {
        const started = cordHoldStartRef.current;
        const holdProgress = started > 0 ? (performance.now() - started) / CORD_SNAP_HOLD_MS : 0;
        const visualRatio = Math.min(1, Math.max(baseRatio, 0.48 + holdProgress * 0.52));
        setCordStrain(visualRatio);
        const step = computeThresholdStep(holdProgress, 4);
        if (step > disconnectLastStepRef.current && holdProgress < 0.98) {
          disconnectLastStepRef.current = step;
          playDisconnectThresholdTick(0.28 + Math.min(1, holdProgress) * 0.72);
        }
        if (holdProgress >= 1 && cordStrainTickerRef.current !== null) {
          window.clearInterval(cordStrainTickerRef.current);
          cordStrainTickerRef.current = null;
        }
      }, 36);
    }
  };

  useEffect(
    () => () => {
      if (cordHoldTimerRef.current !== null) window.clearTimeout(cordHoldTimerRef.current);
      if (cordStrainTickerRef.current !== null) window.clearInterval(cordStrainTickerRef.current);
      if (connectHoldTimerRef.current !== null) window.clearTimeout(connectHoldTimerRef.current);
      if (connectTickerRef.current !== null) window.clearInterval(connectTickerRef.current);
    },
    []
  );

  const getCoreHalfWidth = () => {
    const rect = coreDropRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0) return rect.width / 2;
    return typeof window !== 'undefined' && window.innerWidth >= 1280 ? 300 : 270;
  };

  /** Live half-height of the Core, so gap maths matches the rendered box. */
  const getCoreHalfHeight = () => {
    const rect = coreDropRef.current?.getBoundingClientRect();
    return rect && rect.height > 0 ? rect.height / 2 : 196;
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
    if (!anyPluginExpanded) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (dragSession?.isDragging || suppressNextClickRef.current || artifactPreview) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = e.target;
      if (target instanceof Node && !target.isConnected) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      const clickedInsideProtected =
        path.some(
          (node) =>
            node instanceof Element &&
            node.matches('[data-plugin-cartridge], [data-artifact-tray], [role="dialog"]')
        ) ||
        (target instanceof Element &&
          Boolean(target.closest('[data-plugin-cartridge], [data-artifact-tray], [role="dialog"]')));
      if (clickedInsideProtected) {
        return;
      }
      setExpandedPlugins({
        casebook: false,
        'video-digest': false,
        'github-daily': false,
      });
    };
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, [anyPluginExpanded, dragSession?.isDragging, artifactPreview]);

  const handleToggleUsbExpand = (id: PluginId) => {
    playStampSound();
    setFrontPlugin(id);
    setExpandedPlugins((prev) => {
      const nextOpen = !prev[id];
      if (!nextOpen) {
        return {
          casebook: false,
          'video-digest': false,
          'github-daily': false,
        };
      }
      return {
        casebook: id === 'casebook',
        'video-digest': id === 'video-digest',
        'github-daily': id === 'github-daily',
      };
    });
  };

  const handleCornerToggleMount = (id: PluginId) => {
    const currentlyMounted = activePlugins.includes(id);
    onTogglePlugin(id);
    if (!isDesktop) return;

    const coreHalfW = getCoreHalfWidth();
    const coreHalfH = getCoreHalfHeight();
    const coreOffY = getCoreCenterOffsetY();
    const side = pluginDockSides[id];

    if (currentlyMounted) {
      setPluginOffsets((prev) => ({
        ...prev,
        [id]: clampOffset2D(
          getUnpluggedEjectOffset(prev[id], side),
          stageBounds.maxX,
          stageBounds.maxY
        ),
      }));
    } else {
      const nextSide = resolveDockSide(pluginOffsets[id], coreHalfW, coreHalfH, coreOffY, side);
      const dims = getUsbCompactDimensions(nextSide);
      setPluginDockSides((prev) => ({ ...prev, [id]: nextSide }));
      setPluginOffsets((prev) => ({
        ...prev,
        [id]: clampOffset2D(
          getUsbFlushDockOffset(
            prev[id],
            nextSide,
            coreHalfW,
            coreHalfH,
            coreOffY,
            dims.width / 2,
            dims.height / 2
          ),
          stageBounds.maxX,
          stageBounds.maxY
        ),
      }));
    }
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
          const tok = dragSession.token;
          liveOff = clampOffset2D(
            {
              x: tok.originOffset.x + dx,
              y: tok.originOffset.y + dy,
            },
            stageBounds.maxX,
            stageBounds.maxY
          );
          const coreHalfW = getCoreHalfWidth();
          const coreHalfH = getCoreHalfHeight();
          const coreOffY = getCoreCenterOffsetY();
          const liveSide = resolveDockSide(
            liveOff,
            coreHalfW,
            coreHalfH,
            coreOffY,
            pluginDockSides[tok.id]
          );
          const liveCompactDims = getUsbCompactDimensions(liveSide);
          const activeHalfW = tok.expanded ? tok.cardWidth / 2 : liveCompactDims.width / 2;
          const activeHalfH = tok.expanded ? tok.cardHeight / 2 : liveCompactDims.height / 2;
          const edgeGap = computeEdgeGapToCore(
            liveOff,
            coreHalfW,
            activeHalfW,
            coreHalfH,
            activeHalfH,
            coreOffY
          );
          snapHot = pointerInsideCore || edgeGap <= SNAP_ACCEPT_GAP;

          if (tok.currentlyMounted && !cordSnappedRef.current) {
            cancelConnectHold(false);
            if (snapHot) {
              // Sliding smoothly along Core boundary: update facing side & cancel pull timer
              preStretchTriggeredRef.current = false;
              cancelCordHold(true, true);
              if (liveSide !== pluginDockSides[tok.id]) {
                playMagneticTick();
                setPluginDockSides((prev) => ({ ...prev, [tok.id]: liveSide }));
              }
            } else {
              // Pulling outward away from Core wall: apply physical damping + distance/time threshold
              const mountedSide = pluginDockSides[tok.id];
              const mountedDims = getUsbCompactDimensions(mountedSide);
              const pullHalfW = tok.expanded ? tok.cardWidth / 2 : mountedDims.width / 2;
              const pullHalfH = tok.expanded ? tok.cardHeight / 2 : mountedDims.height / 2;
              const damping = computePullDamping(
                liveOff,
                mountedSide,
                coreHalfW,
                coreHalfH,
                coreOffY,
                pullHalfW,
                pullHalfH,
                USB_PULL_UNPLUG_DISTANCE
              );
              if (damping.exceedsDistance) {
                armCordHold(tok.id, damping.strainRatio * 0.48);
              } else {
                cancelCordHold(false, true);
                if (damping.strainRatio >= 0.48 && !preStretchTriggeredRef.current) {
                  preStretchTriggeredRef.current = true;
                  playDisconnectThresholdTick(0.14);
                } else if (damping.strainRatio < 0.25) {
                  preStretchTriggeredRef.current = false;
                }
                setCordStrain(damping.strainRatio * 0.45);
              }
            }
          } else {
            // Unmounted (or already popped out): auto-orient toward Core + drive connect threshold window
            if (liveSide !== pluginDockSides[tok.id]) {
              if (snapHot) playMagneticTick();
              setPluginDockSides((prev) => ({ ...prev, [tok.id]: liveSide }));
            }
            if (snapHot) {
              armConnectHold();
            } else {
              cancelConnectHold(true);
            }
          }
        } else {
          snapHot = pointerInsideCore;
        }
      }

      if (
        snapHot &&
        !prevSnapActiveRef.current &&
        dragSession.token.kind === 'plugin' &&
        dragSession.token.currentlyMounted
      ) {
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
          const coreHalfW = getCoreHalfWidth();
          const coreHalfH = getCoreHalfHeight();
          const coreOffY = getCoreCenterOffsetY();
          const nextSide = resolveDockSide(
            rawDropped,
            coreHalfW,
            coreHalfH,
            coreOffY,
            pluginDockSides[tok.id]
          );
          const nextCompactDims = getUsbCompactDimensions(nextSide);
          const activeHalfW = tok.expanded ? tok.cardWidth / 2 : nextCompactDims.width / 2;
          const activeHalfH = tok.expanded ? tok.cardHeight / 2 : nextCompactDims.height / 2;
          const edgeGap = computeEdgeGapToCore(
            rawDropped,
            coreHalfW,
            activeHalfW,
            coreHalfH,
            activeHalfH,
            coreOffY
          );
          const snapped = pointerInsideCore || edgeGap <= SNAP_ACCEPT_GAP;

          if (tok.currentlyMounted) {
            if (cordSnappedRef.current) {
              // Already popped out past distance + time damping threshold: stay unmounted at release point
              if (isDesktop) {
                setPluginDockSides((prev) => ({ ...prev, [tok.id]: nextSide }));
                setPluginOffsets((prev) => ({ ...prev, [tok.id]: rawDropped }));
              }
            } else {
              // Released before damping threshold (or slid along Core): latch holds, seat flush!
              const targetSide = snapped ? nextSide : pluginDockSides[tok.id];
              const targetDims = getUsbCompactDimensions(targetSide);
              playMagneticTick();
              if (isDesktop) {
                const anchorForFlush =
                  tok.expanded && (targetSide === 'left' || targetSide === 'right')
                    ? { x: rawDropped.x, y: rawDropped.y - tok.cardHeight / 2 + USB_PORT_ANCHOR_Y }
                    : rawDropped;
                const flushOffset = clampOffset2D(
                  getUsbFlushDockOffset(
                    anchorForFlush,
                    targetSide,
                    coreHalfW,
                    coreHalfH,
                    coreOffY,
                    targetDims.width / 2,
                    targetDims.height / 2
                  ),
                  stageBounds.maxX,
                  stageBounds.maxY
                );
                setPluginDockSides((prev) => ({ ...prev, [tok.id]: targetSide }));
                setPluginOffsets((prev) => ({ ...prev, [tok.id]: flushOffset }));
              }
            }
          } else if (snapped) {
            // Unmounted USB brought near Core: auto-align to boundary and plug flush in!
            const pluginName =
              tok.id === 'casebook'
                ? lang === 'zh'
                  ? 'B站 · 观看日报'
                  : 'Bilibili Daily'
                : tok.id === 'video-digest'
                  ? lang === 'zh'
                    ? '视频总结 · 研读'
                    : 'Video Digest'
                  : lang === 'zh'
                    ? 'GitHub · 私人日报'
                    : 'GitHub Daily';
            const accent =
              tok.id === 'casebook' ? '#D94322' : tok.id === 'video-digest' ? '#235789' : '#1D6F42';
            onSetPlugins(activePlugins.includes(tok.id) ? activePlugins : [...activePlugins, tok.id]);
            addToast(
              lang === 'zh' ? `磁吸直插 · ${pluginName}已对准接入` : `USB Plugged · ${pluginName}`,
              lang === 'zh' ? '已自动对齐核心边界并锁定接口' : 'Auto-aligned to Core boundary & seated',
              accent
            );
            if (isDesktop) {
              const anchorForFlush =
                tok.expanded && (nextSide === 'left' || nextSide === 'right')
                  ? { x: rawDropped.x, y: rawDropped.y - tok.cardHeight / 2 + USB_PORT_ANCHOR_Y }
                  : rawDropped;
              const flushOffset = clampOffset2D(
                getUsbFlushDockOffset(
                  anchorForFlush,
                  nextSide,
                  coreHalfW,
                  coreHalfH,
                  coreOffY,
                  nextCompactDims.width / 2,
                  nextCompactDims.height / 2
                ),
                stageBounds.maxX,
                stageBounds.maxY
              );
              setPluginDockSides((prev) => ({ ...prev, [tok.id]: nextSide }));
              setPluginOffsets((prev) => ({ ...prev, [tok.id]: flushOffset }));
            }
          } else if (isDesktop) {
            // Dropped in free space while unmounted: keep oriented toward Core
            setPluginDockSides((prev) => ({ ...prev, [tok.id]: nextSide }));
            setPluginOffsets((prev) => ({ ...prev, [tok.id]: rawDropped }));
          }
        } else if (pointerInsideCore) {
          if (tok.kind === 'period') {
            onChangePeriod(tok.value);
          } else if (tok.kind === 'video-preset') {
            onChangeVideoPreset(tok.value);
          } else if (tok.kind === 'github-preset') {
            onChangeGithubFocus(tok.value);
          } else if (tok.kind === 'format') {
            onChangeScaffold({ ...scaffold, deliveryFormat: tok.value });
          }
        }

        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 50);
      }

      const releasingMidDisconnect =
        dragSession.isDragging &&
        dragSession.token.kind === 'plugin' &&
        dragSession.token.currentlyMounted &&
        !cordSnappedRef.current;

      prevSnapActiveRef.current = false;
      cordSnappedRef.current = false;
      preStretchTriggeredRef.current = false;
      cancelCordHold(true, releasingMidDisconnect);
      cancelConnectHold(false);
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
    pluginDockSides,
    onSetPlugins,
    onChangePeriod,
    onChangeVideoPreset,
    onChangeGithubFocus,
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
      const tok = dragSession.token;
      const dx = dragSession.x - dragSession.startX;
      const dy = dragSession.y - dragSession.startY;
      const rawOff = clampOffset2D(
        {
          x: tok.originOffset.x + dx,
          y: tok.originOffset.y + dy,
        },
        stageBounds.maxX,
        stageBounds.maxY
      );
      if (tok.currentlyMounted && !cordSnappedRef.current) {
        const coreHalfW = getCoreHalfWidth();
        const coreHalfH = getCoreHalfHeight();
        const coreOffY = getCoreCenterOffsetY();
        const mountedSide = pluginDockSides[id];
        const mountedDims = getUsbCompactDimensions(mountedSide);
        const activeHalfW = tok.expanded ? tok.cardWidth / 2 : mountedDims.width / 2;
        const activeHalfH = tok.expanded ? tok.cardHeight / 2 : mountedDims.height / 2;
        const edgeGap = computeEdgeGapToCore(
          rawOff,
          coreHalfW,
          activeHalfW,
          coreHalfH,
          activeHalfH,
          coreOffY
        );
        if (edgeGap > SNAP_ACCEPT_GAP) {
          return computePullDamping(
            rawOff,
            mountedSide,
            coreHalfW,
            coreHalfH,
            coreOffY,
            activeHalfW,
            activeHalfH,
            USB_PULL_UNPLUG_DISTANCE
          ).dampedOffset;
        }
      }
      return rawOff;
    }
    return clampOffset2D(base, stageBounds.maxX, stageBounds.maxY);
  };

  const dragVisual: DragVisualState | null = (() => {
    if (!dragSession || !dragSession.isDragging) return null;
    if (dragSession.token.kind === 'plugin') {
      const tok = dragSession.token;
      const liveOff = getLivePluginOffset(tok.id);
      const coreHalfW = getCoreHalfWidth();
      const coreHalfH = getCoreHalfHeight();
      const coreOffY = getCoreCenterOffsetY();
      const dockSide = resolveDockSide(liveOff, coreHalfW, coreHalfH, coreOffY, pluginDockSides[tok.id]);
      const dockCompactDims = getUsbCompactDimensions(dockSide);
      const activeHalfW = tok.expanded ? tok.cardWidth / 2 : dockCompactDims.width / 2;
      const activeHalfH = tok.expanded ? tok.cardHeight / 2 : dockCompactDims.height / 2;
      const edgeGap = computeEdgeGapToCore(
        liveOff,
        coreHalfW,
        activeHalfW,
        coreHalfH,
        activeHalfH,
        coreOffY
      );
      const proximity = Math.max(0.08, Math.min(1, 1 - Math.max(0, edgeGap) / 220));
      const anchorForSnap =
        tok.expanded && (dockSide === 'left' || dockSide === 'right')
          ? { x: liveOff.x, y: liveOff.y - tok.cardHeight / 2 + USB_PORT_ANCHOR_Y }
          : liveOff;
      const flushSnapCompact = clampOffset2D(
        getUsbFlushDockOffset(
          anchorForSnap,
          dockSide,
          coreHalfW,
          coreHalfH,
          coreOffY,
          dockCompactDims.width / 2,
          dockCompactDims.height / 2
        ),
        stageBounds.maxX,
        stageBounds.maxY
      );
      const expandedSnap = tok.expanded
        ? computeAdaptiveExpandLayout({
            dockSide,
            compactOffset: flushSnapCompact,
            compactWidth: dockCompactDims.width,
            compactHeight: dockCompactDims.height,
            expandedWidth: tok.cardWidth,
            expandedHeight: tok.cardHeight,
            coreHalfWidth: coreHalfW,
            coreHalfHeight: coreHalfH,
            coreCenterY: coreOffY,
            stageWidth: stageSize.width,
            stageHeight: stageSize.height,
          })
        : null;
      const snapDockOffset = overCore
        ? expandedSnap
          ? expandedSnap.renderOffset
          : flushSnapCompact
        : null;
      return {
        kind: 'plugin',
        pluginId: tok.id,
        dockSide,
        x: dragSession.x,
        y: dragSession.y,
        overDropZone: overCore,
        proximity,
        snapDockOffset,
        snapBayWidth: expandedSnap ? expandedSnap.expandedWidth : dockCompactDims.width,
        snapBayHeight: expandedSnap ? expandedSnap.expandedHeight : dockCompactDims.height,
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
    if (tok.kind === 'github-preset') return t.colPlugins.githubPresets[tok.value];
    return tok.value.toUpperCase();
  };

  const casebookPos = getLivePluginOffset('casebook');
  const videoPos = getLivePluginOffset('video-digest');
  const githubPos = getLivePluginOffset('github-daily');

  const isDraggingPlugin = (id: PluginId) =>
    Boolean(
      dragSession?.isDragging &&
        dragSession.token.kind === 'plugin' &&
        dragSession.token.id === id
    );

  const getPluginRenderLayout = (id: PluginId) => {
    const compactOffset =
      id === 'casebook' ? casebookPos : id === 'video-digest' ? videoPos : githubPos;
    const isExp = expandedPlugins[id];
    const side = pluginDockSides[id];
    const compactDims = getUsbCompactDimensions(side);
    const draggingThis = isDraggingPlugin(id);

    if (draggingThis && dragSession?.token.kind === 'plugin') {
      return {
        renderOffset: compactOffset,
        expandedWidth: dragSession.token.cardWidth,
        expandedHeight: dragSession.token.cardHeight,
        landscape: isExp && (side === 'bottom' || side === 'top'),
        coreNudgeX: 0,
        coreNudgeY: 0,
        effectiveExpanded: isExp,
        compactDims,
      };
    }

    if (!isDesktop || !isExp) {
      return {
        renderOffset: compactOffset,
        expandedWidth: USB_EXPANDED_WIDTH,
        expandedHeight: USB_EXPANDED_ESTIMATED_HEIGHT,
        landscape: false,
        coreNudgeX: 0,
        coreNudgeY: 0,
        effectiveExpanded: isExp,
        compactDims,
      };
    }

    // Floating unmounted expanded panel stays right where user dropped it
    if (!activePlugins.includes(id)) {
      return {
        renderOffset: clampOffset2D(
          compactOffset,
          Math.max(240, stageBounds.maxX - 48),
          Math.max(160, stageBounds.maxY - 64)
        ),
        expandedWidth: USB_EXPANDED_WIDTH,
        expandedHeight: USB_EXPANDED_ESTIMATED_HEIGHT,
        landscape: false,
        coreNudgeX: 0,
        coreNudgeY: 0,
        effectiveExpanded: true,
        compactDims,
      };
    }

    const adaptive = computeAdaptiveExpandLayout({
      dockSide: side,
      compactOffset,
      compactWidth: compactDims.width,
      compactHeight: compactDims.height,
      expandedWidth: USB_EXPANDED_WIDTH,
      expandedHeight: USB_EXPANDED_ESTIMATED_HEIGHT,
      coreHalfWidth: getCoreHalfWidth(),
      coreHalfHeight: getCoreHalfHeight(),
      coreCenterY: getCoreCenterOffsetY(),
      stageWidth: stageSize.width,
      stageHeight: stageSize.height,
    });
    return {
      renderOffset: adaptive.renderOffset,
      expandedWidth: adaptive.expandedWidth,
      expandedHeight: adaptive.expandedHeight,
      landscape: adaptive.landscape,
      coreNudgeX: adaptive.coreNudgeX,
      coreNudgeY: adaptive.coreNudgeY,
      effectiveExpanded: true,
      compactDims,
    };
  };

  const casebookLayout = getPluginRenderLayout('casebook');
  const videoLayout = getPluginRenderLayout('video-digest');
  const githubLayout = getPluginRenderLayout('github-daily');
  const allPluginLayouts = [casebookLayout, videoLayout, githubLayout];
  const xNudges = allPluginLayouts.map((l) => l.coreNudgeX).filter((v) => v !== 0);
  const activeCoreNudgeX =
    xNudges.some((v) => v > 0) && xNudges.some((v) => v < 0)
      ? 0
      : xNudges.reduce((acc, v) => acc + v, 0);
  const yNudges = allPluginLayouts.map((l) => l.coreNudgeY).filter((v) => v !== 0);
  const activeCoreNudgeY =
    yNudges.some((v) => v < 0) ? Math.min(...yNudges) : yNudges.reduce((acc, v) => Math.max(acc, v), 0);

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
          onInstallPlugins={handleInstallPluginsOnly}
          onDispatchPrompt={handleDispatchPrompt}
          onRandomizePrompt={handleRandomizePrompt}
          onIntroSettled={handleIntroSettled}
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
                <p className="mb-2 font-mono text-[10.5px] sm:text-[11px] font-bold tracking-[0.12em] sm:tracking-[0.16em] text-[#A63B24]">
                  <span aria-hidden="true" className="slogan-cel-spark mr-1.5 inline-block align-middle">✦</span>
                  <span>
                    {lang === 'zh'
                      ? 'CLI 一站备齐环境 · 工具全量 CLI 化 · 原生适配各家 BOT / PERSONAL AGENT'
                      : 'CLI ENV SETUP · ALL TOOLS CLI-FIED · NATIVE BOT & PERSONAL AGENTS'}
                  </span>
                  <span aria-hidden="true" className="slogan-cel-spark slogan-cel-spark-alt ml-1.5 inline-block align-middle">✦</span>
                </p>
                <h2 className="relative inline-block text-[clamp(1.48rem,3.35vw,2.42rem)] font-black leading-[1.2] tracking-tight text-[#1C1B18]">
                  <span className="slogan-cel-jitter inline-block">
                    {lang === 'zh' ? (
                      <>
                        闲置的云电脑怎么处理？
                        <br />
                        当然是用来跑<span className="text-[#D94322]">挂机的云服务</span>。
                      </>
                    ) : (
                      <>
                        Got an idle cloud box?
                        <br />
                        Run it as an <span className="text-[#D94322]">always-on bot service</span>.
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
                <p className="mx-auto mt-2.5 max-w-[650px] text-xs leading-relaxed text-[#5A554C] sm:text-sm">
                  {lang === 'zh'
                    ? '一个 CLI 帮你部署整理完环境、把各类工具统统 CLI 化，原生支持各家 Bot 与 Personal Agents。技能按插件热插拔——现已支持 B站日报、视频研读与 GitHub 日报，更多玩法未来可期。'
                    : 'One CLI deploys the whole runtime and turns tools into clean CLIs, natively wired for every Bot and Personal Agent. Hot-swappable plugins—Bilibili Daily, Video Study & GitHub Daily ready today, endless skills ahead.'}
                </p>
                <p className="mt-2 font-mono text-[10px] tracking-wider text-[#8C8578]">
                  {lang === 'zh'
                    ? '浏览器内纯演示 · 点下方「开始安装」展开脚手架与热插拔插槽'
                    : 'Browser-only demo · Click Start Install below to open scaffold & hot-plug bays'}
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
            transform: `translate(${coreDragOffset.x + activeCoreNudgeX}px, ${coreDragOffset.y + activeCoreNudgeY}px)`,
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
                {skillMountedCount}/3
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
                          {lang === 'zh' ? '平台 CLI 与隔离' : 'Platform CLIs'}
                        </span>
                      </span>
                      <ArrowUpRight className="h-3 w-3 text-[#8C8578] group-hover:text-[#D94322] transition-colors shrink-0" />
                    </div>
                    <p className="mt-0.5 text-[10px] leading-tight text-[#5A554C] truncate">
                      {lang === 'zh'
                        ? 'bili-cli · gh 只读隔离'
                        : 'bili-cli · gh auth-home'}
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
                        ? 'B站 / GitHub 错峰接班'
                        : 'Bili + GitHub staggered'}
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
                        ? 'bili-report · study · gh-daily'
                        : 'bili · study · gh-daily/v1'}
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
                        ? '明暗双版手账 + 四件套'
                        : 'Light & Dark 4-format export'}
                    </p>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* USB Plugin tray: under the scaffold on mobile/portrait; on lg it collapses to
          `contents` so all 3 USB dongles dock flush around the Core. */}
      <div data-plugin-tray className="grid grid-cols-1 items-start gap-3 sm:grid-cols-3 lg:contents">

      {/* USB PLUGIN DONGLE 1: Casebook (Hidden until Downloaded/Installed!) */}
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
                  transform: `translate(calc(-50% + ${casebookLayout.renderOffset.x}px), calc(-50% + ${casebookLayout.renderOffset.y}px)) scale(1)`,
                  opacity: 1,
                }
            : undefined
        }
        className={`${!isDesktop ? 'animate-scaffold-draw ' : ''}lg:absolute lg:left-1/2 lg:top-1/2 ${
          isDraggingPlugin('casebook')
            ? 'z-30'
            : `${frontPlugin === 'casebook' ? 'z-25' : 'z-20'} transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`
        }`}
      >
        <PluginUsbDongle
          id="casebook"
          lang={lang}
          mounted={isCasebookMounted}
          expanded={casebookLayout.effectiveExpanded}
          landscape={casebookLayout.landscape}
          dockSide={pluginDockSides.casebook}
          isDesktop={isDesktop}
          isDragging={isDraggingPlugin('casebook')}
          overCore={overCore}
          isGenerating={generatingPlugins.includes('casebook')}
          strainRatio={isDraggingPlugin('casebook') ? cordStrain : 0}
          connectRatio={isDraggingPlugin('casebook') ? connectProgress : 0}
          casebookPeriod={casebookPeriod}
          videoPreset={videoPreset}
          githubFocus={githubFocus}
          expandedWidth={casebookLayout.expandedWidth}
          artifactBatch={artifactBatches.casebook}
          revealedArtifactCount={revealedArtifacts.casebook ?? 0}
          seenArtifactIds={seenArtifactIds}
          shouldSuppressClick={() => suppressNextClickRef.current}
          onStartDrag={(e) =>
            startDrag(
              {
                kind: 'plugin',
                id: 'casebook',
                currentlyMounted: isCasebookMounted,
                originOffset: casebookLayout.renderOffset,
                expanded: casebookLayout.effectiveExpanded,
                cardWidth: casebookLayout.effectiveExpanded
                  ? casebookLayout.expandedWidth
                  : casebookLayout.compactDims.width,
                cardHeight: casebookLayout.effectiveExpanded
                  ? casebookLayout.expandedHeight
                  : casebookLayout.compactDims.height,
              },
              e
            )
          }
          onStartPresetDrag={(token, e) => startDrag(token, e)}
          onToggleExpand={() => handleToggleUsbExpand('casebook')}
          onToggleMount={() => handleCornerToggleMount('casebook')}
          onRunPluginTask={() => handleRunPluginTask('casebook')}
          onOpenModal={() => onOpenPluginModal('casebook')}
          onChangePeriod={onChangePeriod}
          onChangeVideoPreset={onChangeVideoPreset}
          onChangeGithubFocus={onChangeGithubFocus}
          onPreviewArtifact={(artifactId) => {
            playStampSound();
            setSeenArtifactIds((prev) => ({ ...prev, [artifactId]: true }));
            setArtifactPreview({ pluginId: 'casebook', artifactId });
          }}
        />
      </div>
      )}

      {/* USB PLUGIN DONGLE 2: Video Digest (Hidden until Downloaded/Installed!) */}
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
                  transform: `translate(calc(-50% + ${videoLayout.renderOffset.x}px), calc(-50% + ${videoLayout.renderOffset.y}px)) scale(1)`,
                  opacity: 1,
                }
            : undefined
        }
        className={`${!isDesktop ? 'animate-scaffold-draw ' : ''}lg:absolute lg:left-1/2 lg:top-1/2 ${
          isDraggingPlugin('video-digest')
            ? 'z-30'
            : `${frontPlugin === 'video-digest' ? 'z-25' : 'z-20'} transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`
        }`}
      >
        <PluginUsbDongle
          id="video-digest"
          lang={lang}
          mounted={isVideoMounted}
          expanded={videoLayout.effectiveExpanded}
          landscape={videoLayout.landscape}
          dockSide={pluginDockSides['video-digest']}
          isDesktop={isDesktop}
          isDragging={isDraggingPlugin('video-digest')}
          overCore={overCore}
          isGenerating={generatingPlugins.includes('video-digest')}
          strainRatio={isDraggingPlugin('video-digest') ? cordStrain : 0}
          connectRatio={isDraggingPlugin('video-digest') ? connectProgress : 0}
          casebookPeriod={casebookPeriod}
          videoPreset={videoPreset}
          githubFocus={githubFocus}
          expandedWidth={videoLayout.expandedWidth}
          artifactBatch={artifactBatches['video-digest']}
          revealedArtifactCount={revealedArtifacts['video-digest'] ?? 0}
          seenArtifactIds={seenArtifactIds}
          shouldSuppressClick={() => suppressNextClickRef.current}
          onStartDrag={(e) =>
            startDrag(
              {
                kind: 'plugin',
                id: 'video-digest',
                currentlyMounted: isVideoMounted,
                originOffset: videoLayout.renderOffset,
                expanded: videoLayout.effectiveExpanded,
                cardWidth: videoLayout.effectiveExpanded
                  ? videoLayout.expandedWidth
                  : videoLayout.compactDims.width,
                cardHeight: videoLayout.effectiveExpanded
                  ? videoLayout.expandedHeight
                  : videoLayout.compactDims.height,
              },
              e
            )
          }
          onStartPresetDrag={(token, e) => startDrag(token, e)}
          onToggleExpand={() => handleToggleUsbExpand('video-digest')}
          onToggleMount={() => handleCornerToggleMount('video-digest')}
          onRunPluginTask={() => handleRunPluginTask('video-digest')}
          onOpenModal={() => onOpenPluginModal('video-digest')}
          onChangePeriod={onChangePeriod}
          onChangeVideoPreset={onChangeVideoPreset}
          onChangeGithubFocus={onChangeGithubFocus}
          onPreviewArtifact={(artifactId) => {
            playStampSound();
            setSeenArtifactIds((prev) => ({ ...prev, [artifactId]: true }));
            setArtifactPreview({ pluginId: 'video-digest', artifactId });
          }}
        />
      </div>
      )}

      {/* USB PLUGIN DONGLE 3: GitHub Daily (90°-Rotated Bottom-Docked USB!) */}
      {installedPlugins.includes('github-daily') && (
      <div
        data-plugin-cartridge="github-daily"
        style={
          isDesktop
            ? spawningPlugin === 'github-daily'
              ? {
                  transform: 'translate(calc(-50% + 0px), calc(-50% + 20px)) scale(0.35)',
                  opacity: 0,
                  pointerEvents: 'none',
                }
              : {
                  transform: `translate(calc(-50% + ${githubLayout.renderOffset.x}px), calc(-50% + ${githubLayout.renderOffset.y}px)) scale(1)`,
                  opacity: 1,
                }
            : undefined
        }
        className={`${!isDesktop ? 'animate-scaffold-draw ' : ''}lg:absolute lg:left-1/2 lg:top-1/2 ${
          isDraggingPlugin('github-daily')
            ? 'z-30'
            : `${frontPlugin === 'github-daily' ? 'z-25' : 'z-20'} transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`
        }`}
      >
        <PluginUsbDongle
          id="github-daily"
          lang={lang}
          mounted={isGithubMounted}
          expanded={githubLayout.effectiveExpanded}
          landscape={githubLayout.landscape}
          dockSide={pluginDockSides['github-daily']}
          isDesktop={isDesktop}
          isDragging={isDraggingPlugin('github-daily')}
          overCore={overCore}
          isGenerating={generatingPlugins.includes('github-daily')}
          strainRatio={isDraggingPlugin('github-daily') ? cordStrain : 0}
          connectRatio={isDraggingPlugin('github-daily') ? connectProgress : 0}
          casebookPeriod={casebookPeriod}
          videoPreset={videoPreset}
          githubFocus={githubFocus}
          expandedWidth={githubLayout.expandedWidth}
          artifactBatch={artifactBatches['github-daily']}
          revealedArtifactCount={revealedArtifacts['github-daily'] ?? 0}
          seenArtifactIds={seenArtifactIds}
          shouldSuppressClick={() => suppressNextClickRef.current}
          onStartDrag={(e) =>
            startDrag(
              {
                kind: 'plugin',
                id: 'github-daily',
                currentlyMounted: isGithubMounted,
                originOffset: githubLayout.renderOffset,
                expanded: githubLayout.effectiveExpanded,
                cardWidth: githubLayout.effectiveExpanded
                  ? githubLayout.expandedWidth
                  : githubLayout.compactDims.width,
                cardHeight: githubLayout.effectiveExpanded
                  ? githubLayout.expandedHeight
                  : githubLayout.compactDims.height,
              },
              e
            )
          }
          onStartPresetDrag={(token, e) => startDrag(token, e)}
          onToggleExpand={() => handleToggleUsbExpand('github-daily')}
          onToggleMount={() => handleCornerToggleMount('github-daily')}
          onRunPluginTask={() => handleRunPluginTask('github-daily')}
          onOpenModal={() => onOpenPluginModal('github-daily')}
          onChangePeriod={onChangePeriod}
          onChangeVideoPreset={onChangeVideoPreset}
          onChangeGithubFocus={onChangeGithubFocus}
          onPreviewArtifact={(artifactId) => {
            playStampSound();
            setSeenArtifactIds((prev) => ({ ...prev, [artifactId]: true }));
            setArtifactPreview({ pluginId: 'github-daily', artifactId });
          }}
        />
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
        stepIdx={tutorialStepIdx}
        workbenchOpen={workbenchOpen}
        scaffoldCount={revealedScaffoldCount}
        installedPluginCount={installedPlugins.length}
        installReady={installReady}
        taskPhase={taskPhase}
        onSelectStep={handleGuideStepSelect}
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

import {
  ArrowUpRight,
  Braces,
  FileImage,
  FileText,
  Film,
  Globe,
  Grid2x2,
  GripHorizontal,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Plug,
  Subtitles,
  Unplug,
  Volume2,
} from 'lucide-react';
import {
  GithubFocusPreset,
  Lang,
  PeriodPreset,
  PluginId,
  VideoPreset,
} from '../data/casebookData';
import { ArtifactFormat, GeneratedArtifactBatch } from '../data/mockArtifacts';
import { getCopy } from '../data/i18n';
import {
  DockSide,
  DragToken,
  getUsbCompactDimensions,
  USB_COMPACT_HEIGHT,
  USB_PORT_ANCHOR_Y,
  USB_VERTICAL_COMPACT_HEIGHT,
} from '../utils/dragDropHelpers';
import {
  GithubCardScanOverlay,
  MiniCasebookScout,
  MiniGithubScout,
  MiniStudyScanner,
  moveScout,
  PluginCardPreview,
  resetScout,
  StudyCardScanOverlay,
} from './PluginArtwork';

const PERIODS: PeriodPreset[] = ['日', '周', '月', '季', '年'];
const VIDEO_PRESETS: VideoPreset[] = ['timeline', 'deep-read', 'mindmap', 'blender', 'auto'];
const GITHUB_PRESETS: GithubFocusPreset[] = ['inbox', 'activity', 'radar', 'trending', 'auto'];

const ARTIFACT_FORMAT_ICONS: Record<ArtifactFormat, typeof FileImage> = {
  png: FileImage,
  html: Globe,
  md: FileText,
  json: Braces,
  video: Film,
  audio: Volume2,
  captions: Subtitles,
  frames: Grid2x2,
};

interface PluginUsbDongleProps {
  id: PluginId;
  lang: Lang;
  mounted: boolean;
  expanded: boolean;
  landscape?: boolean;
  dockSide: DockSide;
  isDesktop: boolean;
  isDragging: boolean;
  overCore: boolean;
  isGenerating: boolean;
  strainRatio: number;
  connectRatio?: number;
  casebookPeriod: PeriodPreset;
  videoPreset: VideoPreset;
  githubFocus?: GithubFocusPreset;
  expandedWidth: number;
  artifactBatch?: GeneratedArtifactBatch;
  revealedArtifactCount: number;
  seenArtifactIds: Record<string, boolean>;
  shouldSuppressClick: () => boolean;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartPresetDrag: (token: DragToken, e: React.PointerEvent) => void;
  onToggleExpand: () => void;
  onToggleMount: () => void;
  onRunPluginTask: () => void;
  onOpenModal: () => void;
  onChangePeriod: (p: PeriodPreset) => void;
  onChangeVideoPreset: (vp: VideoPreset) => void;
  onChangeGithubFocus?: (gf: GithubFocusPreset) => void;
  onPreviewArtifact: (artifactId: string) => void;
}

/**
 * Hand-drawn metallic USB-A connector tongue oriented dynamically toward the
 * Core boundary edge (`left` -> points right, `right` -> points left, etc.).
 */
function UsbConnectorStub({
  side,
  mounted,
  expanded,
  landscape,
  strainRatio,
  accent,
  dark = false,
}: {
  side: DockSide;
  mounted: boolean;
  expanded: boolean;
  landscape: boolean;
  strainRatio: number;
  accent: string;
  dark?: boolean;
}) {
  const pullTravel = mounted ? Math.round(strainRatio * 9) : 0;
  const horizontal = side === 'left' || side === 'right';
  const anchorY = expanded && !landscape ? `${USB_PORT_ANCHOR_Y}px` : '50%';

  const basePosStyle: React.CSSProperties =
    side === 'left'
      ? {
          right: mounted ? `${-10 - pullTravel}px` : '-15px',
          top: anchorY,
          transform: 'translateY(-50%)',
        }
      : side === 'right'
        ? {
            left: mounted ? `${-10 - pullTravel}px` : '-15px',
            top: anchorY,
            transform: 'translateY(-50%)',
          }
        : side === 'bottom'
          ? {
              top: mounted ? `${-10 - pullTravel}px` : '-15px',
              left: '50%',
              transform: 'translateX(-50%)',
            }
          : {
              bottom: mounted ? `${-10 - pullTravel}px` : '-15px',
              left: '50%',
              transform: 'translateX(-50%)',
            };

  return (
    <div
      aria-hidden="true"
      data-usb-connector={side}
      style={basePosStyle}
      className={`pointer-events-none absolute z-0 flex items-center justify-center border-[1.5px] transition-[left,right,top,bottom,transform] duration-200 ${
        dark ? 'border-[#354249]' : 'border-[#1C1B18]'
      } ${
        horizontal
          ? 'h-[30px] w-[18px] flex-col justify-evenly py-1'
          : 'h-[18px] w-[30px] flex-row justify-evenly px-1'
      } ${
        side === 'left'
          ? 'rounded-r-[5px] border-l-0 group-hover/usb:right-[-14px]'
          : side === 'right'
            ? 'rounded-l-[5px] border-r-0 group-hover/usb:left-[-14px]'
            : side === 'bottom'
              ? 'rounded-t-[5px] border-b-0 group-hover/usb:top-[-14px]'
              : 'rounded-b-[5px] border-t-0 group-hover/usb:bottom-[-14px]'
      } ${
        dark
          ? mounted
            ? 'bg-gradient-to-b from-[#2B3741] via-[#1C252C] to-[#11171C] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
            : 'bg-gradient-to-b from-[#36434F] via-[#242E37] to-[#171E24] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
          : mounted
            ? 'bg-gradient-to-b from-[#E7E9EE] via-[#C7CBD4] to-[#9FA6B3] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
            : 'bg-gradient-to-b from-[#ECEEF2] via-[#D0D4DD] to-[#ACB3BF] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
      }`}
    >
      {/* Dual square USB-A retention holes */}
      <span
        className={`block h-[5px] w-[5px] rounded-[1px] border ${
          dark
            ? 'border-[#040608] bg-[#0B0F13]'
            : 'border-[#555B66]/70 bg-[#2C2F36] shadow-[inset_1px_1px_0_rgba(0,0,0,0.45)]'
        }`}
      />
      <span
        className={`block h-[5px] w-[5px] rounded-[1px] border ${
          dark
            ? 'border-[#040608] bg-[#0B0F13]'
            : 'border-[#555B66]/70 bg-[#2C2F36] shadow-[inset_1px_1px_0_rgba(0,0,0,0.45)]'
        }`}
      />
      {/* Contact collar ridge & accent trace */}
      <span
        style={{ backgroundColor: mounted ? accent : '#C77D18' }}
        className={`absolute opacity-85 transition-opacity group-hover/usb:opacity-100 ${
          side === 'left'
            ? 'right-[1.5px] inset-y-1 w-[2.5px]'
            : side === 'right'
              ? 'left-[1.5px] inset-y-1 w-[2.5px]'
              : side === 'bottom'
                ? 'top-[1.5px] inset-x-1 h-[2.5px]'
                : 'bottom-[1.5px] inset-x-1 h-[2.5px]'
        }`}
      />
    </div>
  );
}

/** Crisp mecha corner lock reticles that snap visibly into place on hover or open state. */
function MechaCornerBrackets({ accent, alwaysVisible }: { accent: string; alwaysVisible: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-[3px] z-20 transition-opacity duration-150 ${
        alwaysVisible ? 'opacity-65 group-hover/usb:opacity-100' : 'opacity-0 group-hover/usb:opacity-100'
      }`}
    >
      <span
        style={{ borderColor: accent }}
        className="absolute left-0 top-0 h-2 w-2 border-l-[1.5px] border-t-[1.5px] transition-transform duration-150 group-hover/usb:translate-x-[1px] group-hover/usb:translate-y-[1px]"
      />
      <span
        style={{ borderColor: accent }}
        className="absolute right-0 top-0 h-2 w-2 border-r-[1.5px] border-t-[1.5px] transition-transform duration-150 group-hover/usb:-translate-x-[1px] group-hover/usb:translate-y-[1px]"
      />
      <span
        style={{ borderColor: accent }}
        className="absolute bottom-0 left-0 h-2 w-2 border-b-[1.5px] border-l-[1.5px] transition-transform duration-150 group-hover/usb:translate-x-[1px] group-hover/usb:-translate-y-[1px]"
      />
      <span
        style={{ borderColor: accent }}
        className="absolute bottom-0 right-0 h-2 w-2 border-b-[1.5px] border-r-[1.5px] transition-transform duration-150 group-hover/usb:-translate-x-[1px] group-hover/usb:-translate-y-[1px]"
      />
    </div>
  );
}

export function PluginUsbDongle({
  id,
  lang,
  mounted,
  expanded,
  landscape = false,
  dockSide,
  isDesktop,
  isDragging,
  overCore,
  isGenerating,
  strainRatio,
  connectRatio = 0,
  casebookPeriod,
  videoPreset,
  githubFocus = 'inbox',
  expandedWidth,
  artifactBatch,
  revealedArtifactCount,
  seenArtifactIds,
  shouldSuppressClick,
  onStartDrag,
  onStartPresetDrag,
  onToggleExpand,
  onToggleMount,
  onRunPluginTask,
  onOpenModal,
  onChangePeriod,
  onChangeVideoPreset,
  onChangeGithubFocus,
  onPreviewArtifact,
}: PluginUsbDongleProps) {
  const t = getCopy(lang);
  const isCasebook = id === 'casebook';
  const isVideo = id === 'video-digest';
  const isGithub = id === 'github-daily';
  const accent = isCasebook ? '#D94322' : isVideo ? '#235789' : '#1D6F42';
  const unitCode = isCasebook ? 'UNIT-01' : isVideo ? 'UNIT-02' : 'UNIT-03';
  const shortTitle = isCasebook
    ? lang === 'zh'
      ? 'B站日报'
      : 'Bili Daily'
    : isVideo
      ? lang === 'zh'
        ? '视频研读'
        : 'Video Study'
      : lang === 'zh'
        ? 'GitHub日报'
        : 'GH Daily';
  const fullTitle = isCasebook
    ? t.colPlugins.casebookTitle
    : isVideo
      ? t.colPlugins.videoTitle
      : t.colPlugins.githubTitle;

  const lcdBadgeText = isCasebook
    ? t.periods[casebookPeriod]
    : isVideo
      ? t.colPlugins.videoPresets[videoPreset]
      : t.colPlugins.githubPresets[githubFocus];
  const lcdFileCountText = isVideo
    ? lang === 'zh'
      ? '9 FILES'
      : '9 FILES'
    : lang === 'zh'
      ? '5 FILES'
      : '5 FILES';

  const effectiveSide: DockSide = isDesktop ? dockSide : 'bottom';
  const isVerticalCompact = isDesktop && !expanded && (effectiveSide === 'top' || effectiveSide === 'bottom');
  const compactDims = getUsbCompactDimensions(effectiveSide);
  const outerSpineOnRight = effectiveSide === 'right';
  const outerSpineOnBottom = effectiveSide === 'bottom';
  const showArtifacts =
    isGenerating || (revealedArtifactCount > 0 && Boolean(artifactBatch));

  // Position external artifact tray strictly outside the USB body on desktop so
  // stacked right-side dongles emit side-by-side outward trays without colliding.
  const sideFlankBottom = isDesktop && effectiveSide === 'bottom';
  const sideFlankRightCompact = isDesktop && !expanded && effectiveSide === 'right';
  const sideFlankLeftCompact = isDesktop && !expanded && effectiveSide === 'left';
  const desktopTrayPosClass = !isDesktop
    ? 'relative mt-2 justify-center'
    : sideFlankRightCompact
      ? 'lg:absolute lg:left-full lg:top-1/2 lg:-translate-y-1/2 lg:ml-2.5 lg:w-[144px] xl:w-[196px] lg:justify-start'
      : sideFlankLeftCompact
        ? 'lg:absolute lg:right-full lg:top-1/2 lg:-translate-y-1/2 lg:mr-2.5 lg:w-[144px] xl:w-[196px] lg:justify-end'
        : sideFlankBottom
          ? 'lg:absolute lg:left-full lg:top-1/2 lg:-translate-y-1/2 lg:ml-3 lg:w-[216px] lg:justify-start'
          : effectiveSide === 'top'
            ? 'lg:absolute lg:bottom-full lg:left-1/2 lg:-translate-x-1/2 lg:mb-2.5 lg:w-[272px] lg:justify-center'
            : 'lg:absolute lg:left-1/2 lg:-translate-x-1/2 lg:top-full lg:mt-2.5 lg:w-[280px] lg:justify-center';

  const artifactTrayNode = showArtifacts ? (
    <div
      data-artifact-tray={id}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`z-20 flex flex-wrap items-center gap-1.5 px-0.5 ${desktopTrayPosClass}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute border-dashed border-[#1D6F42]/65 ${
          sideFlankBottom || sideFlankRightCompact
            ? '-left-2.5 top-1/2 -translate-y-1/2 w-2.5 border-t-[1.5px]'
            : sideFlankLeftCompact
              ? '-right-2.5 top-1/2 -translate-y-1/2 w-2.5 border-t-[1.5px]'
              : `border-l-[1.5px] h-2.5 ${
                  effectiveSide === 'top'
                    ? '-bottom-2.5 left-1/2 -translate-x-1/2'
                    : '-top-2.5 left-1/2 -translate-x-1/2'
                }`
        }`}
      />
      {isGenerating && revealedArtifactCount === 0 && (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#1D6F42]/50 bg-[#FFFDF8] px-2.5 py-1 text-[10.5px] font-bold text-[#1D6F42] shadow-[1.5px_1.5px_0_#1D6F42]">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>{lang === 'zh' ? '流水线出件中…' : 'Emitting…'}</span>
        </span>
      )}
      {(artifactBatch?.items ?? []).slice(0, revealedArtifactCount).map((item) => {
        const Icon = ARTIFACT_FORMAT_ICONS[item.format];
        const unseen = !seenArtifactIds[item.id];
        return (
          <button
            key={item.id}
            type="button"
            data-artifact-btn={item.id}
            onClick={(e) => {
              e.stopPropagation();
              onPreviewArtifact(item.id);
            }}
            className="animate-artifact-pop group/art inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] px-2.5 py-1 text-[10.5px] font-extrabold text-[#1C1B18] shadow-[2px_2px_0_#1C1B18] hover:-translate-y-0.5 hover:bg-[#1C1B18] hover:text-[#FAF6EE] cursor-pointer transition-all"
          >
            <Icon className="h-3 w-3 shrink-0" style={{ color: item.accentColor }} />
            <span>{lang === 'zh' ? item.shortLabelZh : item.shortLabelEn}</span>
            {unseen && (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full shrink-0"
                style={{ backgroundColor: accent }}
              />
            )}
          </button>
        );
      })}
      {revealedArtifactCount >= 4 &&
        (() => {
          const retrievalEntry = (artifactBatch?.items ?? []).find((it) => it.stage === 'retrieval');
          if (!retrievalEntry) return null;
          const RIcon = ARTIFACT_FORMAT_ICONS[retrievalEntry.format];
          return (
            <button
              key={retrievalEntry.id}
              type="button"
              data-artifact-btn={retrievalEntry.id}
              onClick={(e) => {
                e.stopPropagation();
                onPreviewArtifact(retrievalEntry.id);
              }}
              className="animate-artifact-pop inline-flex items-center gap-1 rounded-full border-[1.5px] border-dashed border-[#1C1B18] bg-[#F4EEE1] px-2.5 py-1 text-[10.5px] font-extrabold text-[#1C1B18] hover:bg-[#1C1B18] hover:text-[#FAF6EE] cursor-pointer transition-all"
            >
              <RIcon className="h-3 w-3 shrink-0" style={{ color: retrievalEntry.accentColor }} />
              <span>{lang === 'zh' ? '阶段1 取证' : 'Stage 1 Raw'}</span>
            </button>
          );
        })()}
    </div>
  ) : null;

  const hoverShiftClass = !isDragging
    ? effectiveSide === 'left'
      ? 'hover:-translate-x-[2px]'
      : effectiveSide === 'right'
        ? 'hover:translate-x-[2px]'
        : effectiveSide === 'bottom'
          ? 'hover:translate-y-[2px]'
          : 'hover:-translate-y-[2px]'
    : '';

  return (
    <div className="relative flex flex-col items-center">
      <div
        className={`group/usb usb-mecha-shell relative ${
          isDesktop && !isDragging
            ? 'transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
            : ''
        }`}
        style={{
          width: isDesktop ? `${expanded ? expandedWidth : compactDims.width}px` : '100%',
        }}
      >
        <UsbConnectorStub
          side={effectiveSide}
          mounted={mounted}
          expanded={expanded}
          landscape={landscape}
          strainRatio={strainRatio}
          accent={isGithub ? '#9BEBA6' : accent}
          dark={isGithub}
        />

        <article
          data-socket-plugin={id}
          data-usb-mounted={mounted ? 'true' : 'false'}
          data-usb-expanded={expanded ? 'true' : 'false'}
          data-usb-orientation={isVerticalCompact ? 'vertical' : 'horizontal'}
          data-usb-dock-side={effectiveSide}
          data-usb-pull-strain={isDragging && strainRatio > 0.02 ? strainRatio.toFixed(2) : undefined}
          data-usb-connect-progress={isDragging && connectRatio > 0.02 ? connectRatio.toFixed(2) : undefined}
          onPointerMoveCapture={moveScout}
          onPointerLeave={resetScout}
          onPointerDown={(e) => {
            const target = e.target as HTMLElement;
            if (target.closest('button')) return;
            onStartDrag(e);
          }}
          onClick={(e) => {
            if (shouldSuppressClick()) return;
            const target = e.target as HTMLElement;
            if (target.closest('button')) return;
            onToggleExpand();
          }}
          style={{
            minHeight: expanded
              ? undefined
              : `${isVerticalCompact ? USB_VERTICAL_COMPACT_HEIGHT : USB_COMPACT_HEIGHT}px`,
            borderColor: isDragging && overCore ? '#D94322' : undefined,
          }}
          className={`group plugin-skill-card relative z-10 w-full select-none cursor-pointer transition-[transform,background-color,border-color,box-shadow] duration-200 ${hoverShiftClass} ${
            expanded
              ? `animate-mecha-chassis ${isGithub ? '' : 'drafting-paper'} overflow-hidden rounded-xl ${landscape ? 'px-3 py-2.5' : 'px-3.5 py-3'}`
              : 'overflow-hidden rounded-[12px]'
          } ${
            isDragging
              ? overCore
                ? 'cursor-grabbing shadow-[5px_5px_0px_#D94322] ring-2 ring-[#D94322]'
                : isGithub
                  ? 'cursor-grabbing shadow-[4px_4px_0px_#050709] ring-2 ring-[#9BEBA6]/50'
                  : 'cursor-grabbing shadow-[4px_4px_0px_#1C1B18] ring-2 ring-[#1C1B18]/40'
              : ''
          } ${
            isGithub
              ? mounted
                ? expanded
                  ? 'border-[1.5px] border-[#354249] bg-[#0B0E12] text-[#EAF0EB] shadow-[2.5px_2.5px_0px_#040608] hover:border-[#9BEBA6] hover:shadow-[4px_4px_0px_#1D6F42]'
                  : 'border-[1.5px] border-[#354249] bg-gradient-to-b from-[#232D36] via-[#151C22] to-[#0B0E12] text-[#EAF0EB] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-2px_0_rgba(0,0,0,0.45),2.5px_2.5px_0px_#040608] hover:border-[#9BEBA6] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),4px_4px_0px_#1D6F42]'
                : 'border-[1.5px] border-dashed border-[#4A5962] bg-gradient-to-b from-[#1D252D] to-[#11171C] text-[#D2DCE2] shadow-[2px_2px_0px_rgba(0,0,0,0.45)] hover:border-[#9BEBA6] hover:shadow-[3px_3px_0px_#1D6F42]'
              : mounted
                ? expanded
                  ? `border-[1.5px] border-[#1C1B18] bg-[#FFFDF8] shadow-[2.5px_2.5px_0px_#1C1B18] ${
                      isCasebook
                        ? 'hover:border-[#D94322] hover:shadow-[4px_4px_0px_#D94322]'
                        : 'hover:border-[#235789] hover:shadow-[4px_4px_0px_#235789]'
                    }`
                  : `border-[1.5px] border-[#1C1B18] bg-gradient-to-b from-[#FBF7EE] via-[#EFE6D2] to-[#DED2BA] shadow-[inset_0_1.5px_0_rgba(255,255,255,0.88),inset_0_-2px_0_rgba(110,96,72,0.22),2.5px_2.5px_0px_#1C1B18] ${
                      isCasebook
                        ? 'hover:border-[#D94322] hover:shadow-[inset_0_1.5px_0_rgba(255,255,255,0.9),4px_4px_0px_#D94322]'
                        : 'hover:border-[#235789] hover:shadow-[inset_0_1.5px_0_rgba(255,255,255,0.9),4px_4px_0px_#235789]'
                    }`
                : `border-[1.5px] border-dashed border-[#1C1B18]/55 bg-gradient-to-b from-[#F4EEE1] to-[#E2D8C4] shadow-[2px_2px_0px_rgba(28,27,24,0.35)] ${
                    isCasebook
                      ? 'hover:border-[#D94322] hover:shadow-[3px_3px_0px_#1C1B18]'
                      : 'hover:border-[#235789] hover:shadow-[3px_3px_0px_#1C1B18]'
                  }`
          }`}
        >
          {/* Hover Trace Glint Sweep */}
          <span
            aria-hidden="true"
            className={`usb-glint-bar pointer-events-none absolute inset-y-0 left-0 z-20 w-10 -skew-x-12 bg-gradient-to-r from-transparent ${
              isGithub ? 'via-[#9BEBA6]/20' : 'via-[#FFFDF8]/65'
            } to-transparent opacity-0`}
          />

          {/* Mecha Corner Targeting Brackets */}
          <MechaCornerBrackets accent={isGithub ? '#9BEBA6' : accent} alwaysVisible={expanded} />

          {/* Damping Pull-Out Strain Progress Rail (Disconnect Threshold) */}
          {isDragging && strainRatio > 0.02 && (
            <div
              aria-hidden="true"
              data-usb-disconnect-rail={id}
              className={`pointer-events-none absolute inset-x-2 bottom-[2px] z-30 h-[3px] overflow-hidden rounded-full ${
                isGithub ? 'bg-[#354249]' : 'bg-[#1C1B18]/15'
              }`}
            >
              <div
                className="h-full rounded-full transition-[width] duration-75 ease-linear"
                style={{
                  width: `${Math.round(strainRatio * 100)}%`,
                  backgroundColor: strainRatio >= 0.96 ? '#D94322' : '#B45309',
                }}
              />
            </div>
          )}

          {/* Magnetic Lock Align Progress Rail (Connect Threshold) */}
          {isDragging && connectRatio > 0.02 && strainRatio <= 0.02 && (
            <div
              aria-hidden="true"
              data-usb-connect-rail={id}
              className={`pointer-events-none absolute inset-x-2 bottom-[2px] z-30 h-[3px] overflow-hidden rounded-full ${
                isGithub ? 'bg-[#354249]' : 'bg-[#1C1B18]/15'
              }`}
            >
              <div
                className="h-full rounded-full transition-[width] duration-75 ease-linear"
                style={{
                  width: `${Math.round(connectRatio * 100)}%`,
                  backgroundColor: connectRatio >= 0.96 ? '#9BEBA6' : '#ABC0E9',
                }}
              />
            </div>
          )}

          {!expanded ? (
            isVerticalCompact ? (
              /* ORIGINAL VERTICAL COMPACT USB */
              <div
                className={`relative flex h-[155px] items-stretch p-2.5 gap-2 ${
                  outerSpineOnBottom ? 'flex-col-reverse' : 'flex-col'
                }`}
              >
                {isVideo && <StudyCardScanOverlay compact />}
                {isGithub && <GithubCardScanOverlay compact />}

                <div className="relative z-10 flex items-center justify-between">
                  <span className={`font-mono text-[9px] font-bold ${isGithub ? 'text-[#8B9BA5]' : 'text-[#8C8578]'}`}>
                    {unitCode}
                  </span>
                  <button
                    type="button"
                    data-usb-toggle={id}
                    aria-pressed={mounted}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleMount();
                    }}
                    className={`inline-flex items-center gap-1 rounded border-[1.5px] px-1.5 py-0.5 text-[9.5px] font-bold cursor-pointer ${
                      isGithub
                        ? 'border-[#354249] bg-[#161D24] text-[#9BEBA6]'
                        : 'border-[#1C1B18] bg-[#FFFDF8] text-[#1C1B18]'
                    }`}
                  >
                    {mounted ? <Unplug className="h-2.5 w-2.5" /> : <Plug className="h-2.5 w-2.5" />}
                    <span>{mounted ? (lang === 'zh' ? '拔出' : 'Eject') : lang === 'zh' ? '插接' : 'Plug'}</span>
                  </button>
                </div>

                <div className="relative flex flex-1 flex-col items-center justify-center text-center">
                  {isCasebook ? (
                    <MiniCasebookScout orientation="vertical" />
                  ) : isVideo ? (
                    <MiniStudyScanner orientation="vertical" />
                  ) : (
                    <MiniGithubScout orientation="vertical" />
                  )}
                  <span className={`relative z-10 text-[12px] font-extrabold ${isGithub ? 'text-[#EAF0EB]' : 'text-[#1C1B18]'}`}>
                    {shortTitle}
                  </span>
                  <span className={`relative z-10 mt-0.5 font-mono text-[9px] font-bold ${isGithub ? 'text-[#9BEBA6]' : 'text-[#5A554C]'}`}>
                    {isGenerating ? 'RUNNING…' : lcdBadgeText}
                  </span>
                </div>

                <div className="relative z-10 flex items-center justify-between font-mono text-[8.5px] text-[#8C8578]">
                  <span>{lcdFileCountText}</span>
                  <span>[+]</span>
                </div>
              </div>
            ) : (
              /* ORIGINAL HORIZONTAL COMPACT USB */
              <div
                className={`relative flex h-[68px] items-center justify-between px-3.5 py-2 ${
                  outerSpineOnRight ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                {isVideo && <StudyCardScanOverlay compact />}
                {isGithub && <GithubCardScanOverlay compact />}

                <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-md border-[1.5px] border-[#1C1B18]/30 bg-[#F4EEE1]/60 flex items-center justify-center">
                    {isCasebook ? (
                      <MiniCasebookScout orientation="horizontal" />
                    ) : isVideo ? (
                      <MiniStudyScanner orientation="horizontal" />
                    ) : (
                      <MiniGithubScout orientation="horizontal" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className={`flex items-center gap-1.5 font-mono text-[9px] font-bold ${isGithub ? 'text-[#8B9BA5]' : 'text-[#8C8578]'}`}>
                      <span>{unitCode}</span>
                      <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: mounted ? (isGithub ? '#9BEBA6' : '#1D6F42') : '#D94322' }} />
                      <span className="truncate">{lcdBadgeText}</span>
                    </div>
                    <div className={`text-[13px] font-extrabold truncate ${isGithub ? 'text-[#EAF0EB]' : 'text-[#1C1B18]'}`}>
                      {shortTitle}
                    </div>
                  </div>
                </div>

                <div className="relative z-10 flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-usb-toggle={id}
                    aria-pressed={mounted}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleMount();
                    }}
                    className={`inline-flex items-center gap-1 rounded border-[1.5px] px-2 py-1 text-[10px] font-bold cursor-pointer ${
                      isGithub
                        ? 'border-[#354249] bg-[#161D24] text-[#9BEBA6] hover:bg-[#1C2730]'
                        : 'border-[#1C1B18] bg-[#FFFDF8] text-[#1C1B18] hover:bg-[#F4EEE1]'
                    }`}
                  >
                    {mounted ? <Unplug className="h-3 w-3" /> : <Plug className="h-3 w-3" />}
                    <span>{mounted ? (lang === 'zh' ? '拔出' : 'Eject') : lang === 'zh' ? '插接' : 'Plug'}</span>
                  </button>
                </div>
              </div>
            )
          ) : (
            /* EXPANDED MULTI-STAGE MECHA PANEL (Stays expanded even during drag!) */
            <div key="mecha-open">
              {isVideo && <StudyCardScanOverlay />}
              {isGithub && <GithubCardScanOverlay />}

              {/* Layer 1: Bulkhead Armor Header Bar */}
              <div
                data-mecha-layer="chassis"
                className={`animate-mecha-header relative z-10 flex items-center justify-between gap-1.5 border-b pb-1.5 ${
                  isGithub ? 'border-[#2D3B43]' : 'border-dashed border-[#1C1B18]/18'
                }`}
              >
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    type="button"
                    aria-label={
                      lang === 'zh' ? `拖拽${shortTitle}插件` : `Drag ${shortTitle} module`
                    }
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onStartDrag(e);
                    }}
                    className={`inline-flex h-6 w-6 items-center justify-center rounded cursor-grab active:cursor-grabbing shrink-0 ${
                      isGithub ? 'text-[#8B9BA5] hover:text-[#EAF0EB]' : 'text-[#8C8578] hover:text-[#1C1B18]'
                    }`}
                  >
                    <GripHorizontal className="h-3.5 w-3.5" />
                  </button>
                  <div className="min-w-0">
                    <div
                      className={`flex items-center gap-1.5 font-mono text-[8.5px] font-bold tracking-wider ${
                        isGithub ? 'text-[#8B9BA5]' : 'text-[#8C8578]'
                      }`}
                    >
                      <span>{unitCode}</span>
                      <span
                        className="inline-block h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: mounted
                            ? isGithub
                              ? '#9BEBA6'
                              : '#1D6F42'
                            : '#F6CD91',
                        }}
                      />
                      <span className={isGithub && mounted ? 'text-[#9BEBA6]' : undefined}>
                        {mounted ? (isGithub ? 'TERM:LIVE' : 'BUS:LOCK') : 'IDLE'}
                      </span>
                    </div>
                    <h2
                      className={`text-[14px] font-extrabold leading-tight tracking-tight truncate ${
                        isGithub ? 'text-[#EAF0EB]' : 'text-[#1C1B18]'
                      }`}
                    >
                      <button
                        type="button"
                        data-usb-title-toggle={id}
                        title={
                          lang === 'zh'
                            ? '点击标题打开详情与 CLI 参数'
                            : 'Click title to open details & CLI'
                        }
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenModal();
                        }}
                        className="inline-flex max-w-full items-center gap-1 text-left hover:underline underline-offset-2 cursor-pointer transition-colors"
                        style={{ textDecorationColor: isGithub ? '#9BEBA6' : accent }}
                      >
                        <span className="truncate">{fullTitle}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      </button>
                    </h2>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-usb-toggle={id}
                    aria-pressed={mounted}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleMount();
                    }}
                    style={mounted && !isGithub ? { backgroundColor: accent } : undefined}
                    className={`inline-flex min-h-[24px] items-center gap-1 rounded border-[1.5px] px-1.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      isGithub
                        ? mounted
                          ? 'border-[#2D7A4D] bg-[#143021] text-[#9BEBA6] hover:bg-[#19402B]'
                          : 'border-[#354249] bg-[#161D24] text-[#EAF0EB] hover:border-[#9BEBA6]'
                        : mounted
                          ? 'border-[#1C1B18] text-[#FFFDF8]'
                          : 'border-[#1C1B18] bg-[#FFFDF8] text-[#1C1B18] hover:bg-[#F4EEE1]'
                    }`}
                  >
                    {mounted ? <Unplug className="h-3 w-3" /> : <Plug className="h-3 w-3" />}
                    <span>
                      {mounted ? (lang === 'zh' ? '拔出' : 'Eject') : lang === 'zh' ? '插接' : 'Plug'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-usb-collapse={id}
                    aria-expanded={true}
                    aria-label={
                      lang === 'zh' ? `收起为${shortTitle} U盘` : `Collapse ${shortTitle} to USB`
                    }
                    title={lang === 'zh' ? '收起为 U 盘' : 'Collapse to USB'}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleExpand();
                    }}
                    className={`inline-flex h-6 w-6 items-center justify-center rounded border-[1.5px] cursor-pointer transition-colors ${
                      isGithub
                        ? 'border-[#354249] bg-[#161D24] text-[#EAF0EB] hover:border-[#9BEBA6] hover:text-[#9BEBA6]'
                        : 'border-[#1C1B18]/45 bg-[#FAF6EE] text-[#1C1B18] hover:border-[#1C1B18] hover:bg-[#1C1B18] hover:text-[#FAF6EE]'
                    }`}
                  >
                    <Minimize2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {isGithub ? (
                landscape ? (
                  /* GITHUB DAILY: DISTINCT OBSIDIAN TERMINAL LANDSCAPE DECK */
                  <div className="relative z-10 mt-2 grid grid-cols-[minmax(0,1fr)_152px] items-stretch gap-2.5">
                    <div className="min-w-0 flex flex-col justify-between space-y-1.5">
                      <div data-mecha-layer="armor-wings" className="animate-mecha-header space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[12px] font-bold leading-snug text-[#EAF0EB] truncate">
                            {t.colPlugins.githubHook}
                          </p>
                          <span className="shrink-0 font-mono text-[10px] font-bold text-[#F6CD91] tabular-nums">
                            PR #48
                          </span>
                        </div>
                        <p className="font-mono text-[10.5px] leading-snug text-[#9BAAB2] tabular-nums truncate">
                          {lang === 'zh'
                            ? '@yancongya · 42 仓库 · 318 星标 · 14 事件'
                            : '@yancongya · 42 repos · 318 ★ · 14 events'}
                        </p>
                      </div>

                      <div
                        data-mecha-layer="deck"
                        className="animate-mecha-deck flex flex-wrap items-center gap-0.5 rounded-md border border-[#2D3B43] bg-[#10151A] p-0.5"
                      >
                        {GITHUB_PRESETS.map((gf) => {
                          const active = githubFocus === gf;
                          const isAuto = gf === 'auto';
                          return (
                            <button
                              key={gf}
                              type="button"
                              data-drag-preset={`github-${gf}`}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                onStartPresetDrag({ kind: 'github-preset', value: gf }, e);
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (shouldSuppressClick()) return;
                                onChangeGithubFocus?.(gf);
                              }}
                              className={`inline-flex min-h-[22px] items-center rounded px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors cursor-grab active:cursor-grabbing whitespace-nowrap ${
                                active
                                  ? isAuto
                                    ? 'border border-[#F6CD91]/70 bg-[#261F13] text-[#F6CD91]'
                                    : 'border border-[#9BEBA6]/70 bg-[#16241C] text-[#9BEBA6]'
                                  : 'border border-transparent text-[#9BAAB2] hover:text-[#EAF0EB]'
                              }`}
                            >
                              {t.colPlugins.githubPresets[gf]}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between pt-0.5">
                        <span className="font-mono text-[9.5px] text-[#8B9BA5]">
                          {lang === 'zh' ? '暗色终端晨读日报' : 'Dark terminal daily brief'}
                        </span>
                        <button
                          type="button"
                          data-card-run={id}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRunPluginTask();
                          }}
                          className="inline-flex min-h-[24px] items-center gap-1 rounded border border-[#9BEBA6]/80 bg-[#1D6F42] px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-[#FFFDF8] shadow-[1.5px_1.5px_0_#040608] hover:bg-[#238650] cursor-pointer transition-colors"
                        >
                          {isGenerating ? (
                            <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                          ) : (
                            <Play className="h-3 w-3 fill-current shrink-0" />
                          )}
                          <span>{isGenerating ? (lang === 'zh' ? '执行中…' : 'Running…') : lang === 'zh' ? '开始任务' : 'Run Task'}</span>
                        </button>
                      </div>
                    </div>

                    <div
                      data-mecha-layer="bay"
                      className="animate-mecha-bay rounded-md border border-[#2D3B43] bg-[#10151A] px-2 py-1.5 [&_.plugin-card-preview]:mt-0 [&_.plugin-card-preview]:h-[84px] [&_.plugin-card-stage]:h-[64px]"
                    >
                      <PluginCardPreview id={id} lang={lang} />
                    </div>
                  </div>
                ) : (
                  /* GITHUB DAILY: DISTINCT OBSIDIAN TERMINAL UPRIGHT DECK (MOBILE / SIDE DOCK) */
                  <>
                    <div data-mecha-layer="armor-wings" className="animate-mecha-header relative z-10 mt-2 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[12.5px] font-bold leading-snug text-[#EAF0EB]">
                          {t.colPlugins.githubHook}
                        </p>
                        <span className="shrink-0 font-mono text-[10px] font-bold text-[#F6CD91] tabular-nums">
                          PR #48
                        </span>
                      </div>
                      <p className="font-mono text-[11px] leading-[1.45] text-[#9BAAB2] tabular-nums">
                        {lang === 'zh'
                          ? '@yancongya · 42 仓库 · 318 ★ · 昨日 14 事件 · 待改 #48'
                          : '@yancongya · 42 repos · 318 ★ · 14 events · Action #48'}
                      </p>
                    </div>

                    <div
                      data-mecha-layer="bay"
                      className="animate-mecha-bay relative z-10 mt-2 rounded-lg border border-[#2D3B43] bg-[#10151A] px-2.5 py-1.5"
                    >
                      <PluginCardPreview id={id} lang={lang} />
                    </div>

                    <div data-mecha-layer="deck" className="animate-mecha-deck relative z-10">
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-0.5 rounded-md border border-[#2D3B43] bg-[#10151A] p-1">
                        {GITHUB_PRESETS.map((gf) => {
                          const active = githubFocus === gf;
                          const isAuto = gf === 'auto';
                          return (
                            <button
                              key={gf}
                              type="button"
                              data-drag-preset={`github-${gf}`}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                onStartPresetDrag({ kind: 'github-preset', value: gf }, e);
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (shouldSuppressClick()) return;
                                onChangeGithubFocus?.(gf);
                              }}
                              className={`inline-flex min-h-[24px] items-center rounded px-1.5 py-0.5 font-mono text-[10.5px] font-bold transition-colors cursor-grab active:cursor-grabbing whitespace-nowrap ${
                                active
                                  ? isAuto
                                    ? 'border border-[#F6CD91]/70 bg-[#261F13] text-[#F6CD91]'
                                    : 'border border-[#9BEBA6]/70 bg-[#16241C] text-[#9BEBA6]'
                                  : 'border border-transparent text-[#9BAAB2] hover:text-[#EAF0EB]'
                              }`}
                            >
                              {t.colPlugins.githubPresets[gf]}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#2D3B43] pt-2 font-mono text-[10px] text-[#8B9BA5]">
                        <span>{lang === 'zh' ? '点击标题看详情与 CLI' : 'Click title for CLI'}</span>
                        <button
                          type="button"
                          data-card-run={id}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRunPluginTask();
                          }}
                          className="inline-flex min-h-[26px] items-center gap-1 rounded border border-[#9BEBA6]/85 bg-[#1D6F42] px-2.5 py-1 font-mono text-[11px] font-bold text-[#FFFDF8] shadow-[1.5px_1.5px_0_#040608] hover:bg-[#238650] cursor-pointer transition-colors"
                        >
                          {isGenerating ? (
                            <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                          ) : (
                            <Play className="h-3 w-3 fill-current shrink-0" />
                          )}
                          <span>{isGenerating ? (lang === 'zh' ? '执行中…' : 'Running…') : lang === 'zh' ? '开始任务' : 'Run Task'}</span>
                        </button>
                      </div>
                    </div>
                  </>
                )
              ) : landscape ? (
                /* LANDSCAPE MECHA DECK (when docked on bottom / top with limited vertical room) */
                <div className="relative z-10 mt-2 grid grid-cols-[minmax(0,1fr)_148px] items-center gap-2.5">
                  <div className="min-w-0 space-y-1.5">
                    <div data-mecha-layer="armor-wings" className="animate-mecha-header space-y-0.5">
                      <p className="text-[12px] font-bold leading-snug text-[#1C1B18] truncate">
                        {isCasebook ? t.colPlugins.casebookHook : t.colPlugins.videoHook}
                      </p>
                      <p className="text-[11px] leading-snug text-[#5A554C] line-clamp-2">
                        {isCasebook ? t.colPlugins.casebookDesc : t.colPlugins.videoDesc}
                      </p>
                    </div>
                    <div data-mecha-layer="deck" className="animate-mecha-deck flex flex-wrap items-center gap-1 pt-0.5">
                      {isCasebook
                        ? PERIODS.map((p) => (
                            <button
                              key={p}
                              type="button"
                              data-drag-preset={`period-${p}`}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                onStartPresetDrag({ kind: 'period', value: p }, e);
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (shouldSuppressClick()) return;
                                onChangePeriod(p);
                              }}
                              className={`inline-flex min-h-[22px] items-center rounded px-1.5 py-0.5 text-[10.5px] font-bold transition-colors cursor-grab active:cursor-grabbing whitespace-nowrap ${
                                casebookPeriod === p
                                  ? 'border border-[#1C1B18] bg-[#FAF6EE] text-[#D94322]'
                                  : 'border border-transparent text-[#5A554C] hover:text-[#1C1B18]'
                              }`}
                            >
                              {t.periods[p]}
                            </button>
                          ))
                        : VIDEO_PRESETS.map((vp) => (
                            <button
                              key={vp}
                              type="button"
                              data-drag-preset={`video-${vp}`}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                onStartPresetDrag({ kind: 'video-preset', value: vp }, e);
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (shouldSuppressClick()) return;
                                onChangeVideoPreset(vp);
                              }}
                              className={`inline-flex min-h-[22px] items-center rounded px-1.5 py-0.5 text-[10.5px] font-semibold transition-colors cursor-grab active:cursor-grabbing whitespace-nowrap ${
                                videoPreset === vp
                                  ? 'border border-[#1C1B18] bg-[#FAF6EE] text-[#235789]'
                                  : 'border border-transparent text-[#5A554C] hover:text-[#1C1B18]'
                              }`}
                            >
                              {t.colPlugins.videoPresets[vp]}
                            </button>
                          ))}
                      <button
                        type="button"
                        data-card-run={id}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRunPluginTask();
                        }}
                        className="ml-auto inline-flex min-h-[24px] items-center gap-1 rounded border-[1.5px] border-[#1C1B18] bg-[#1D6F42] px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#FFFDF8] shadow-[1.5px_1.5px_0_#1C1B18] hover:bg-[#175935] cursor-pointer transition-colors"
                      >
                        {isGenerating ? (
                          <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                        ) : (
                          <Play className="h-3 w-3 fill-current shrink-0" />
                        )}
                        <span>{isGenerating ? (lang === 'zh' ? '执行中…' : 'Running…') : lang === 'zh' ? '开始任务' : 'Run Task'}</span>
                      </button>
                    </div>
                  </div>
                  <div data-mecha-layer="bay" className="animate-mecha-bay">
                    <PluginCardPreview id={id} lang={lang} />
                  </div>
                </div>
              ) : (
                /* UPRIGHT MULTI-STAGE MECHA DEPLOYMENT */
                <>
                  {/* Layer 2: Upper Armor Copy */}
                  <div data-mecha-layer="armor-wings" className="animate-mecha-header relative z-10 mt-2 space-y-1">
                    <p className="text-[12.5px] font-bold leading-snug text-[#1C1B18]">
                      {isCasebook ? t.colPlugins.casebookHook : t.colPlugins.videoHook}
                    </p>
                    <p className="text-[12px] leading-[1.5] text-[#5A554C]">
                      {isCasebook ? t.colPlugins.casebookDesc : t.colPlugins.videoDesc}
                    </p>
                  </div>

                  {/* Layer 3: Inner Telemetry Artwork Bay */}
                  <div data-mecha-layer="bay" className="animate-mecha-bay relative z-10">
                    <PluginCardPreview id={id} lang={lang} />
                  </div>

                  {/* Layer 4: Lower Tactical Preset Deck */}
                  <div data-mecha-layer="deck" className="animate-mecha-deck relative z-10">
                    {isCasebook ? (
                      <div className="mt-2 flex items-center justify-between border-t border-dashed border-[#1C1B18]/18 pt-2">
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
                                onStartPresetDrag({ kind: 'period', value: p }, e);
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (shouldSuppressClick()) return;
                                onChangePeriod(p);
                              }}
                              className={`inline-flex min-h-[25px] items-center rounded px-1.5 py-0.5 text-[11px] font-bold transition-colors cursor-grab active:cursor-grabbing whitespace-nowrap ${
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
                    ) : (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-dashed border-[#1C1B18]/18 pt-2">
                        {VIDEO_PRESETS.map((vp) => (
                          <button
                            key={vp}
                            type="button"
                            data-drag-preset={`video-${vp}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              onStartPresetDrag({ kind: 'video-preset', value: vp }, e);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (shouldSuppressClick()) return;
                              onChangeVideoPreset(vp);
                            }}
                            className={`inline-flex min-h-[25px] items-center rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors cursor-grab active:cursor-grabbing whitespace-nowrap ${
                              videoPreset === vp
                                ? 'border border-[#1C1B18] bg-[#FAF6EE] text-[#235789]'
                                : 'border border-transparent text-[#5A554C] hover:text-[#1C1B18]'
                            }`}
                          >
                            {t.colPlugins.videoPresets[vp]}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-dashed border-[#1C1B18]/18 pt-2 text-[10.5px] font-medium text-[#7B7468]">
                      <span>{lang === 'zh' ? '点击标题看详情与 CLI' : 'Click title for details'}</span>
                      <button
                        type="button"
                        data-card-run={id}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRunPluginTask();
                        }}
                        className="inline-flex min-h-[26px] items-center gap-1 rounded-md border-[1.5px] border-[#1C1B18] bg-[#1D6F42] px-2.5 py-1 text-[11px] font-extrabold text-[#FFFDF8] shadow-[1.5px_1.5px_0_#1C1B18] hover:bg-[#175935] cursor-pointer transition-colors"
                      >
                        {isGenerating ? (
                          <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                        ) : (
                          <Play className="h-3 w-3 fill-current shrink-0" />
                        )}
                        <span>{isGenerating ? (lang === 'zh' ? '执行中…' : 'Running…') : lang === 'zh' ? '开始任务' : 'Run Task'}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </article>
      </div>

      {artifactTrayNode}
    </div>
  );
}

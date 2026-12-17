import type { WechatMode, WechatPeriod } from '../data/mockArtifacts';
import {
  DeliveryFormat,
  GithubFocusPreset,
  PeriodPreset,
  PluginId,
  VideoPreset,
} from '../data/casebookData';

export interface Offset2D {
  x: number;
  y: number;
}

export type DockSide = 'left' | 'right' | 'top' | 'bottom';

export type DragToken =
  | {
      kind: 'plugin';
      id: PluginId;
      currentlyMounted: boolean;
      originOffset: Offset2D;
      expanded: boolean;
      cardWidth: number;
      cardHeight: number;
    }
  | { kind: 'period'; value: PeriodPreset }
  | { kind: 'video-preset'; value: VideoPreset }
  | { kind: 'github-preset'; value: GithubFocusPreset }
  | { kind: 'wechat-period'; value: WechatPeriod }
  | { kind: 'wechat-mode'; value: WechatMode }
  | { kind: 'format'; value: DeliveryFormat };

export interface DragSession {
  token: DragToken;
  startX: number;
  startY: number;
  x: number;
  y: number;
  isDragging: boolean;
}

export interface DropRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const USB_COMPACT_WIDTH = 142;
export const USB_COMPACT_HEIGHT = 48;
export const USB_VERTICAL_COMPACT_WIDTH = 64;
export const USB_VERTICAL_COMPACT_HEIGHT = 126;
export const USB_PORT_ANCHOR_Y = Math.round(USB_COMPACT_HEIGHT / 2);
export const USB_EXPANDED_WIDTH = 288;
export const USB_EXPANDED_ESTIMATED_HEIGHT = 312;
export const USB_LANDSCAPE_EXPANDED_WIDTH = 388;
export const USB_LANDSCAPE_EXPANDED_HEIGHT = 190;
export const USB_FLUSH_GAP = 10;
export const USB_UNPLUG_EJECT_DIST = 58;

export function getUsbCompactDimensions(side: DockSide): { width: number; height: number } {
  if (side === 'top' || side === 'bottom') {
    return {
      width: USB_VERTICAL_COMPACT_WIDTH,
      height: USB_VERTICAL_COMPACT_HEIGHT,
    };
  }
  return {
    width: USB_COMPACT_WIDTH,
    height: USB_COMPACT_HEIGHT,
  };
}

// The three existing modules dock left; WeChat docks on the opposite rail. The offsets
// stack them vertically (compact dongle is 142x48) so they never overlap.
export const LEFT_DOCK_LANE_OFFSET: Record<PluginId, number> = {
  casebook: -104,
  'video-digest': 0,
  'github-daily': 104,
  'wechat-summary': 0,
};

export const DEFAULT_PLUGIN_OFFSETS: Record<PluginId, Offset2D> = {
  casebook: { x: -381, y: LEFT_DOCK_LANE_OFFSET.casebook },
  'video-digest': { x: -381, y: LEFT_DOCK_LANE_OFFSET['video-digest'] },
  'github-daily': { x: -381, y: LEFT_DOCK_LANE_OFFSET['github-daily'] },
  'wechat-summary': { x: 381, y: 0 },
};

export const DEFAULT_PLUGIN_DOCK_SIDES: Record<PluginId, DockSide> = {
  casebook: 'left',
  'video-digest': 'left',
  'github-daily': 'left',
  'wechat-summary': 'right',
};

/**
 * A mounted USB dongle only pops out after being pulled outward past the
 * distance threshold AND held against the damping spring for this long.
 */
export const CORD_SNAP_HOLD_MS = 450;
/** Time window for an unmounted USB held inside Core's magnetic dock zone to lock & chime ready. */
export const CONNECT_LOCK_HOLD_MS = 360;
export const USB_PULL_UNPLUG_DISTANCE = 56;

/**
 * Quantize normalized threshold hold progress [0, 1] into discrete stepped cues
 * so audio ticks fire cleanly at evenly spaced intervals without buzz.
 */
export function computeThresholdStep(progress: number, stepCount = 4): number {
  const clamped = Math.max(0, Math.min(1, progress));
  const total = Math.max(1, Math.floor(stepCount));
  return Math.min(total - 1, Math.floor(clamped * total));
}

/** Distance from the drag boundary that still counts as "pinned at the edge" (px). */
export const CORD_EDGE_TOLERANCE = 12;

/** Minimum outward travel before damping resistance engages (px). */
export const CORD_MIN_STRETCH = 12;

/**
 * Gap within which a USB plugin counts as "ready to auto-align & snap in".
 */
export const SNAP_ACCEPT_GAP = 68;

export function clampOffset2D(
  offset: Offset2D,
  maxAbsX = 520,
  maxAbsY = 260
): Offset2D {
  return {
    x: Math.max(-maxAbsX, Math.min(maxAbsX, offset.x)),
    y: Math.max(-maxAbsY, Math.min(maxAbsY, offset.y)),
  };
}

export function isPointInDropZone(
  x: number,
  y: number,
  rect: DropRect,
  padding = 24
): boolean {
  return (
    x >= rect.left - padding &&
    x <= rect.right + padding &&
    y >= rect.top - padding &&
    y <= rect.bottom + padding
  );
}

/** 2D distance from nearest facing card edge to Core edge (<= 0 means overlapping inside Core) */
export function computeEdgeGapToCore(
  offset: Offset2D,
  coreHalfWidth = 262,
  cardHalfWidth = 136,
  coreHalfHeight = 196,
  cardHalfHeight = 56,
  coreCenterY = 0
): number {
  const horizGap = Math.abs(offset.x) - (coreHalfWidth + cardHalfWidth);
  const vertGap = Math.abs(offset.y - coreCenterY) - (coreHalfHeight + cardHalfHeight);
  if (horizGap > 0 && vertGap > 0) return Math.hypot(horizGap, vertGap);
  if (horizGap > 0) return horizGap;
  if (vertGap > 0) return vertGap;
  return Math.max(horizGap, vertGap);
}

/**
 * Automatically determine which boundary edge of the Core a USB plugin faces,
 * using normalized aspect-ratio coordinates matching SketchCanvasStage.
 */
export function resolveDockSide(
  offset: Offset2D,
  coreHalfWidth = 280,
  coreHalfHeight = 190,
  coreCenterY = 0,
  fallbackSide: DockSide = 'left'
): DockSide {
  const dx = offset.x;
  const dy = offset.y - coreCenterY;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return fallbackSide;

  const nx = dx / Math.max(1, coreHalfWidth);
  const ny = dy / Math.max(1, coreHalfHeight);

  if (Math.abs(nx) >= Math.abs(ny)) {
    return dx < 0 ? 'left' : 'right';
  }
  return dy >= 0 ? 'bottom' : 'top';
}

/**
 * Compute flush dock offset so the USB connector seats right into the Core's
 * boundary on the resolved side, while preserving sliding along that edge.
 */
export function getUsbFlushDockOffset(
  currentOffset: Offset2D,
  side: DockSide,
  coreHalfWidth = 280,
  coreHalfHeight = 190,
  coreCenterY = 0,
  usbHalfWidth = USB_COMPACT_WIDTH / 2,
  usbHalfHeight = USB_COMPACT_HEIGHT / 2,
  flushGap = USB_FLUSH_GAP
): Offset2D {
  const slideLimitY = Math.max(24, coreHalfHeight - usbHalfHeight - 10);
  const slideLimitX = Math.max(40, coreHalfWidth - usbHalfWidth - 16);

  if (side === 'left') {
    return {
      x: -(coreHalfWidth + usbHalfWidth + flushGap),
      y: Math.max(coreCenterY - slideLimitY, Math.min(coreCenterY + slideLimitY, currentOffset.y)),
    };
  }
  if (side === 'right') {
    return {
      x: coreHalfWidth + usbHalfWidth + flushGap,
      y: Math.max(coreCenterY - slideLimitY, Math.min(coreCenterY + slideLimitY, currentOffset.y)),
    };
  }
  if (side === 'bottom') {
    return {
      x: Math.max(-slideLimitX, Math.min(slideLimitX, currentOffset.x)),
      y: coreCenterY + coreHalfHeight + usbHalfHeight + flushGap,
    };
  }
  return {
    x: Math.max(-slideLimitX, Math.min(slideLimitX, currentOffset.x)),
    y: coreCenterY - (coreHalfHeight + usbHalfHeight + flushGap),
  };
}

/** Move a freshly unplugged USB dongle outward along its dock normal so its metal tip is visible. */
export function getUnpluggedEjectOffset(
  currentOffset: Offset2D,
  side: DockSide,
  ejectDist = USB_UNPLUG_EJECT_DIST
): Offset2D {
  if (side === 'left') return { x: currentOffset.x - ejectDist, y: currentOffset.y };
  if (side === 'right') return { x: currentOffset.x + ejectDist, y: currentOffset.y };
  if (side === 'bottom') return { x: currentOffset.x, y: currentOffset.y + ejectDist };
  return { x: currentOffset.x, y: currentOffset.y - ejectDist };
}

export interface PullDampingResult {
  dampedOffset: Offset2D;
  outwardPullPx: number;
  strainRatio: number;
  exceedsDistance: boolean;
}

/**
 * Apply physical spring resistance when pulling a mounted USB dongle outward
 * from its docked Core boundary, keeping sliding along the edge smooth.
 */
export function computePullDamping(
  rawOffset: Offset2D,
  dockSide: DockSide,
  coreHalfWidth = 280,
  coreHalfHeight = 190,
  coreCenterY = 0,
  usbHalfWidth = USB_COMPACT_WIDTH / 2,
  usbHalfHeight = USB_COMPACT_HEIGHT / 2,
  pullThreshold = USB_PULL_UNPLUG_DISTANCE
): PullDampingResult {
  const flush = getUsbFlushDockOffset(
    rawOffset,
    dockSide,
    coreHalfWidth,
    coreHalfHeight,
    coreCenterY,
    usbHalfWidth,
    usbHalfHeight
  );

  let outwardPullPx = 0;
  if (dockSide === 'left') {
    outwardPullPx = Math.max(0, flush.x - rawOffset.x);
  } else if (dockSide === 'right') {
    outwardPullPx = Math.max(0, rawOffset.x - flush.x);
  } else if (dockSide === 'bottom') {
    outwardPullPx = Math.max(0, rawOffset.y - flush.y);
  } else {
    outwardPullPx = Math.max(0, flush.y - rawOffset.y);
  }

  // Rubber-band damping: pulls only ~36% of raw travel before pop-out
  const maxVisualPull = 26;
  const dampedPull =
    outwardPullPx <= 0
      ? 0
      : (outwardPullPx * maxVisualPull) / (outwardPullPx + maxVisualPull * 1.45);

  const dampedOffset: Offset2D = { ...rawOffset };
  if (dockSide === 'left') {
    dampedOffset.x = rawOffset.x < flush.x ? flush.x - dampedPull : flush.x;
  } else if (dockSide === 'right') {
    dampedOffset.x = rawOffset.x > flush.x ? flush.x + dampedPull : flush.x;
  } else if (dockSide === 'bottom') {
    dampedOffset.y = rawOffset.y > flush.y ? flush.y + dampedPull : flush.y;
  } else {
    dampedOffset.y = rawOffset.y < flush.y ? flush.y - dampedPull : flush.y;
  }

  const strainRatio = Math.min(1, outwardPullPx / Math.max(1, pullThreshold));
  return {
    dampedOffset,
    outwardPullPx,
    strainRatio,
    exceedsDistance: outwardPullPx >= pullThreshold,
  };
}

export interface AdaptiveExpandInput {
  dockSide: DockSide;
  compactOffset: Offset2D;
  compactWidth?: number;
  compactHeight?: number;
  expandedWidth?: number;
  expandedHeight?: number;
  coreHalfWidth?: number;
  coreHalfHeight?: number;
  coreCenterY?: number;
  stageWidth?: number;
  stageHeight?: number;
  topClearance?: number;
}

export interface AdaptiveExpandLayout {
  renderOffset: Offset2D;
  expandedWidth: number;
  expandedHeight: number;
  landscape: boolean;
  coreNudgeX: number;
  coreNudgeY: number;
  collapseOpposite: boolean;
}

/**
 * Computes an outward-anchored position and optional Core counter-nudge when
 * clicking a USB dongle to expand, ensuring it never overlaps the Core or clips
 * outside the stage on any of the 4 dock boundaries.
 */
export function computeAdaptiveExpandLayout({
  dockSide,
  compactOffset,
  compactWidth,
  compactHeight,
  expandedWidth = USB_EXPANDED_WIDTH,
  expandedHeight = USB_EXPANDED_ESTIMATED_HEIGHT,
  coreHalfWidth = 280,
  coreHalfHeight = 196,
  coreCenterY = 0,
  stageWidth = 1440,
  stageHeight = 820,
  topClearance = 176,
}: AdaptiveExpandInput): AdaptiveExpandLayout {
  const defaultCompact = getUsbCompactDimensions(dockSide);
  const effCompactW = compactWidth ?? defaultCompact.width;
  const effCompactH = compactHeight ?? defaultCompact.height;
  const stageHalfW = stageWidth / 2;
  const stageHalfH = stageHeight / 2;
  const edgePad = 14;

  let finalWidth = expandedWidth;
  let finalHeight = expandedHeight;
  let coreNudgeX = 0;
  let coreNudgeY = 0;
  let collapseOpposite = false;

  if (dockSide === 'left' || dockSide === 'right') {
    const sign = dockSide === 'left' ? -1 : 1;
    const dockEdgeX = compactOffset.x - sign * (effCompactW / 2); // edge nearest Core
    const availableSpace = Math.max(180, stageHalfW - edgePad - Math.abs(dockEdgeX));

    if (availableSpace < expandedWidth) {
      collapseOpposite = true;
      const compressedW = Math.max(248, Math.min(expandedWidth, availableSpace + 44));
      finalWidth = compressedW;
      const deficit = Math.max(0, finalWidth - availableSpace);
      // Nudge Core gently in the opposite direction to create breathing room
      coreNudgeX = -sign * Math.min(64, Math.ceil(deficit));
    }

    const shiftedDockEdgeX = dockEdgeX + coreNudgeX;
    const centerX = shiftedDockEdgeX + sign * (finalWidth / 2);

    // Anchor near compact top edge so USB port stays lined up, clamped inside stage
    const desiredTopY = compactOffset.y - effCompactH / 2;
    const minTopY = -stageHalfH + topClearance;
    const maxTopY = stageHalfH - finalHeight - edgePad;
    const clampedTopY = Math.max(minTopY, Math.min(Math.max(minTopY, maxTopY), desiredTopY));
    const centerY = clampedTopY + finalHeight / 2;

    return {
      renderOffset: { x: centerX, y: centerY },
      expandedWidth: finalWidth,
      expandedHeight: finalHeight,
      landscape: false,
      coreNudgeX,
      coreNudgeY: 0,
      collapseOpposite,
    };
  }

  if (dockSide === 'bottom') {
    const dockTopY = compactOffset.y - effCompactH / 2;
    const availBottom = stageHalfH - edgePad - dockTopY;

    if (availBottom >= finalHeight) {
      const centerX = Math.max(
        -stageHalfW + finalWidth / 2 + edgePad,
        Math.min(stageHalfW - finalWidth / 2 - edgePad, compactOffset.x)
      );
      return {
        renderOffset: { x: centerX, y: dockTopY + finalHeight / 2 },
        expandedWidth: finalWidth,
        expandedHeight: finalHeight,
        landscape: false,
        coreNudgeX: 0,
        coreNudgeY: 0,
        collapseOpposite: false,
      };
    }

    // Use sleek landscape mecha deck below Core and gently nudge Core up if still tight
    finalWidth = Math.min(USB_LANDSCAPE_EXPANDED_WIDTH, Math.max(288, stageWidth - edgePad * 2));
    finalHeight = USB_LANDSCAPE_EXPANDED_HEIGHT;
    const deficit = Math.max(0, finalHeight - availBottom);
    if (deficit > 0) {
      coreNudgeY = -Math.min(54, Math.ceil(deficit));
    }
    const shiftedDockTopY = Math.max(
      coreCenterY + coreHalfHeight + coreNudgeY + USB_FLUSH_GAP,
      dockTopY + coreNudgeY
    );
    const centerX = Math.max(
      -stageHalfW + finalWidth / 2 + edgePad,
      Math.min(stageHalfW - finalWidth / 2 - edgePad, compactOffset.x)
    );
    const maxCenterY = stageHalfH - finalHeight / 2 - edgePad;
    const centerY = Math.min(maxCenterY, shiftedDockTopY + finalHeight / 2);

    return {
      renderOffset: { x: centerX, y: centerY },
      expandedWidth: finalWidth,
      expandedHeight: finalHeight,
      landscape: true,
      coreNudgeX: 0,
      coreNudgeY,
      collapseOpposite: false,
    };
  }

  // dockSide === 'top'
  const dockBottomY = compactOffset.y + effCompactH / 2;
  const minAllowedTopY = -stageHalfH + topClearance;
  const availTop = dockBottomY - minAllowedTopY;
  if (availTop >= USB_LANDSCAPE_EXPANDED_HEIGHT) {
    finalWidth = Math.min(USB_LANDSCAPE_EXPANDED_WIDTH, Math.max(288, stageWidth - edgePad * 2));
    finalHeight = USB_LANDSCAPE_EXPANDED_HEIGHT;
    const centerX = Math.max(
      -stageHalfW + finalWidth / 2 + edgePad,
      Math.min(stageHalfW - finalWidth / 2 - edgePad, compactOffset.x)
    );
    return {
      renderOffset: { x: centerX, y: dockBottomY - finalHeight / 2 },
      expandedWidth: finalWidth,
      expandedHeight: finalHeight,
      landscape: true,
      coreNudgeX: 0,
      coreNudgeY: 0,
      collapseOpposite: false,
    };
  }

  // Above Core is crowded by Bot Hub: swing open laterally outside nearest Core shoulder
  const sideSign = compactOffset.x >= 0 ? 1 : -1;
  const shoulderEdgeX = sideSign * (coreHalfWidth + USB_FLUSH_GAP);
  const availSide = Math.max(180, stageHalfW - edgePad - Math.abs(shoulderEdgeX));
  if (availSide < finalWidth) {
    collapseOpposite = true;
    finalWidth = Math.max(248, Math.min(finalWidth, availSide + 44));
    coreNudgeX = -sideSign * Math.min(64, Math.ceil(Math.max(0, finalWidth - availSide)));
  }
  const centerX = shoulderEdgeX + coreNudgeX + sideSign * (finalWidth / 2);
  const maxTopY = stageHalfH - finalHeight - edgePad;
  const clampedTopY = Math.max(minAllowedTopY, Math.min(Math.max(minAllowedTopY, maxTopY), minAllowedTopY));
  return {
    renderOffset: { x: centerX, y: clampedTopY + finalHeight / 2 },
    expandedWidth: finalWidth,
    expandedHeight: finalHeight,
    landscape: false,
    coreNudgeX,
    coreNudgeY: 0,
    collapseOpposite,
  };
}

/** Compute clean magnetic dock position around the Core (Left, Right, or Bottom bay) */
export function getMagneticDockOffset(
  currentOffset: Offset2D,
  originOffset: Offset2D,
  dockDistanceX = 446,
  coreCenterY = 0,
  bottomDockY = 248
): Offset2D {
  const dy = currentOffset.y - coreCenterY;
  if (Math.abs(currentOffset.x) < 170 && dy > 105) {
    return {
      x: 0,
      y: bottomDockY,
    };
  }
  const sign =
    Math.abs(currentOffset.x) > 36
      ? Math.sign(currentOffset.x)
      : originOffset.x !== 0
        ? Math.sign(originOffset.x)
        : -1;
  return {
    x: sign * dockDistanceX,
    y: Math.max(-165, Math.min(130, currentOffset.y)),
  };
}

export function resolvePluginDrop(
  activePlugins: PluginId[],
  pluginId: PluginId,
  droppedInSnapZone: boolean,
  wasMounted: boolean,
  distanceFromCoreCenter?: number,
  ejectThreshold = 530
): { nextPlugins: PluginId[]; changed: boolean } {
  if (droppedInSnapZone && !wasMounted) {
    return {
      nextPlugins: [...activePlugins, pluginId],
      changed: true,
    };
  }
  if (
    wasMounted &&
    !droppedInSnapZone &&
    typeof distanceFromCoreCenter === 'number' &&
    distanceFromCoreCenter >= ejectThreshold
  ) {
    return {
      nextPlugins: activePlugins.filter((id) => id !== pluginId),
      changed: true,
    };
  }
  return {
    nextPlugins: activePlugins,
    changed: false,
  };
}

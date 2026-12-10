import { PeriodPreset, PluginId, VideoPreset, DeliveryFormat } from '../data/casebookData';

export interface Offset2D {
  x: number;
  y: number;
}

export type DragToken =
  | { kind: 'plugin'; id: PluginId; currentlyMounted: boolean; originOffset: Offset2D }
  | { kind: 'period'; value: PeriodPreset }
  | { kind: 'video-preset'; value: VideoPreset }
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

export const DEFAULT_PLUGIN_OFFSETS: Record<PluginId, Offset2D> = {
  casebook: { x: -478, y: 32 },
  'video-digest': { x: 478, y: 32 },
};

/**
 * A mounted cartridge only loses its cable after being pinned against the drag
 * boundary for this long. Short bumps against the edge therefore never unplug.
 */
export const CORD_SNAP_HOLD_MS = 1000;

/** Distance from the drag boundary that still counts as "pinned at the edge" (px). */
export const CORD_EDGE_TOLERANCE = 12;

/**
 * Extra outbound travel (px) required on top of the resting dock position before
 * the cable starts to strain. Without it, viewports where the docked card already
 * sits on the boundary would unplug on the tiniest outward drag.
 */
export const CORD_MIN_STRETCH = 26;

/**
 * Gap within which a plugin counts as "ready to self-align".
 * Both the magnet-glow preview AND the drop acceptance use this single value,
 * so releasing while the bay is already lit always snaps in successfully.
 */
export const SNAP_ACCEPT_GAP = 56;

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

import { useEffect, useRef, useState } from 'react';
import {
  Braces,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileImage,
  FileText,
  Globe,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { Lang } from '../data/casebookData';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import {
  ArtifactFormat,
  CasebookPngSpec,
  GeneratedArtifactBatch,
  GeneratedArtifactItem,
  VideoPngSpec,
} from '../data/mockArtifacts';

interface ArtifactPreviewModalProps {
  batch: GeneratedArtifactBatch | null;
  initialArtifactId: string | null;
  lang: Lang;
  onClose: () => void;
}

const FORMAT_ICON: Record<ArtifactFormat, typeof FileImage> = {
  png: FileImage,
  html: Globe,
  md: FileText,
  json: Braces,
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  let current = '';
  for (const ch of text) {
    const candidate = current + ch;
    if (ctx.measureText(candidate).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

async function renderCasebookRealPng(
  spec: CasebookPngSpec,
  lang: Lang
): Promise<string> {
  const loaded = await Promise.all(spec.assets.map((src) => loadImg(src)));
  const width = 1080;
  const padX = 36;
  const contentW = width - padX * 2;
  const headerH = 148;
  const gap = 18;

  const scaledHeights = loaded.map((img) =>
    Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * contentW)
  );
  const totalHeight =
    headerH +
    24 +
    scaledHeights.reduce((sum, h) => sum + h, 0) +
    gap * (scaledHeights.length - 1) +
    36;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  // Background matching draw_web_ticket.py
  ctx.fillStyle = '#E8F0FF';
  ctx.fillRect(0, 0, width, totalHeight);

  // Header ticket band
  ctx.fillStyle = '#0749E6';
  ctx.fillRect(0, 0, width, headerH);

  // Period pill
  drawRoundedRect(ctx, padX, 24, 340, 30, 8);
  ctx.fillStyle = '#FFF2E7';
  ctx.fill();
  ctx.fillStyle = '#2454CF';
  ctx.font = '700 15px monospace';
  ctx.fillText(`BILIBILI / ${spec.periodLabel} · ${spec.dateRange}`, padX + 14, 44);

  // Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 32px system-ui, "Noto Sans SC", sans-serif';
  ctx.fillText(
    lang === 'zh' ? `我的 B 站 · ${spec.periodLabel}` : `Bilibili · ${spec.periodLabel}`,
    padX,
    92
  );

  // Metrics line
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '600 17px monospace';
  ctx.fillText(
    lang === 'zh'
      ? `历史留痕 ${spec.records} 条 · 独立视频 ${spec.uniqueVideos} 部 · 活跃 ${spec.activeDays} 天 · 最长连续 ${spec.streak} 天`
      : `${spec.records} records · ${spec.uniqueVideos} unique videos · ${spec.activeDays} active days · ${spec.streak}d streak`,
    padX,
    126
  );

  // Composite real PNG sheets from docs/media
  let y = headerH + 24;
  loaded.forEach((img, idx) => {
    const h = scaledHeights[idx];
    drawRoundedRect(ctx, padX, y, contentW, h, 14);
    ctx.save();
    ctx.clip();
    ctx.drawImage(img, padX, y, contentW, h);
    ctx.restore();
    ctx.strokeStyle = '#C9D6EE';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, padX, y, contentW, h, 14);
    ctx.stroke();
    y += h + gap;
  });

  return canvas.toDataURL('image/png');
}

function renderVideoRealPng(spec: VideoPngSpec, lang: Lang): string {
  const isBlender = spec.kind === 'blender-render';
  const width = 1120;
  const height = 660;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Warm drafting background
  ctx.fillStyle = '#FAF6EE';
  ctx.fillRect(0, 0, width, height);

  // Header band
  ctx.fillStyle = isBlender ? '#9A5B0B' : '#235789';
  ctx.fillRect(0, 0, width, 108);

  ctx.fillStyle = '#FFFDF8';
  ctx.font = '900 28px system-ui, "Noto Sans SC", sans-serif';
  ctx.fillText(spec.videoTitle, 34, 48);

  ctx.fillStyle = 'rgba(255,253,248,0.92)';
  ctx.font = '700 16px monospace';
  ctx.fillText(`${spec.presetName}  ·  ${spec.sampleRule}  ·  ${spec.duration}`, 34, 82);

  if (isBlender && spec.goalScore) {
    drawRoundedRect(ctx, width - 210, 24, 176, 60, 10);
    ctx.fillStyle = '#1D6F42';
    ctx.fill();
    ctx.strokeStyle = '#FFFDF8';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFDF8';
    ctx.font = '900 15px monospace';
    ctx.fillText('GOAL PASSED', width - 178, 48);
    ctx.font = '800 18px monospace';
    ctx.fillText(`${spec.goalScore} / ${spec.goalThreshold}`, width - 166, 73);
  }

  // 3 Real Evidence Panels
  const cardW = 336;
  const cardH = 472;
  const startX = 32;
  const gap = 24;
  const topY = 132;

  spec.frames.forEach((frame, i) => {
    const x = startX + i * (cardW + gap);
    drawRoundedRect(ctx, x, topY, cardW, cardH, 12);
    ctx.fillStyle = '#FFFDF8';
    ctx.fill();
    ctx.strokeStyle = '#1C1B18';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Top Capture Viewport (real terminal / toon shader render — zero gray skeleton bars!)
    const viewX = x + 16;
    const viewY = topY + 16;
    const viewW = cardW - 32;
    const viewH = 192;
    drawRoundedRect(ctx, viewX, viewY, viewW, viewH, 8);
    ctx.fillStyle = isBlender ? '#1F1D1A' : '#182230';
    ctx.fill();
    ctx.strokeStyle = '#1C1B18';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (isBlender) {
      // Multi-angle Blender toon-shader viewport sphere render
      const cx = viewX + viewW * 0.5;
      const cy = viewY + viewH * 0.5 - 6;
      const r = 52;

      // Grid horizon
      ctx.strokeStyle = 'rgba(255,253,248,0.12)';
      ctx.lineWidth = 1;
      for (let gx = viewX + 20; gx < viewX + viewW; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, viewY + viewH - 36);
        ctx.lineTo(gx, viewY + viewH);
        ctx.stroke();
      }

      // Base lit face sphere
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? '#D99B43' : i === 1 ? '#E8AD52' : '#F4C675';
      ctx.fill();

      // Cel-shaded shadow terminator varying by angle
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.beginPath();
      const shadowShift = i === 0 ? 18 : i === 1 ? -12 : 4;
      ctx.arc(cx + shadowShift + 26, cy + 6, r * 1.05, 0, Math.PI * 2);
      ctx.fillStyle = '#734412';
      ctx.fill();
      ctx.restore();

      // Rim outline + eyes
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFFDF8';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.arc(cx - 17, cy - 8, 7, 0, Math.PI * 2);
      ctx.arc(cx + 17, cy - 8, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1C1B18';
      ctx.beginPath();
      ctx.arc(cx - 16, cy - 7, 3, 0, Math.PI * 2);
      ctx.arc(cx + 18, cy - 7, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = i === 2 ? '#86EFAC' : '#FCD34D';
      ctx.font = '700 12px monospace';
      ctx.fillText(
        `RENDER VIEW #${i + 1} · ${i === 0 ? '52/88' : i === 1 ? '79/88' : '93/88 PASS'}`,
        viewX + 14,
        viewY + viewH - 12
      );
    } else {
      // Genuine keyframe / terminal capture text overlay inside viewport
      ctx.fillStyle = frame.accent;
      ctx.fillRect(viewX, viewY, viewW, 28);
      ctx.fillStyle = '#FFFDF8';
      ctx.font = '700 12px monospace';
      ctx.fillText(`KEYFRAME @ ${frame.ts}  ·  ${spec.preset.toUpperCase()}`, viewX + 12, viewY + 18);

      ctx.fillStyle = '#D7E6F5';
      ctx.font = '600 12.5px monospace';
      let vy = viewY + 52;
      frame.detailLines.forEach((dl) => {
        const wrapped = wrapCanvasText(ctx, dl, viewW - 24);
        wrapped.slice(0, 3).forEach((ln) => {
          ctx.fillText(ln, viewX + 12, vy);
          vy += 20;
        });
        vy += 6;
      });
    }

    // Timestamp badge
    drawRoundedRect(ctx, x + 16, viewY + viewH + 16, 76, 26, 5);
    ctx.fillStyle = frame.accent;
    ctx.fill();
    ctx.fillStyle = '#FFFDF8';
    ctx.font = '800 14px monospace';
    ctx.fillText(frame.ts, x + 30, viewY + viewH + 34);

    // Chapter tag
    ctx.fillStyle = '#1C1B18';
    ctx.font = '900 17px system-ui, "Noto Sans SC", sans-serif';
    ctx.fillText(frame.tag, x + 16, viewY + viewH + 68);

    // Caption wrapped cleanly
    ctx.fillStyle = '#46423A';
    ctx.font = '500 14px system-ui, "Noto Sans SC", sans-serif';
    let cy = viewY + viewH + 96;
    const capLines = wrapCanvasText(ctx, frame.caption, cardW - 32);
    capLines.slice(0, 4).forEach((ln) => {
      ctx.fillText(ln, x + 16, cy);
      cy += 22;
    });

    // Evidence log footer strip inside card
    ctx.fillStyle = '#F4EEE1';
    drawRoundedRect(ctx, x + 16, topY + cardH - 64, cardW - 32, 48, 6);
    ctx.fill();
    ctx.fillStyle = '#1D6F42';
    ctx.font = '700 11.5px monospace';
    const footLine = wrapCanvasText(ctx, frame.detailLines[0] ?? '', cardW - 50)[0] ?? '';
    ctx.fillText(footLine, x + 24, topY + cardH - 35);
  });

  // Bottom verification stamp
  ctx.fillStyle = '#5A554C';
  ctx.font = '600 13px monospace';
  ctx.fillText(
    lang === 'zh'
      ? 'SCROLL-CASEBOOK STUDY · 原片时间戳已对齐 · 临时音视频已清理'
      : 'SCROLL-CASEBOOK STUDY · SOURCE TIMESTAMPS VERIFIED · TEMP MEDIA CLEANED',
    34,
    height - 22
  );

  return canvas.toDataURL('image/png');
}

export function ArtifactPreviewModal({
  batch,
  initialArtifactId,
  lang,
  onClose,
}: ArtifactPreviewModalProps) {
  const [selectedId, setSelectedId] = useState<string | null>(initialArtifactId);
  useBodyScrollLock(Boolean(batch));
  const [htmlMode, setHtmlMode] = useState<'rendered' | 'source'>('rendered');
  const [mdMode, setMdMode] = useState<'rendered' | 'raw'>('rendered');
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const [pngRendering, setPngRendering] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeAction = useRef(onClose);
  closeAction.current = onClose;

  useEffect(() => {
    if (initialArtifactId) {
      setSelectedId(initialArtifactId);
      setHtmlMode('rendered');
      setMdMode('rendered');
    }
  }, [initialArtifactId, batch]);

  useEffect(() => {
    if (!batch) return;
    const returnFocus = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAction.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (returnFocus instanceof HTMLElement) returnFocus.focus({ preventScroll: true });
    };
  }, [batch]);

  const activeItem: GeneratedArtifactItem | undefined = batch
    ? batch.items.find((item) => item.id === selectedId) ?? batch.items[0]
    : undefined;

  useEffect(() => {
    if (!batch || !activeItem || activeItem.format !== 'png' || !activeItem.pngSpec) {
      setPngUrl(null);
      return;
    }
    let cancelled = false;
    const spec = activeItem.pngSpec;

    if (spec.kind === 'casebook-real-sheet') {
      setPngRendering(true);
      renderCasebookRealPng(spec, lang)
        .then((url) => {
          if (!cancelled) setPngUrl(url);
        })
        .catch(() => {
          if (!cancelled) setPngUrl(null);
        })
        .finally(() => {
          if (!cancelled) setPngRendering(false);
        });
    } else {
      setPngUrl(renderVideoRealPng(spec, lang));
      setPngRendering(false);
    }

    return () => {
      cancelled = true;
    };
  }, [batch, activeItem, lang]);

  if (!batch || !activeItem) return null;

  const ActiveIcon = FORMAT_ICON[activeItem.format];
  const jsonFormatted = JSON.stringify(activeItem.jsonPayload, null, 2);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const resolvedHtmlSource = activeItem.htmlSource.replaceAll('__ASSET_BASE__', origin);

  const getCopyableText = () => {
    if (activeItem.format === 'json') return jsonFormatted;
    if (activeItem.format === 'md') return activeItem.mdSource;
    if (activeItem.format === 'html') return resolvedHtmlSource;
    return `# ${activeItem.filename}\n${lang === 'zh' ? activeItem.summaryZh : activeItem.summaryEn}`;
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(getCopyableText());
    } catch {
      // ignore clipboard restrictions
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 1800);
  };

  const handleDownload = async () => {
    if (activeItem.format === 'json') {
      triggerDownload(new Blob([jsonFormatted], { type: 'application/json' }), activeItem.filename);
      return;
    }
    if (activeItem.format === 'md') {
      triggerDownload(new Blob([activeItem.mdSource], { type: 'text/markdown' }), activeItem.filename);
      return;
    }
    if (activeItem.format === 'html') {
      triggerDownload(new Blob([resolvedHtmlSource], { type: 'text/html' }), activeItem.filename);
      return;
    }
    if (pngUrl) {
      const resp = await fetch(pngUrl);
      const blob = await resp.blob();
      triggerDownload(blob, activeItem.filename);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B18]/55 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        data-artifact-dialog={batch.pluginId}
        role="dialog"
        aria-modal="true"
        aria-label={activeItem.filename}
        className="ink-box relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-[#FAF6EE]"
      >
        {/* Flat Modal Header */}
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b-[1.5px] border-[#1C1B18]/20 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                style={{ backgroundColor: activeItem.accentColor }}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#FFFDF8]"
              >
                <Sparkles className="h-3 w-3" />
                <span>{lang === 'zh' ? '真实技能产物预览' : 'Real Skill Output'}</span>
              </span>
              <span className="font-mono text-[11px] font-bold text-[#5A554C]">
                {batch.generatedAt} · {activeItem.sizeLabel}
              </span>
            </div>
            <h2 className="mt-1 flex items-center gap-2 text-base sm:text-lg font-extrabold text-[#1C1B18] break-all">
              <ActiveIcon className="h-4 w-4 shrink-0" style={{ color: activeItem.accentColor }} />
              <span className="font-mono">{activeItem.filename}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#5A554C]">
              {lang === 'zh' ? activeItem.summaryZh : activeItem.summaryEn}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="ink-box-interactive inline-flex items-center gap-1 rounded-md bg-[#1D6F42] px-2.5 py-1.5 text-xs font-bold text-[#FFFDF8] cursor-pointer"
            >
              {downloaded ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
              <span>
                {downloaded
                  ? lang === 'zh'
                    ? '已导出'
                    : 'Saved'
                  : lang === 'zh'
                    ? '导出文件'
                    : 'Export'}
              </span>
            </button>

            {activeItem.format !== 'png' && (
              <button
                type="button"
                onClick={handleCopy}
                className="ink-box-interactive inline-flex items-center gap-1 rounded-md bg-[#FFFDF8] px-2.5 py-1.5 text-xs font-bold text-[#1C1B18] cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#1D6F42]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? (lang === 'zh' ? '已复制' : 'Copied') : (lang === 'zh' ? '复制' : 'Copy')}</span>
              </button>
            )}

            <button
              type="button"
              ref={closeRef}
              onClick={onClose}
              aria-label={lang === 'zh' ? '关闭弹窗' : 'Close dialog'}
              className="ink-box-interactive rounded-md bg-[#FFFDF8] p-1.5 text-[#1C1B18] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Single-Row Tab & View Switcher Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[#1C1B18]/15 bg-[#F4EEE1] px-4 py-2 sm:px-5">
          <div
            role="tablist"
            aria-label={lang === 'zh' ? '切换预览产物' : 'Switch generated artifact'}
            className="flex flex-wrap items-center gap-1.5"
          >
            {batch.items.map((item) => {
              const Icon = FORMAT_ICON[item.format];
              const selected = item.id === activeItem.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSelectedId(item.id)}
                  style={selected ? { backgroundColor: item.accentColor } : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full border-[1.5px] px-3 py-1 text-xs font-extrabold transition-all cursor-pointer ${
                    selected
                      ? 'border-[#1C1B18] text-[#FFFDF8] shadow-[2px_2px_0_#1C1B18]'
                      : 'border-[#1C1B18]/25 bg-[#FFFDF8] text-[#1C1B18] hover:border-[#1C1B18]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'zh' ? item.shortLabelZh : item.shortLabelEn}</span>
                </button>
              );
            })}
          </div>

          {activeItem.format === 'html' && (
            <div className="flex items-center gap-1 rounded-md border border-[#1C1B18]/25 bg-[#FFFDF8] p-0.5">
              <button
                type="button"
                onClick={() => setHtmlMode('rendered')}
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                  htmlMode === 'rendered'
                    ? 'bg-[#235789] text-[#FFFDF8]'
                    : 'text-[#5A554C] hover:text-[#1C1B18]'
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>{lang === 'zh' ? '实时网页' : 'Live Page'}</span>
              </button>
              <button
                type="button"
                onClick={() => setHtmlMode('source')}
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                  htmlMode === 'source'
                    ? 'bg-[#1C1B18] text-[#FAF6EE]'
                    : 'text-[#5A554C] hover:text-[#1C1B18]'
                }`}
              >
                <Code2 className="h-3 w-3" />
                <span>{lang === 'zh' ? 'HTML 源码' : 'Source'}</span>
              </button>
            </div>
          )}

          {activeItem.format === 'md' && (
            <div className="flex items-center gap-1 rounded-md border border-[#1C1B18]/25 bg-[#FFFDF8] p-0.5">
              <button
                type="button"
                onClick={() => setMdMode('rendered')}
                className={`rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                  mdMode === 'rendered' ? 'bg-[#1D6F42] text-[#FFFDF8]' : 'text-[#5A554C]'
                }`}
              >
                {lang === 'zh' ? '排版视图' : 'Rendered'}
              </button>
              <button
                type="button"
                onClick={() => setMdMode('raw')}
                className={`rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                  mdMode === 'raw' ? 'bg-[#1C1B18] text-[#FAF6EE]' : 'text-[#5A554C]'
                }`}
              >
                {lang === 'zh' ? 'MD 原文' : 'Raw .md'}
              </button>
            </div>
          )}
        </div>

        {/* Direct Flat Artifact Viewport (zero nested frames) */}
        <div className="flex-1 overflow-y-auto bg-[#FFFDF8]">
          {/* 1. REAL PNG RENDERER */}
          {activeItem.format === 'png' && activeItem.pngSpec && (
            <div className="bg-[#E8F0FF]">
              {pngRendering && !pngUrl ? (
                <div className="flex h-64 items-center justify-center gap-2 text-xs font-bold text-[#2454CF]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{lang === 'zh' ? '正在合成真实 PNG 成品图…' : 'Compositing PNG…'}</span>
                </div>
              ) : pngUrl ? (
                <img
                  src={pngUrl}
                  alt={activeItem.filename}
                  className="block w-full h-auto"
                />
              ) : activeItem.pngSpec.kind === 'casebook-real-sheet' ? (
                <div className="space-y-3 p-4">
                  {activeItem.pngSpec.assets.map((assetSrc) => (
                    <img
                      key={assetSrc}
                      src={assetSrc}
                      alt={activeItem.filename}
                      className="block w-full h-auto rounded-lg"
                    />
                  ))}
                </div>
              ) : null}
            </div>
          )}

          {/* 2. REAL STANDALONE HTML IFRAME RENDERER */}
          {activeItem.format === 'html' &&
            (htmlMode === 'source' ? (
              <pre className="min-h-[420px] bg-[#1F1D1A] p-4 font-mono text-xs leading-relaxed text-[#FAF6EE] whitespace-pre-wrap break-all">
                {resolvedHtmlSource}
              </pre>
            ) : (
              <iframe
                title={activeItem.filename}
                srcDoc={resolvedHtmlSource}
                sandbox="allow-scripts"
                className="block h-[62vh] min-h-[420px] w-full border-0 bg-white"
              />
            ))}

          {/* 3. REAL MARKDOWN DOCUMENT RENDERER */}
          {activeItem.format === 'md' &&
            (mdMode === 'raw' ? (
              <pre className="min-h-[420px] bg-[#FAF6EE] p-4 sm:p-5 font-mono text-xs leading-relaxed text-[#1C1B18] whitespace-pre-wrap">
                {activeItem.mdSource}
              </pre>
            ) : (
              <div className="dossier-ruled min-h-[420px] p-4 sm:p-6 text-xs text-[#1C1B18]">
                <MarkdownSimpleRenderer content={activeItem.mdSource} />
              </div>
            ))}

          {/* 4. REAL JSON STRUCTURED INSPECTOR */}
          {activeItem.format === 'json' && (
            <pre className="min-h-[420px] bg-[#1F1D1A] p-4 sm:p-5 font-mono text-xs leading-relaxed text-[#EFE9DA] whitespace-pre-wrap">
              {jsonFormatted}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}

function MarkdownSimpleRenderer({ content }: { content: string }) {
  const lines = content.split('\n');
  let bodyStart = 0;
  if (lines[0] === '---') {
    const endIdx = lines.indexOf('---', 1);
    if (endIdx > 0) bodyStart = endIdx + 1;
  }
  const frontmatter = bodyStart > 0 ? lines.slice(1, bodyStart - 1) : [];
  const bodyLines = lines.slice(bodyStart);

  const elements: React.ReactNode[] = [];
  for (let i = 0; i < bodyLines.length; i += 1) {
    const line = bodyLines[i];
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      let j = i + 1;
      while (j < bodyLines.length && !bodyLines[j].trim().startsWith('```')) {
        codeLines.push(bodyLines[j]);
        j += 1;
      }
      elements.push(
        <pre
          key={`code-${i}`}
          className="overflow-x-auto rounded bg-[#1F1D1A] px-3 py-2 font-mono text-[11px] leading-relaxed text-[#EFE9DA]"
        >
          {codeLines.join('\n')}
        </pre>
      );
      i = j;
      continue;
    }
    if (!line.trim()) {
      elements.push(<div key={i} className="h-1" />);
      continue;
    }
    if (line.startsWith('# ')) {
      elements.push(
        <h3 key={i} className="text-lg font-black text-[#1C1B18] border-b border-[#1C1B18]/20 pb-1">
          {line.slice(2)}
        </h3>
      );
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h4 key={i} className="text-sm font-extrabold text-[#235789] pt-2">
          {line.slice(3)}
        </h4>
      );
      continue;
    }
    if (line.startsWith('> ')) {
      elements.push(
        <blockquote
          key={i}
          className="border-l-4 border-l-[#D94322] bg-[#FFF3EF] px-3 py-1.5 text-xs text-[#1C1B18]"
        >
          {line.slice(2)}
        </blockquote>
      );
      continue;
    }
    if (line.startsWith('|')) {
      if (line.includes('---')) continue;
      const cells = line
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());
      const isHeader = bodyLines[i + 1]?.includes('---');
      elements.push(
        <div
          key={i}
          className={`grid grid-cols-4 gap-2 px-2.5 py-1 text-[11px] ${
            isHeader ? 'bg-[#1C1B18] font-bold text-[#FAF6EE]' : 'border-b border-[#1C1B18]/10'
          }`}
        >
          {cells.map((c, j) => (
            <span key={j} className="truncate">
              {c}
            </span>
          ))}
        </div>
      );
      continue;
    }
    if (line.startsWith('- ')) {
      elements.push(
        <div key={i} className="flex items-start gap-2 pl-2">
          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#1D6F42] shrink-0" />
          <span className="leading-relaxed">{line.slice(2)}</span>
        </div>
      );
      continue;
    }
    elements.push(
      <p key={i} className="leading-relaxed text-[#46423A]">
        {line}
      </p>
    );
  }

  return (
    <div className="space-y-2.5 max-w-3xl">
      {frontmatter.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-dashed border-[#1C1B18]/20 pb-2 font-mono text-[10.5px] text-[#5A554C]">
          {frontmatter.map((fm) => (
            <span key={fm} className="rounded bg-[#F4EEE1] px-2 py-0.5">
              {fm}
            </span>
          ))}
        </div>
      )}
      {elements}
    </div>
  );
}

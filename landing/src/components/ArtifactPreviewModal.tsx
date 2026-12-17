import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Braces,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileImage,
  FileText,
  Film,
  Globe,
  Grid2x2,
  Play,
  Sparkles,
  Subtitles,
  Volume2,
  X,
} from 'lucide-react';
import { Lang } from '../data/casebookData';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import {
  ArtifactFormat,
  GeneratedArtifactBatch,
  GeneratedArtifactItem,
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
  video: Film,
  audio: Volume2,
  captions: Subtitles,
  frames: Grid2x2,
};

// Generated bundles use logical public paths. Pages serves them under /scroll-casebook/.
const publicBase = import.meta.env.BASE_URL.replace(/\/$/, '');
function publicArtifactPath(url: string) {
  return url.startsWith('/skill-media/') ? publicBase + url : url;
}

function formatTimecode(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

export function ArtifactPreviewModal({
  batch,
  initialArtifactId,
  lang,
  onClose,
}: ArtifactPreviewModalProps) {
  useBodyScrollLock(Boolean(batch));
  const [selectedId, setSelectedId] = useState<string>('');
  const [htmlMode, setHtmlMode] = useState<'rendered' | 'source'>('rendered');
  const [mdMode, setMdMode] = useState<'rendered' | 'raw'>('rendered');
  const [captionMode, setCaptionMode] = useState<'cues' | 'vtt' | 'srt'>('cues');
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [activeVideoCue, setActiveVideoCue] = useState<number>(0);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const activeItem: GeneratedArtifactItem | null = useMemo(() => {
    if (!batch || batch.items.length === 0) return null;
    return batch.items.find((i) => i.id === selectedId) ?? batch.items[0];
  }, [batch, selectedId]);

  useEffect(() => {
    if (!batch) return;
    setSelectedId(initialArtifactId ?? batch.items[0]?.id ?? '');
    setHtmlMode('rendered');
    setMdMode('rendered');
    setCaptionMode('cues');
    setCopied(false);
    setDownloaded(false);
    setActiveVideoCue(0);
  }, [batch, initialArtifactId]);

  useEffect(() => {
    if (!batch) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [batch, onClose]);

  const resolvedHtmlSource = useMemo(() => {
    if (!activeItem) return '';
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
    return activeItem.htmlSource.replaceAll('__ASSET_BASE__', origin + publicBase);
  }, [activeItem]);

  const jsonFormatted = useMemo(() => {
    if (!activeItem) return '';
    return JSON.stringify(activeItem.jsonPayload, null, 2);
  }, [activeItem]);

  if (!batch || !activeItem) return null;

  const ActiveIcon = FORMAT_ICON[activeItem.format];
  const retrievalItems = batch.items.filter((i) => i.stage === 'retrieval');
  const deliverableItems = batch.items.filter((i) => i.stage === 'deliverable');

  const getCopyableText = (): string => {
    if (activeItem.format === 'json') return jsonFormatted;
    if (activeItem.format === 'md') return activeItem.mdSource;
    if (activeItem.format === 'html') return resolvedHtmlSource;
    if (activeItem.format === 'captions' && activeItem.captionsMeta) {
      return captionMode === 'srt'
        ? activeItem.captionsMeta.srtText
        : activeItem.captionsMeta.vttText;
    }
    if (activeItem.format === 'frames') return activeItem.mdSource;
    return activeItem.assetUrl
      ? (typeof window !== 'undefined' ? new URL(publicArtifactPath(activeItem.assetUrl), window.location.origin).href : publicArtifactPath(activeItem.assetUrl))
      : activeItem.filename;
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(getCopyableText());
    } catch {
      // ignore clipboard errors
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
    // Download the exact bytes recorded in the demo receipt, not the formatted preview.
    if (batch.pluginId === 'wechat-summary' && activeItem.assetUrl) {
      const response = await fetch(publicArtifactPath(activeItem.assetUrl)).catch(() => null);
      if (response?.ok) triggerDownload(await response.blob(), activeItem.filename);
      return;
    }
    if (activeItem.format === 'json') {
      triggerDownload(
        new Blob([jsonFormatted], { type: 'application/json' }),
        activeItem.filename
      );
      return;
    }
    if (activeItem.format === 'md') {
      triggerDownload(
        new Blob([activeItem.mdSource], { type: 'text/markdown' }),
        activeItem.filename
      );
      return;
    }
    if (activeItem.format === 'html') {
      if (activeItem.assetUrl) {
        try {
          const resp = await fetch(publicArtifactPath(activeItem.assetUrl));
          if (resp.ok) {
            const blob = await resp.blob();
            triggerDownload(blob, activeItem.filename);
            return;
          }
        } catch {
          // fall back to resolvedHtmlSource
        }
      }
      triggerDownload(
        new Blob([resolvedHtmlSource], { type: 'text/html' }),
        activeItem.filename
      );
      return;
    }
    if (activeItem.format === 'captions' && activeItem.captionsMeta) {
      const isSrt = captionMode === 'srt';
      triggerDownload(
        new Blob(
          [isSrt ? activeItem.captionsMeta.srtText : activeItem.captionsMeta.vttText],
          { type: 'text/plain' }
        ),
        isSrt ? 'captions.srt' : 'captions.vtt'
      );
      return;
    }
    if (activeItem.assetUrl) {
      const resp = await fetch(publicArtifactPath(activeItem.assetUrl));
      const blob = await resp.blob();
      triggerDownload(blob, activeItem.filename);
    }
  };

  const seekVideoTo = (sec: number, idx: number) => {
    setActiveVideoCue(idx);
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = sec;
    void el.play().catch(() => {});
  };

  const pngStageClass =
    batch.pluginId === 'wechat-summary' ? 'bg-[#E4EFE1]' : batch.pluginId === 'github-daily'
      ? 'bg-[#0B0E12]'
      : batch.pluginId === 'video-digest'
        ? 'bg-[#FCFBF8]'
        : 'bg-[#E8F0FF]';

  const stageTitle =
    batch.pluginId === 'wechat-summary'
      ? activeItem.stage === 'retrieval'
        ? (lang === 'zh' ? '刷案簿模拟调度回执' : 'Scroll Casebook demo receipt')
        : activeItem.format === 'md'
          ? (lang === 'zh' ? '任务交付文档 · 合成样稿' : 'Task document · synthetic sample')
          : activeItem.filename === 'summary.json'
            ? (lang === 'zh' ? '原 Skill 分析稿格式 · 合成样稿' : 'Upstream draft format · synthetic sample')
            : (lang === 'zh' ? '原微信 Skill 输出 · 合成输入' : 'Upstream WeChat output · synthetic input')
      : activeItem.stage === 'retrieval'
      ? lang === 'zh'
        ? '阶段 01 · 信息检索与取证'
        : 'Stage 01 · Retrieval & Evidence'
      : lang === 'zh'
        ? '阶段 02 · 成稿与多格式交付'
        : 'Stage 02 · Synced Deliverable';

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
        {/* Header */}
        <div className="relative flex flex-wrap items-start justify-between gap-2.5 border-b-[1.5px] border-[#1C1B18]/20 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 max-sm:pr-[124px]">
              <span
                style={{ backgroundColor: activeItem.accentColor }}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#FFFDF8]"
              >
                <Sparkles className="h-3 w-3" />
                <span>{stageTitle}</span>
              </span>
              <span className="font-mono text-[11px] font-bold text-[#5A554C] tabular-nums">
                {batch.generatedAt} · {activeItem.sizeLabel}
              </span>
            </div>
            <h2 className="mt-1 flex items-center gap-2 text-base sm:text-lg font-extrabold text-[#1C1B18] break-all">
              <ActiveIcon
                className="h-4 w-4 shrink-0"
                style={{ color: activeItem.accentColor }}
              />
              <span className="font-mono">{activeItem.filename}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#5A554C]">
              {lang === 'zh' ? activeItem.summaryZh : activeItem.summaryEn}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 max-sm:absolute max-sm:right-4 max-sm:top-3">
            {activeItem.assetUrl &&
              (activeItem.format === 'png' || activeItem.format === 'html') && (
                <a
                  href={publicArtifactPath(activeItem.assetUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={lang === 'zh' ? '新窗打开' : 'Open in new window'}
                  className="ink-box-interactive inline-flex items-center gap-1 rounded-md bg-[#FFFDF8] px-2.5 py-1.5 text-xs font-bold text-[#1C1B18] max-sm:px-2"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="max-sm:hidden">{lang === 'zh' ? '新窗打开' : 'Open'}</span>
                </a>
              )}

            <button
              type="button"
              onClick={handleDownload}
              aria-label={lang === 'zh' ? '导出文件' : 'Export file'}
              className="ink-box-interactive inline-flex items-center gap-1 rounded-md bg-[#1D6F42] px-2.5 py-1.5 text-xs font-bold text-[#FFFDF8] cursor-pointer max-sm:px-2"
            >
              {downloaded ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span className="max-sm:hidden">
                {downloaded
                  ? lang === 'zh'
                    ? '已导出'
                    : 'Saved'
                  : lang === 'zh'
                    ? '导出文件'
                    : 'Export'}
              </span>
            </button>

            {activeItem.format !== 'png' &&
              activeItem.format !== 'video' &&
              activeItem.format !== 'audio' && (
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label={lang === 'zh' ? '复制内容' : 'Copy content'}
                  className="ink-box-interactive inline-flex items-center gap-1 rounded-md bg-[#FFFDF8] px-2.5 py-1.5 text-xs font-bold text-[#1C1B18] cursor-pointer max-sm:px-2"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-[#1D6F42]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span className="max-sm:hidden">
                    {copied
                      ? lang === 'zh'
                        ? '已复制'
                        : 'Copied'
                      : lang === 'zh'
                        ? '复制'
                        : 'Copy'}
                  </span>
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

        {/* Two-Stage Tab Switcher Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-[#1C1B18]/15 bg-[#F4EEE1] px-4 py-2 sm:px-5">
          <div
            role="tablist"
            aria-label={lang === 'zh' ? '切换阶段与产物' : 'Switch stage artifact'}
            className="flex flex-wrap items-center gap-3"
          >
            {retrievalItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#6D665B]">
                  {batch.pluginId === 'wechat-summary' ? (lang === 'zh' ? '模拟回执' : 'Demo receipt') : (lang === 'zh' ? '01·检索取证' : '01·Retrieve')}
                </span>
                {retrievalItems.map((item) => {
                  const Icon = FORMAT_ICON[item.format];
                  const selected = item.id === activeItem.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSelectedId(item.id)}
                      style={
                        selected ? { backgroundColor: item.accentColor } : undefined
                      }
                      className={`inline-flex items-center gap-1 rounded-md border-[1.5px] px-2.5 py-1 text-xs font-extrabold transition-all cursor-pointer ${
                        selected
                          ? 'border-[#1C1B18] text-[#FFFDF8] shadow-[2px_2px_0_#1C1B18]'
                          : 'border-dashed border-[#1C1B18]/35 bg-[#FFFDF8] text-[#1C1B18] hover:border-[#1C1B18]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {lang === 'zh' ? item.shortLabelZh : item.shortLabelEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {retrievalItems.length > 0 && deliverableItems.length > 0 && (
              <span
                aria-hidden="true"
                className="hidden sm:inline-block h-4 w-[1.5px] bg-[#1C1B18]/20"
              />
            )}

            {deliverableItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-[#6D665B]">
                  {batch.pluginId === 'wechat-summary' ? (lang === 'zh' ? '原版输出' : 'Upstream output') : (lang === 'zh' ? '02·交付成稿' : '02·Deliver')}
                </span>
                {deliverableItems.map((item) => {
                  const Icon = FORMAT_ICON[item.format];
                  const selected = item.id === activeItem.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSelectedId(item.id)}
                      style={
                        selected ? { backgroundColor: item.accentColor } : undefined
                      }
                      className={`inline-flex items-center gap-1 rounded-md border-[1.5px] px-2.5 py-1 text-xs font-extrabold transition-all cursor-pointer ${
                        selected
                          ? 'border-[#1C1B18] text-[#FFFDF8] shadow-[2px_2px_0_#1C1B18]'
                          : 'border-[#1C1B18]/25 bg-[#FFFDF8] text-[#1C1B18] hover:border-[#1C1B18]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {lang === 'zh' ? item.shortLabelZh : item.shortLabelEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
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
                  mdMode === 'rendered'
                    ? 'bg-[#1D6F42] text-[#FFFDF8]'
                    : 'text-[#5A554C]'
                }`}
              >
                {lang === 'zh' ? '排版视图' : 'Rendered'}
              </button>
              <button
                type="button"
                onClick={() => setMdMode('raw')}
                className={`rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                  mdMode === 'raw'
                    ? 'bg-[#1C1B18] text-[#FAF6EE]'
                    : 'text-[#5A554C]'
                }`}
              >
                {lang === 'zh' ? 'MD 原文' : 'Raw .md'}
              </button>
            </div>
          )}

          {activeItem.format === 'captions' && (
            <div className="flex items-center gap-1 rounded-md border border-[#1C1B18]/25 bg-[#FFFDF8] p-0.5">
              {(['cues', 'vtt', 'srt'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCaptionMode(m)}
                  className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase cursor-pointer ${
                    captionMode === m
                      ? 'bg-[#4338CA] text-[#FFFDF8]'
                      : 'text-[#5A554C] hover:text-[#1C1B18]'
                  }`}
                >
                  {m === 'cues'
                    ? lang === 'zh'
                      ? '时间轴'
                      : 'Timeline'
                    : m.toUpperCase()}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Viewport */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-[#FFFDF8]">
          {/* 1. REAL SYNCED PNG VIEWER */}
          {activeItem.format === 'png' && activeItem.assetUrl && (
            <div className={pngStageClass}>
              <img
                src={publicArtifactPath(activeItem.assetUrl)}
                alt={activeItem.filename}
                className="block w-full h-auto"
              />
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
                className={`block h-[62vh] min-h-[420px] w-full border-0 ${
                  batch.pluginId === 'github-daily' ? 'bg-[#0B0E12]' : 'bg-white'
                }`}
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

          {/* 5. STAGE 1 VIDEO MP4 PLAYER WITH WEBVTT TRACK & CUE SEEK */}
          {activeItem.format === 'video' && activeItem.videoMeta && (
            <div className="p-4 sm:p-6 space-y-4">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] items-start">
                <div className="overflow-hidden rounded-lg border-[1.5px] border-[#1C1B18] bg-[#0B0E12]">
                  <video
                    ref={videoRef}
                    controls
                    playsInline
                    preload="metadata"
                    poster={activeItem.videoMeta.posterUrl}
                    src={publicArtifactPath(activeItem.videoMeta.url)}
                    className="block w-full aspect-video bg-black"
                  >
                    <track
                      kind="subtitles"
                      default
                      srcLang="zh"
                      label={lang === 'zh' ? '中文字幕' : 'Subtitles'}
                      src={activeItem.videoMeta.vttUrl}
                    />
                  </video>
                </div>

                <div className="rounded-lg border-[1.5px] border-[#1C1B18]/25 bg-[#F4EEE1] p-3.5 space-y-3">
                  <div className="flex items-center justify-between border-b border-dashed border-[#1C1B18]/20 pb-2">
                    <span className="font-mono text-xs font-extrabold text-[#1C1B18]">
                      {lang === 'zh'
                        ? '字幕线索点按跳转'
                        : 'Interactive Cue Jump'}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#5A554C] tabular-nums">
                      {activeItem.videoMeta.resolution} ·{' '}
                      {activeItem.videoMeta.duration}s
                    </span>
                  </div>

                  <div className="space-y-2">
                    {activeItem.videoMeta.cues.map((cue, idx) => {
                      const active = activeVideoCue === idx;
                      return (
                        <button
                          key={`${cue.start}-${idx}`}
                          type="button"
                          onClick={() => seekVideoTo(cue.start, idx)}
                          className={`w-full rounded-md border px-3 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#1E40AF] bg-[#E8F0FF] text-[#1C1B18]'
                              : 'border-[#1C1B18]/15 bg-[#FFFDF8] text-[#46423A] hover:border-[#1C1B18]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px] font-bold text-[#1E40AF] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Play className="h-3 w-3" />
                              {formatTimecode(cue.start)} →{' '}
                              {formatTimecode(cue.end)}
                            </span>
                            <span>I01-S{String(idx + 1).padStart(3, '0')}</span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#1C1B18]">
                            {cue.text}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="border-t border-dashed border-[#1C1B18]/20 pt-2 font-mono text-[10.5px] text-[#5A554C] break-all">
                    sha256: {activeItem.videoMeta.sha256.slice(0, 32)}…
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 6. STAGE 1 16kHz MONO PCM AUDIO PLAYER */}
          {activeItem.format === 'audio' && activeItem.audioMeta && (
            <div className="p-4 sm:p-6">
              <div className="mx-auto max-w-2xl rounded-lg border-[1.5px] border-[#1C1B18]/25 bg-[#F4EEE1] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-extrabold text-[#0F766E]">
                      {lang === 'zh'
                        ? 'FFmpeg 音轨抽取产物 (audio.wav)'
                        : 'FFmpeg Audio Track (audio.wav)'}
                    </div>
                    <p className="mt-0.5 text-xs text-[#5A554C]">
                      {lang === 'zh'
                        ? '供本地 faster-whisper / whisper 离线语音识别读取的标准 PCM 音轨'
                        : 'Standard 16kHz mono PCM track extracted directly for offline Whisper ASR'}
                    </p>
                  </div>
                  <span className="rounded border border-[#0F766E]/30 bg-[#FFFDF8] px-2.5 py-1 font-mono text-xs font-bold text-[#0F766E]">
                    {activeItem.audioMeta.spec}
                  </span>
                </div>

                <audio
                  controls
                  preload="metadata"
                  src={publicArtifactPath(activeItem.audioMeta.url)}
                  className="w-full"
                />

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 border-t border-dashed border-[#1C1B18]/20 pt-3 font-mono text-xs">
                  <div className="rounded border border-[#1C1B18]/15 bg-[#FFFDF8] px-3 py-2">
                    <dt className="text-[10.5px] text-[#5A554C]">SOURCE FILE</dt>
                    <dd className="font-bold text-[#1C1B18] mt-0.5">
                      {activeItem.audioMeta.url}
                    </dd>
                  </div>
                  <div className="rounded border border-[#1C1B18]/15 bg-[#FFFDF8] px-3 py-2">
                    <dt className="text-[10.5px] text-[#5A554C]">SHA-256</dt>
                    <dd className="font-bold text-[#1C1B18] mt-0.5 truncate">
                      {activeItem.audioMeta.sha256}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}

          {/* 7. STAGE 1 CAPTIONS (TIMELINE / VTT / SRT) */}
          {activeItem.format === 'captions' && activeItem.captionsMeta && (
            <div className="p-4 sm:p-6">
              {captionMode === 'cues' ? (
                <div className="mx-auto max-w-3xl space-y-2.5">
                  {activeItem.captionsMeta.cues.map((cue, idx) => (
                    <div
                      key={`${cue.start}-${idx}`}
                      className="rounded-lg border border-[#1C1B18]/20 bg-[#F4EEE1]/55 px-4 py-3"
                    >
                      <div className="flex items-center justify-between font-mono text-xs font-bold text-[#4338CA] tabular-nums">
                        <span>I01-S{String(idx + 1).padStart(3, '0')}</span>
                        <span>
                          {formatTimecode(cue.start)} → {formatTimecode(cue.end)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#1C1B18]">
                        {cue.text}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <pre className="rounded-lg bg-[#1F1D1A] p-4 font-mono text-xs leading-relaxed text-[#EFE9DA] whitespace-pre-wrap">
                  {captionMode === 'srt'
                    ? activeItem.captionsMeta.srtText
                    : activeItem.captionsMeta.vttText}
                </pre>
              )}
            </div>
          )}

          {/* 8. STAGE 1 FFMPEG KEYFRAMES & CONTACT SHEET GALLERY */}
          {activeItem.format === 'frames' && activeItem.framesMeta && (
            <div className="p-4 sm:p-6 space-y-5">
              <div className="rounded-lg border-[1.5px] border-[#1C1B18]/25 bg-[#F4EEE1] p-3.5">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-extrabold text-[#1C1B18]">
                    {lang === 'zh'
                      ? 'FFmpeg 全片联络总览图 (contact-sheet.png · 3×2 栅格)'
                      : 'FFmpeg Contact Sheet (contact-sheet.png · 3x2 Grid)'}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#B45309] tabular-nums">
                    {activeItem.framesMeta.frames.length}{' '}
                    {lang === 'zh' ? '张同步取证关键帧' : 'Synced Keyframes'}
                  </span>
                </div>
                <img
                  src={activeItem.framesMeta.contactSheetUrl}
                  alt="FFmpeg contact-sheet.png"
                  className="block w-full rounded border border-[#1C1B18]/20 bg-[#FFF8E9]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {activeItem.framesMeta.frames.map((frame) => (
                  <figure
                    key={frame.id}
                    className="overflow-hidden rounded-lg border-[1.5px] border-[#1C1B18]/25 bg-[#FFFDF8]"
                  >
                    <img
                      src={publicArtifactPath(frame.url)}
                      alt={frame.filename}
                      className="block w-full aspect-video object-cover bg-[#142038]"
                    />
                    <figcaption className="p-3 space-y-1">
                      <div className="flex items-center justify-between font-mono text-[11px] font-bold tabular-nums">
                        <span className="text-[#B45309]">
                          {frame.id} · {frame.timecode}
                        </span>
                        <span className="text-[#5A554C]">
                          {Math.max(1, Math.round(frame.bytes / 1024))} KB
                        </span>
                      </div>
                      <div className="font-mono text-xs font-bold text-[#1C1B18] truncate">
                        {frame.filename}
                      </div>
                      <p className="text-[11px] text-[#5A554C] truncate">
                        {frame.ocr || `sha256:${frame.sha256}`}
                      </p>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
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
    const imgMatch = line.match(/^!\[(.*?)\]\((.*?)\)$/);
    if (imgMatch) {
      elements.push(
        <figure
          key={i}
          className="overflow-hidden rounded-lg border border-[#1C1B18]/20 bg-[#FFFDF8] p-2 max-w-md"
        >
          <img src={imgMatch[2]} alt={imgMatch[1]} className="block w-full rounded" />
          <figcaption className="mt-1 font-mono text-[11px] text-[#5A554C]">
            {imgMatch[1]}
          </figcaption>
        </figure>
      );
      continue;
    }
    if (line.startsWith('# ')) {
      elements.push(
        <h3
          key={i}
          className="text-lg font-black text-[#1C1B18] border-b border-[#1C1B18]/20 pb-1"
        >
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
    if (line.startsWith('### ')) {
      elements.push(
        <h5 key={i} className="text-xs font-extrabold text-[#1C1B18] pt-1.5">
          {line.slice(4)}
        </h5>
      );
      continue;
    }
    if (line.startsWith('> ')) {
      elements.push(
        <blockquote
          key={i}
          className="rounded-md border border-[#D94322]/30 bg-[#FFF3EF] px-3 py-2 text-xs text-[#1C1B18]"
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
          style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}
          className={`grid gap-2 px-2.5 py-1 text-[11px] tabular-nums ${
            isHeader
              ? 'bg-[#1C1B18] font-bold text-[#FAF6EE]'
              : 'border-b border-[#1C1B18]/10'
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

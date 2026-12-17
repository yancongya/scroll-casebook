import { useId } from 'react';
import { Loader2, Play, Radio, WifiOff } from 'lucide-react';
import type { Lang } from '../data/casebookData';
import { WECHAT_DEMOS } from '../data/generatedWechatDemo';
import type { DragToken } from '../utils/dragDropHelpers';
import type { WechatOptions } from '../data/wechatUi';
import './wechat-dongle.css';

type Controls = { lang: Lang; running: boolean; onRun: () => void };

// One drawing for the pocket and desktop sizes. The dispatch line leads to a
// paper receipt, not a stream of private chat messages leaving the laptop.
function LocalReporter({ mini, hourly }: { mini: boolean; hourly?: readonly (readonly number[])[] }) {
  const leaf = useId();
  const hours = hourly?.[0]?.map((_, h) => hourly.reduce((n, day) => n + day[h], 0)) ?? [];
  const peak = Math.max(1, ...hours);
  return (
    <svg aria-hidden="true" className="plugin-art-svg" viewBox={mini ? '28 0 118 80' : '0 0 240 80'}
      fill="none" stroke="#1C1B18" strokeWidth={mini ? 3.4 : 2} strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id={leaf} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#C0E93F" /><stop offset=".52" stopColor="#DEF47D" /><stop offset=".8" stopColor="#FFFDF8" />
        </linearGradient>
      </defs>
      {!mini && (
        <>
          <path d="M7 73H232" stroke="#649382" strokeWidth="1" strokeDasharray="2 4" />
          <path d="M128 51Q141 51 146 62T172 63" strokeWidth="5" />
          <path d="M128 51Q141 51 146 62T172 63" strokeWidth="2" stroke="#95E0BD" />
          <path d="M128 51Q141 51 146 62T172 63" className="wx-wire" stroke="#FFFDF8" strokeDasharray="4 12" />
          <g transform="translate(165 0)">
            <rect x="0" y="41" width="60" height="31" rx="6" fill="#64B59B" />
            <path d="M7 48H53" strokeWidth="5" />
            <g className="wx-paper">
              <path d="M9 48V9l5 3 5-3 5 3 5-3 5 3 5-3 5 3 6-3v39Z" fill="#FFF9EC" />
              <path d="M15 18H31M36 18H43" stroke="#174E42" />
              {hours.map((value, h) => (
                <rect key={h} x={14 + h * 1.35} y={39 - 16 * value / peak} width="1.1" height={1 + 16 * value / peak}
                  fill="#20775D" stroke="none" />
              ))}
            </g>
            <rect x="6" y="55" width="21" height="10" rx="3" fill="#1C1B18" />
            <circle cx="11" cy="60" r="2" fill="#FBD164" stroke="none" />
            <path d="M17 60H22" stroke="#EDFFE8" />
            <g className="wx-stamp">
              <circle cx="52" cy="57" r="11" fill="#FF754B" />
              <path d="m47 57 4 4 6-8" stroke="#FFFDF8" strokeWidth="3" />
            </g>
          </g>
        </>
      )}
      <g transform={mini ? 'translate(25 2)' : undefined}>
        <g className="wx-message">
          <path d="M14 12H50a7 7 0 0 1 7 7v10a7 7 0 0 1-7 7h-4l-1 8-11-8H14a7 7 0 0 1-7-7V19a7 7 0 0 1 7-7Z" fill="#89D5B1" />
          {[22, 32, 42].map((x, i) => <circle className="wx-dot" style={{ animationDelay: i * 130 + 'ms' }}
            key={x} cx={x} cy="24" r="2.8" stroke="none" fill="#174D42" />)}
        </g>
        <g className="wx-message wx-reply">
          <path d="M40 42h25a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H51l-8 6v-6h-3a6 6 0 0 1-6-6v-8a6 6 0 0 1 6-6Z" fill="#FFFDF8" />
          <path d="M43 50H62M43 55H55" />
        </g>
      </g>
      <g transform={mini ? 'translate(11 0)' : undefined}>
        <g className="wx-look">
          <g className="wx-nod">
            <path d="m86 39-5-30 13-2 6 19 4-22 20 3-3 28q16 28-16 30t-19-26Z" fill={`url(#${leaf})`} />
            <path d="m123 16 8 2-10 17" fill="#BAE648" />
            <path d="M88 45h4m21 0h4" strokeWidth="3" stroke="#FF8997" />
            <path d="m94 40 3 1m14-1-3 1" strokeWidth="3" />
            <path d="M97 47q6-7 12 0-6 8-12 0Z" fill="#FFD153" />
          </g>
        </g>
        <path d="M78 70h58l-6-14H82Z" fill="#D6E8D8" />
        <path d="M74 51h43l7 19H81Z" fill="#174D42" />
        <path d="M79 70H137v4H79Z" fill="#FFFDF8" />
        <path d="m92 57 4 4-3 3m8 0h6" stroke="#B7EBB6" />
        <path className="wx-spark" d="M147 17v12m-6-6h12m-16 9v6m-3-3h6" stroke="#20775D" />
      </g>
    </svg>
  );
}

function RunButton({ lang, running, onRun, compact = false }: Controls & { compact?: boolean }) {
  const label = running ? (lang === 'zh' ? '执行中…' : 'Running…') : lang === 'zh' ? '开始任务' : 'Run Task';
  return (
    <button type="button" data-card-run="wechat-summary" disabled={running} aria-busy={running}
      title={label} aria-label={label} onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onRun(); }}
      className={`inline-flex shrink-0 items-center justify-center gap-1 rounded border-[1.5px] border-[#1C1B18] bg-[#174D42] text-[10.5px] font-bold whitespace-nowrap text-[#FFFDF8] shadow-[1.5px_1.5px_0_#1C1B18] hover:bg-[#20775D] cursor-pointer disabled:cursor-wait disabled:opacity-80 ${compact ? 'absolute z-10 h-[18px] w-[18px]' : 'min-h-[24px] px-2 py-0.5'}`}>
      {running ? <Loader2 className="h-3 w-3 motion-safe:animate-spin" /> : <Play className="h-2.5 w-2.5 fill-current" />}
      {!compact && label}
    </button>
  );
}

export function MiniWechatScout({ vertical, ...controls }: Controls & { vertical: boolean }) {
  return (
    <div className={vertical ? 'wx-pocket wx-vertical' : 'wx-pocket'}>
      <div aria-hidden="true" data-usb-hover-art="wechat-summary" data-running={controls.running} className="wx-scene">
        <LocalReporter mini />
      </div>
      <RunButton compact {...controls} />
    </div>
  );
}

const presets = [
  { key: 'period', label: ['报告周期', 'Period'], choices: [['daily', '日报', 'Daily'], ['weekly', '周报', 'Weekly'], ['monthly', '月报', 'Monthly']] },
  { key: 'mode', label: ['分析深度', 'Analysis'], choices: [['standard', '标准', 'Standard'], ['deep', '深度', 'Deep'], ['full', '全文', 'Full']] },
] as const;

export function WechatDeck({ landscape, options, onChange, onStartPresetDrag, shouldSuppressClick, ...controls }: Controls & {
  landscape: boolean;
  onStartPresetDrag: (token: DragToken, e: React.PointerEvent) => void;
  shouldSuppressClick: () => boolean;
  options: WechatOptions;
  onChange?: (options: WechatOptions) => void;
}) {
  const zh = controls.lang === 'zh';
  const { summary, hourly } = WECHAT_DEMOS[options.period][options.mode].report;
  return (
    <div className={`relative z-10 mt-2 grid items-center ${landscape ? 'grid-cols-[minmax(0,1fr)_39%] gap-x-2 gap-y-1' : 'gap-2'}`}>
      <div data-mecha-layer="armor-wings" className="animate-mecha-header min-w-0">
        <p className="text-[12px] font-bold leading-snug text-[#1C1B18]">
          {zh ? 'Dots 派单 · Mac 本地出稿' : landscape ? 'Dots → Local Mac' : 'Dots dispatch · Mac render'}
        </p>
        <p className="text-[10.5px] leading-snug text-[#5A554C]">
          {landscape
            ? (zh ? `合成样例 · ${summary.messages} 条消息` : `Demo · ${summary.messages} messages`)
            : (zh ? `合成样例 · ${summary.speakers} 人 · ${summary.messages} 条消息` : `Demo · ${summary.speakers} members · ${summary.messages} msgs`)}
        </p>
      </div>
      <div data-mecha-layer="bay" className={`animate-mecha-bay min-w-0 ${landscape ? 'col-start-2 row-start-1 row-span-2' : ''}`}>
        <div data-plugin-art="wechat" data-running={controls.running} className="plugin-card-preview wx-scene" aria-hidden="true">
          <span className="plugin-card-caption">{zh ? '悬停 · 葱鸭印群报' : 'HOVER · PRINT'}</span>
          <div className="plugin-card-stage"><LocalReporter mini={false} hourly={hourly} /></div>
        </div>
      </div>
      <div data-mecha-layer="deck" className={`animate-mecha-deck min-w-0 ${landscape ? 'space-y-1' : 'space-y-1.5'}`}>
        {presets.map(({ key, label, choices }) => (
          <div key={key} role="group" aria-label={label[zh ? 0 : 1]} className="grid grid-cols-3 gap-0.5 rounded-md border border-[#D5D9D0] bg-[#F7F6EE] p-0.5">
            {choices.map(([value, cn, en]) => (
              <button type="button" key={value} data-wechat-preset={value} disabled={controls.running}
                data-drag-preset={`wechat-${key}-${value}`} aria-pressed={options[key] === value}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (value === 'daily' || value === 'weekly' || value === 'monthly') {
                    onStartPresetDrag({ kind: 'wechat-period', value }, e);
                  } else {
                    onStartPresetDrag({ kind: 'wechat-mode', value }, e);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!shouldSuppressClick()) onChange?.({ ...options, [key]: value });
                }}
                className="min-h-5 rounded border border-transparent text-[10px] font-bold text-[#54655D] cursor-grab active:cursor-grabbing hover:text-[#174D42] aria-pressed:border-[#20775D] aria-pressed:text-[#174D42] aria-pressed:bg-[#DCF2E5] disabled:cursor-wait">
                {zh ? cn : en}
              </button>
            ))}
          </div>
        ))}
        <div className="flex items-center justify-between gap-1">
          <span className={`inline-flex items-center gap-1 text-[10px] font-bold ${options.online ? 'text-[#20775D]' : 'text-[#B6381D]'}`}>
            {options.online ? <Radio size={12} /> : <WifiOff size={12} />}
            {options.online ? (zh ? 'Mac 在线' : 'Mac online') : (zh ? 'Mac 离线' : 'Mac offline')}
          </span>
          <RunButton {...controls} />
        </div>
      </div>
    </div>
  );
}

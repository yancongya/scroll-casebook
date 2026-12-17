import { DEFAULT_WECHAT_OPTIONS, type WechatOptions, type WechatRunState } from '../data/wechatUi';
import { useState } from 'react';
import { ArrowDown, ArrowRight, Check, CloudOff, Github, Laptop, LockKeyhole, Play, Radio, RotateCcw } from 'lucide-react';
import type { Lang } from '../data/casebookData';
import artwork from '../assets/wechat-scout.svg';
import './wechat-showcase.css';

const periods = [
  { id: 'daily', zh: '日报', en: 'Daily', dates: 1 },
  { id: 'weekly', zh: '周报', en: 'Weekly', dates: 7 },
  { id: 'monthly', zh: '月报', en: 'Monthly', dates: 30 },
] as const;
const modes = [
  { id: 'standard', zh: '标准', en: 'Standard', threshold: 60 },
  { id: 'deep', zh: '深度', en: 'Deep', threshold: 25 },
  { id: 'full', zh: '全文', en: 'Full', threshold: 0 },
] as const;
const matrix = Array.from({ length: 30 }, (_, day) => Array.from({ length: 24 }, (_, hour) => {
  const daylight = hour > 3 && hour < 20;
  return daylight ? (day * 3 + hour * 7 + (day + hour) % 5) % 7 : (day + hour) % 5 === 0 ? 1 : 0;
}));
const UPSTREAM = 'https://github.com/yancongya/wechat-mcp-macos';
const GUIDE = 'https://github.com/yancongya/scroll-casebook/blob/main/references/local-plugins/wechat-summary.md';
const stages = [
  ['装配核对', 'Check setup', '对比锁定版本，不自动升级。', 'Compare pinned versions; never auto-upgrade.'],
  ['Dots 派单', 'Dots dispatch', '只传任务编号和时间范围。', 'Send a job ID and date range, not chats.'],
  ['Mac 本地出稿', 'Render on Mac', '取数、分析、校验并渲染。', 'Read, analyze, validate, and render locally.'],
  ['回执验收', 'Verify receipt', '仅交付获准的成品。', 'Deliver only the approved artifact.'],
] as const;

export function WechatPluginShowcase({ lang, options, status: result, onOptionsChange, onRun }: {
  lang: Lang;
  options: WechatOptions;
  status: WechatRunState;
  onOptionsChange: (options: WechatOptions) => void;
  onRun: () => void;
}) {
  const zh = lang === 'zh';
  const periodIndex = periods.findIndex((p) => p.id === options.period);
  const modeIndex = modes.findIndex((p) => p.id === options.mode);
  const online = options.online;
  const busy = result === 'running';
  const [inspectDay, setInspectDay] = useState(0);
  const rows = matrix.slice(0, periods[periodIndex].dates);
  const totals = rows.map(row => row.reduce((a, b) => a + b, 0));
  const max = Math.max(...totals);
  const count = totals.reduce((a, b) => a + b, 0);
  const trend = totals.map((n, i) => `${(4 + i * 232 / Math.max(1, totals.length - 1)).toFixed(2)},${(32 - n * 26 / max).toFixed(2)}`).join(' ');
  const pickPeriod = (i: number) => { onOptionsChange({ ...options, period: periods[i].id }); setInspectDay(0); };
  const pickMode = (i: number) => onOptionsChange({ ...options, mode: modes[i].id });
  const previewLabel = zh ? '合成演示 · 非真实聊天' : 'SYNTHETIC DEMO · NO REAL CHATS';

  return (
    <section id="wechat-plugin" tabIndex={-1} className="wechat-bay wechat-bay--embedded" aria-labelledby="wechat-plugin-title">
      <header className="wechat-bay-header">
        <div>
          <p className="wechat-eyebrow"><span>04</span> {zh ? '外接工作台 / LOCAL DEVICE' : 'EXTERNAL DEVICE / LOCAL RUNNER'}</p>
          <h3 id="wechat-plugin-title" className="sr-only">{zh ? '微信插件工作流' : 'WeChat plugin workflow'}</h3>
          <p className="wechat-lead">{zh ? '聊天留在 Mac，Dots 只收成品。' : 'Chats stay on the Mac. Dots only gets the approved report.'}</p>
          <p>{zh ? '这一号插件不接管原微信 Skill。新设备按清单装配，先核对版本，再做日、周、月报。' : 'The original Skill stays independent. Rebuild from the manifest, verify versions, then make daily, weekly or monthly recaps.'}</p>
        </div>
        <a className="wechat-jump" href="#wechat-playground"><ArrowDown size={16} />{zh ? '试玩第四个插件' : 'Try plugin 04'}</a>
      </header>

      <div className="wechat-machine">
        <figure className="wechat-machine-art">
          <img src={artwork} alt={zh ? '葱鸭把封好的报告从 Mac 送给 Dots，聊天原文留在 Mac。' : 'Scallion Duck hands Dots a sealed Mac report. The chats stay local.'} loading="lazy" width="720" height="345" />
          <figcaption><LockKeyhole size={14} />{zh ? '跨设备传的是任务与回执，不是聊天数据库。' : 'Only jobs and receipts cross devices, never the chat database.'}</figcaption>
        </figure>
        <ol className="wechat-flow" aria-label={zh ? '跨设备工作流' : 'Cross-device flow'}>
          {stages.map(([cn, en, detailZh, detailEn], i) => (
            <li key={en} data-step={i + 1} data-receipt={result === 'ready' ? 'checked' : result === 'blocked' && i === 2 ? 'blocked' : 'idle'}>
              <span className="wechat-step-num">{String(i + 1).padStart(2, '0')}</span>
              <span><strong>{zh ? cn : en}</strong><small>{zh ? detailZh : detailEn}</small></span>
              {i < stages.length - 1 && <ArrowDown size={14} aria-hidden />}
            </li>
          ))}
        </ol>
      </div>

      <div id="wechat-playground" className="wechat-playground">
        <div className="wechat-control-panel">
          <p className="wechat-label">{previewLabel}</p>
          <h3>{zh ? '模拟派发一份群报' : 'Dispatch a sample recap'}</h3>
          <div className="wechat-control-group" role="group" aria-label={zh ? '报告周期' : 'Report period'}>
            <span>{zh ? '周期' : 'Period'}</span>
            <div>{periods.map((p, i) => <button key={p.id} type="button" disabled={busy} aria-pressed={i === periodIndex} onClick={() => pickPeriod(i)}>{zh ? p.zh : p.en}</button>)}</div>
          </div>
          <div className="wechat-control-group" role="group" aria-label={zh ? '分析深度' : 'Analysis depth'}>
            <span>{zh ? '分析' : 'Analysis'}</span>
            <div>{modes.map((m, i) => <button key={m.id} type="button" disabled={busy} aria-pressed={i === modeIndex} onClick={() => pickMode(i)}>{zh ? m.zh : m.en}</button>)}</div>
          </div>
          <p className="wechat-mode-note">{modeIndex === 2
            ? zh ? '阈值 0 · 按时间逐条看可读文本，不把媒体占位当原件。' : 'Threshold 0 · read text in order; media placeholders are not originals.'
            : (zh ? '默认降噪阈值 ' : 'Default noise threshold: ') + modes[modeIndex].threshold}</p>
          <button className="wechat-device" type="button" aria-pressed={online} disabled={busy} onClick={() => onOptionsChange({ ...options, online: !online })}>
            {online ? <Radio size={17} /> : <CloudOff size={17} />} {online ? (zh ? 'Mac 在线' : 'Mac online') : (zh ? 'Mac 离线' : 'Mac offline')}
            <span>{zh ? '点击切换' : 'Toggle'}</span>
          </button>
          <div className="wechat-actions">
            <button className="wechat-run" type="button" disabled={busy} onClick={onRun}><Play size={17} />{busy ? (zh ? '任务运行中…' : 'Running…') : (zh ? '开始任务' : 'Run Task')}</button>
            <button className="wechat-reset" type="button" aria-label={zh ? '重置演示' : 'Reset demo'} disabled={busy} onClick={() => { onOptionsChange(DEFAULT_WECHAT_OPTIONS); setInspectDay(0); }}><RotateCcw size={17} /></button>
          </div>
          <p role="status" className="wechat-run-status" data-state={result}>
            {result === 'ready' ? (zh ? '演示完成 · 关闭详情，在插件产物栏查看群报和回执。' : 'Demo complete · close details to open reports and receipt from the plug.')
              : result === 'blocked' ? (zh ? '已阻塞 · Mac 离线，不生成零消息报告。' : 'Blocked · Mac offline. No zero-message report was created.')
                : busy ? (zh ? '模拟获取、分析与出件中…' : 'Simulating prepare, analyze and render…')
                : (zh ? '浏览器演示不会连接设备、读取聊天或开启定时。' : 'This demo never connects, reads chats, or schedules real work.')}
          </p>
        </div>

        <article className="wechat-ticket" data-preview-state={result} aria-label={previewLabel}>
          <header><span className="wechat-label">{previewLabel}</span><span><Laptop size={14} /> report.png</span></header>
          {result === 'blocked' ? (
            <div className="wechat-ticket-blocked"><CloudOff size={34} /><strong>{zh ? '等待 Mac 上线' : 'Waiting for Mac'}</strong><code>device-unavailable</code></div>
          ) : (
            <>
              <p className="wechat-ticket-title">{zh ? '合成群 · ' + periods[periodIndex].zh : 'Sample group · ' + periods[periodIndex].en}</p>
              <p className="wechat-stat"><strong>{count}</strong> {zh ? '条演示消息 · 04:00 换日' : 'sample messages · day starts at 04:00'}</p>
              <div className="wechat-chart" aria-label={zh ? (periodIndex === 0 ? '每小时柱状图' : '每日趋势、日期 × 小时热力图和热度条') : (periodIndex === 0 ? 'Hourly bars' : 'Daily trend, hourly heatmap, and activity ribbon')}>
                {periodIndex === 0 ? <div className="wechat-bars" aria-hidden="true">{rows[0].map((n, h) => <i key={h} style={{ height: `${(n + .25) * 12}%` }} />)}</div> : <>
                  <svg viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true"><path d="M4 32H236" stroke="#d2dece" /><polyline points={trend} vectorEffect="non-scaling-stroke" fill="none" stroke="#20775d" strokeWidth="2" /></svg>
                  <div className="wechat-heatmap" aria-hidden="true">{rows.flatMap((r, day) => r.map((n, h) => <i key={day * 24 + h} data-intensity={n} data-day-selected={day === inspectDay ? "true" : undefined} />))}</div>
                  <div className="wechat-ribbon" aria-hidden="true" style={{ background: `linear-gradient(90deg, ${totals.map(n => `rgba(20,99,76,${.12 + .78 * n / max})`).join(',')})` }} />
                </>}
                <div className="wechat-chart-axis" aria-hidden="true"><span>04:00</span><span>12:00</span><span>20:00</span><span>03:00</span></div>
              </div>
              {periodIndex > 0 && <label className="wechat-inspect">
                <span>{zh ? `第 ${inspectDay + 1} 天 · ${totals[inspectDay]} 条` : `Day ${inspectDay + 1} · ${totals[inspectDay]} messages`}</span>
                <input type="range" min={1} max={rows.length} value={inspectDay + 1}
                  aria-label={zh ? '查看合成样稿中的日期' : 'Inspect a demo day'}
                  onChange={event => setInspectDay(Number(event.currentTarget.value) - 1)} />
              </label>}
              <p className="wechat-ticket-note"><Check size={15} />{zh ? '示例：从工具求助到复盘整理' : 'Sample note: from tool questions to a shared recap'}</p>
            </>
          )}
        </article>
      </div>

      <footer className="wechat-bay-links">
        <a href={UPSTREAM} target="_blank" rel="noreferrer"><Github size={16} />{zh ? '独立微信仓库' : 'Independent WeChat repo'}</a>
        <a href={GUIDE} target="_blank" rel="noreferrer">{zh ? 'Mac 装配说明' : 'Mac setup guide'}<ArrowRight size={16} /></a>
      </footer>
    </section>
  );
}

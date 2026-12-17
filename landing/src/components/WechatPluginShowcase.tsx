import { DEFAULT_WECHAT_OPTIONS, type WechatOptions, type WechatRunState } from '../data/wechatUi';
import { ArrowDown, ArrowRight, CloudOff, Github, Laptop, LockKeyhole, Play, Radio, RotateCcw } from 'lucide-react';
import type { Lang } from '../data/casebookData';
import artwork from '../assets/wechat-scout.svg';
import './wechat-showcase.css';

const periods = [
  { id: 'daily', zh: '日报', en: 'Daily' },
  { id: 'weekly', zh: '周报', en: 'Weekly' },
  { id: 'monthly', zh: '月报', en: 'Monthly' },
] as const;
const modes = [
  { id: 'standard', zh: '标准', en: 'Standard', threshold: 60 },
  { id: 'deep', zh: '深度', en: 'Deep', threshold: 25 },
  { id: 'full', zh: '全文', en: 'Full', threshold: 0 },
] as const;
const UPSTREAM = 'https://github.com/yancongya/wechat-mcp-macos';
const GUIDE = 'https://github.com/yancongya/scroll-casebook/blob/main/references/local-plugins/wechat-summary.md';
const stages = [
  ['装配核对', 'Check setup', '对比锁定版本，不自动升级。', 'Compare pinned versions; never auto-upgrade.'],
  ['Dots 派单', 'Dots dispatch', '按授权绑定和时间范围派单，不发送聊天。', 'Dispatch by approved binding and date range, without chat data.'],
  ['Mac 本地出稿', 'Render on Mac', '取数、分析、校验并渲染。', 'Read, analyze, validate, and render locally.'],
  ['回执验收', 'Verify receipt', '核对回执，只回传获准的 PNG。', 'Check the receipt and return only the approved PNG.'],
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
  const nativeReportUrl = `${import.meta.env.BASE_URL}skill-media/wechat/${options.period}/${options.mode}/report.png`;
  const pickPeriod = (i: number) => onOptionsChange({ ...options, period: periods[i].id });
  const pickMode = (i: number) => onOptionsChange({ ...options, mode: modes[i].id });
  const previewLabel = zh ? '公开样稿 · 虚构聊天' : 'PUBLIC SAMPLE · FICTIONAL CHATS';

  return (
    <section id="wechat-plugin" tabIndex={-1} className="wechat-bay wechat-bay--embedded" aria-labelledby="wechat-plugin-title">
      <header className="wechat-bay-header">
        <div>
          <p className="wechat-eyebrow"><span>04</span> {zh ? '微信插件 · Mac 本机' : 'WECHAT PLUGIN · LOCAL MAC'}</p>
          <h3 id="wechat-plugin-title" className="sr-only">{zh ? '微信插件工作流' : 'WeChat plugin workflow'}</h3>
          <p className="wechat-lead">{zh ? '微信群聊日、周、月报，选个样稿试跑。' : 'Try a daily, weekly or monthly WeChat recap.'}</p>
          <p>{zh ? '演示可预览 PNG 长图、Markdown 文档、分析稿 JSON 和增强版 JSON。回执单独列出，是刷案簿的模拟记录。' : 'Preview the PNG, Markdown document, draft JSON and enriched JSON. The demo receipt is listed separately.'}</p>
        </div>
        <a className="wechat-jump" href="#wechat-playground"><ArrowDown size={16} />{zh ? '查看样稿选项' : 'Sample options'}</a>
      </header>

      <div className="wechat-machine">
        <figure className="wechat-machine-art">
          <img src={artwork} alt={zh ? '葱鸭把封好的报告从 Mac 送给 Dots，聊天原文留在 Mac。' : 'Scallion Duck hands Dots a sealed Mac report. The chats stay local.'} loading="lazy" width="720" height="345" />
          <figcaption><LockKeyhole size={14} />{zh ? '真实接入需另行安装和授权：聊天原文留在 Mac，Dots 只接收获准的长图与回执。' : 'Live use requires separate setup and approval. Chats stay on the Mac; Dots receives only the approved PNG and receipt.'}</figcaption>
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
          <h3>{zh ? '选周期和分析深度' : 'Choose a period and analysis depth'}</h3>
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
            {online ? <Radio size={17} /> : <CloudOff size={17} />} {online ? (zh ? '模拟 Mac 在线' : 'Simulated Mac online') : (zh ? '模拟 Mac 离线' : 'Simulated Mac offline')}
            <span>{zh ? '点击切换' : 'Toggle'}</span>
          </button>
          <div className="wechat-actions">
            <button className="wechat-run" type="button" disabled={busy} onClick={onRun}><Play size={17} />{busy ? (zh ? '任务运行中…' : 'Running…') : (zh ? '开始任务' : 'Run Task')}</button>
            <button className="wechat-reset" type="button" aria-label={zh ? '重置演示' : 'Reset demo'} disabled={busy} onClick={() => onOptionsChange(DEFAULT_WECHAT_OPTIONS)}><RotateCcw size={17} /></button>
          </div>
          <p role="status" className="wechat-run-status" data-state={result}>
            {result === 'ready' ? (zh ? '演示完成。关闭详情，即可在微信插件下预览和下载样稿。' : 'Demo complete. Close this panel to preview or download the files below the WeChat plugin.')
              : result === 'blocked' ? (zh ? '模拟设备离线，当前没有可交付文件。' : 'Simulated device offline. No files were delivered.')
                : busy ? (zh ? '正在演示派单与交付…' : 'Simulating dispatch and delivery…')
                : (zh ? '浏览器演示不会连接设备、读取聊天或开启定时。' : 'This demo never connects, reads chats, or schedules real work.')}
          </p>
        </div>

        <article className="wechat-ticket" data-preview-state={result} aria-label={previewLabel}>
          <header><span className="wechat-label">{previewLabel}</span><span><Laptop size={14} /> report.png</span></header>
          {result === 'blocked' ? (
            <div className="wechat-ticket-blocked"><CloudOff size={34} /><strong>{zh ? '等待模拟设备上线' : 'Waiting for simulated Mac'}</strong><code>device-unavailable</code></div>
          ) : (
            <figure className="wechat-native-report">
              <img data-wechat-native-preview src={nativeReportUrl}
                alt={zh ? '原微信 Skill 渲染的合成群聊' + periods[periodIndex].zh : 'Synthetic ' + periods[periodIndex].en + ' recap rendered by the upstream WeChat Skill'} loading="lazy" />
              <figcaption>{zh ? '长图由原微信 Skill 预先渲染，使用虚构聊天。运行演示后可下载。' : 'Pre-rendered by the original WeChat Skill from fictional chats. Run the demo to download it.'}</figcaption>
            </figure>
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

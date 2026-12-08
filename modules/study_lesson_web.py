"""Offline, single-column reading interface."""
HTML_OPEN="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file:; media-src 'self' data: file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>刷案簿 · 视频笔记</title><style>
:root{--paper:#fcfbf8;--ink:#282521;--muted:#68635c;--rule:#dfd9cf;--link:#39547c;--strong:#20201c;--body:#3e3a35;--icon:#736e66;--stage:#151514;--mark:#eee4c7;--amber:#ad875c;--amber-ink:#6e4d2d;--green:#7f8d6d;--focus:#5f799e;--deck-h:min(36vh,355px)}
@media(prefers-color-scheme:dark){:root{--paper:#1a1917;--ink:#e6e2da;--muted:#a8a196;--rule:#35322d;--link:#9cb6e2;--strong:#f2efe8;--body:#d2cdc3;--icon:#9a9388;--stage:#0d0d0c;--mark:#4a4226;--amber:#c79a63;--amber-ink:#e0b680;--green:#9aab84;--focus:#8fa9d1}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;text-size-adjust:100%}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.78 system-ui,"Microsoft YaHei",sans-serif}main{max-width:900px;margin:auto;padding:26px 34px 80px}
.workspace,.reading{display:block;min-width:0}.studio-header{display:flex;justify-content:space-between;align-items:center;padding:0 0 11px;border-bottom:1px solid var(--rule);color:var(--muted);font-size:.83rem}
.studio-brand{font-weight:750;color:var(--ink)}.titlebar{padding:25px 0 18px}.titlebar h1{color:var(--strong);font-family:"Songti SC","Noto Serif CJK SC","SimSun",serif;font-size:clamp(25px,4vw,38px);font-weight:750;line-height:1.25;margin:0 0 7px}
.titlebar p,.minor{color:var(--muted);font-size:.85rem;margin:0}
.pinned{position:sticky;top:0;background:var(--paper);z-index:5;padding:0 0 1px}.player-deck{border-bottom:1px solid var(--rule);padding-bottom:3px}
/* Width follows the capped height so a 16:9 source shows no letterbox bars. */
video{background:var(--stage);display:block;margin:0 auto;width:min(100%,calc(var(--deck-h)*16/9));max-height:var(--deck-h);aspect-ratio:16/9;object-fit:contain;border-radius:4px}
body[data-player=mini] video{display:none}
/* The caption and the tool row share the video's capped width so the block reads as one unit. */
.player-name,.tools{width:min(100%,calc(var(--deck-h)*16/9));margin-left:auto;margin-right:auto}
.tools{display:flex;align-items:center;gap:13px;font-size:.83rem;line-height:1.4;padding:4px 1px 6px}.tools output{margin-left:auto;font-variant-numeric:tabular-nums;color:var(--muted)}button{font:inherit;color:var(--link);background:none;border:0;padding:2px 4px;cursor:pointer}button:disabled{color:var(--muted);cursor:default}
button:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
a{color:var(--link);text-underline-offset:.18em}
.chapter-rail{padding:10px 0 14px;border-bottom:1px solid var(--rule);margin:8px 0 0}.chapter-rail summary{cursor:pointer;font-size:.92rem;font-weight:650}.chapter-rail summary small{color:var(--muted);font-weight:400;margin-left:6px}
/* The rail only indexes the study pane; other views keep their own headings. */
body:not([data-pane=study]) .chapter-rail{display:none}
.chapter-rail ol{list-style:none;margin:6px 0 0;padding:0}.chapter-rail li{display:grid;grid-template-columns:25px 1fr auto;gap:8px;align-items:center;padding:3px 2px;font-size:.87rem}
.chapter-rail a{text-decoration:none;color:var(--muted)}.chapter-rail a[aria-current=true]{color:var(--ink);font-weight:720}.rail-n,.chapter-rail button{font-variant-numeric:tabular-nums}.rail-n{color:var(--icon)}
.studio-tabs{display:flex;gap:0 21px;flex-wrap:wrap;position:sticky;top:var(--pin-h,0px);z-index:4;background:var(--paper);border-bottom:1px solid var(--rule);padding-top:6px;margin-bottom:23px}
.studio-tabs button{color:var(--muted);font-size:.89rem;padding:5px 0 6px;border-bottom:2px solid transparent}.studio-tabs button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--ink);font-weight:710}
.page-panel,.chapter{scroll-margin-top:calc(var(--pin-h,0px) + 52px)}.page-panel{padding:0 0 19px}.chapter{margin-bottom:22px}.chapter-head{display:flex;align-items:baseline;gap:12px;margin:0 0 9px}
.chapter-head h3{font-size:clamp(21px,3vw,27px);line-height:1.38;margin:0}.chapter-no{color:var(--muted);font-size:.83rem;font-variant-numeric:tabular-nums}.chapter-tools{color:var(--muted);font-size:.85rem;margin-bottom:10px}.chapter-tools button{padding:0}
.chapter-lead{font-size:1.06rem;margin:12px 0 18px;color:var(--ink)}p{margin:.5em 0 .85em}h2,h3,h4{margin:.7em 0 .35em;line-height:1.4}
.note-grid{display:block}.note-block{border:0;margin:16px 0;background:transparent}.note-block h4{font-size:1rem;margin:0 0 4px;color:var(--ink)}
.block-icon{width:15px;height:15px;vertical-align:-2px;margin-right:7px;color:var(--icon)}.note-block ol{margin:0;padding-left:25px}.note-block p{margin:0;color:var(--body)}
.kind-route ol,.kind-relation ol{padding:0;list-style:none;display:flex;gap:0 7px;flex-wrap:wrap}.kind-route li:not(:last-child):after,.kind-relation li:not(:last-child):after{content:" →";color:var(--icon);margin-left:5px}
.kind-warning,.note-tail.tail-pitfall{border-left:2px solid var(--amber);padding-left:12px}.kind-warning h4{color:var(--amber-ink)}
.kind-check,.note-tail.tail-check{border-left:2px solid var(--green);padding-left:12px}
.choice-grid>div{border-top:1px solid var(--rule);margin-top:7px;padding:6px 0}.choice-grid h5{font-size:1rem;margin:0}.choice-grid p{margin:0}
mark{background:var(--mark);color:inherit;padding:0 .08em}details.answer,details.evidence{border-top:1px solid var(--rule);margin-top:9px;padding:7px 0}
summary{cursor:pointer;color:var(--ink)}.answer p,.evidence p{color:var(--body)}
img{max-width:100%;height:auto;display:block;border-radius:3px}figure{margin:13px 0 9px}figcaption{margin-top:4px;color:var(--muted);font-size:.82rem}
/* Stills keep their own proportions instead of stretching to the column. */
.chapter-still img{width:auto;max-height:270px;object-fit:contain}.chapter-still figcaption button{margin-left:5px}.pair{font-size:.88rem;color:var(--muted)}.source-cover{width:auto;max-height:240px;object-fit:contain}.source-details{border-top:1px solid var(--rule);padding:8px 0}
.stats{display:flex;gap:13px;flex-wrap:wrap}.stats div{font-size:.83rem}.stats dt{color:var(--muted);font-weight:400}.stats dd{margin:0;font-weight:700}
.terms dt{font-weight:710;border-top:1px solid var(--rule);padding-top:8px}.terms dd{margin:0 0 8px;color:var(--body)}.alternate small{color:var(--muted)}
.chapter-pagination{display:flex;justify-content:space-between;margin-top:18px;padding-top:8px;border-top:1px solid var(--rule)}
pre{white-space:pre-wrap;overflow-wrap:anywhere}
.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}[hidden]{display:none!important}
@media(max-width:660px){:root{--deck-h:27vh}main{padding:13px max(16px,env(safe-area-inset-right)) calc(53px + env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}.titlebar{padding:17px 0 12px}.studio-tabs{gap:0 13px;margin-bottom:17px}.studio-tabs button{font-size:.83rem}.chapter-rail li{grid-template-columns:21px 1fr auto}
/* A wrapped arrow chain reads as a broken sequence on a phone, so stack it instead. */
.kind-route ol,.kind-relation ol{flex-direction:column;gap:0}.kind-route li:not(:last-child):after,.kind-relation li:not(:last-child):after{content:" ↓";margin-left:0}}
@supports(height:1svh){:root{--deck-h:min(36svh,355px)}@media(max-width:660px){:root{--deck-h:27svh}}}
/* Fingers need a real target, not a text-sized one. */
@media(pointer:coarse){.tools button,.studio-tabs button,.chapter-tools button,.chapter-rail button,figcaption button,.chapter-pagination a,.chapter-pagination button,[data-sec]{min-height:44px;min-width:44px;padding:9px 6px}
.chapter-rail a{display:flex;align-items:center;min-height:44px}
.chapter-rail summary,details>summary{min-height:44px;padding-top:9px;padding-bottom:9px}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important;animation:none!important}}
</style><main>"""
HTML_END="""</main><script>
const panels=[...document.querySelectorAll('[data-pane]')], tabs=[...document.querySelectorAll('[data-panel]')];
const chapters=[...document.querySelectorAll('.chapter[id]')];
const dock=document.querySelector('.pinned');
const calm=matchMedia('(prefers-reduced-motion: reduce)');
let current='';
if(dock&&typeof ResizeObserver==='function')new ResizeObserver(()=>{
 document.documentElement.style.setProperty('--pin-h',Math.ceil(dock.getBoundingClientRect().height)+'px');
}).observe(dock);
function showPane(name){
 for(const panel of panels)panel.hidden=panel.dataset.pane!==name;
 for(const tab of tabs){
  const on=tab.dataset.panel===name;
  tab.setAttribute('aria-selected',String(on));
  tab.tabIndex=on?0:-1;
 }
 document.body.dataset.pane=name;
}
function showChapter(id,mode){
 const match=chapters.find(ch=>ch.id===id);
 if(!match)return false;
 showPane('study');
 current=id;
 for(const ch of chapters)ch.hidden=ch!==match;
 for(const a of document.querySelectorAll('.chapter-rail a[data-chapter]'))a.setAttribute('aria-current',String(a.dataset.chapter===id));
 if(mode){
  const y=match.getBoundingClientRect().top;
  const minTop=dock?dock.getBoundingClientRect().height+46:29;
  if(mode==='top'||y<minTop||y>innerHeight*.68)match.scrollIntoView({block:'start',behavior:calm.matches?'auto':'smooth'});
  history.replaceState(null,'','#'+id);
 }
 return true;
}
function step(delta){
 const at=chapters.findIndex(ch=>ch.id===current);
 const next=chapters[at+delta];
 if(next)showChapter(next.id,'top');
}
for(const tab of tabs)tab.addEventListener('click',()=>showPane(tab.dataset.panel));
for(const link of document.querySelectorAll('[data-chapter]'))link.addEventListener('click',ev=>{
 ev.preventDefault();
 showChapter(link.dataset.chapter,link.closest('.chapter-pagination')?'top':'near');
});
document.addEventListener('keydown',ev=>{
 if(ev.altKey||ev.ctrlKey||ev.metaKey||ev.shiftKey)return;
 const t=ev.target;
 if(t instanceof HTMLElement&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT|VIDEO|AUDIO)$/.test(t.tagName)))return;
 const inTabs=t instanceof Element&&t.closest('[role=tablist]');
 if(inTabs&&(ev.key==='ArrowRight'||ev.key==='ArrowLeft')){
  const live=tabs.filter(x=>!x.hidden),at=live.indexOf(t.closest('[role=tab]'));
  const to=live[(at+(ev.key==='ArrowRight'?1:-1)+live.length)%live.length];
  if(to){ev.preventDefault();to.focus();showPane(to.dataset.panel);}
 }else if(!inTabs&&document.body.dataset.pane==='study'&&(ev.key==='ArrowRight'||ev.key==='ArrowLeft')){
  ev.preventDefault();step(ev.key==='ArrowRight'?1:-1);
 }
});
showPane(chapters.length?'study':'overview');
if(chapters.length&&!showChapter(location.hash.slice(1),false))showChapter(chapters[0].id,false);
for(const tab of tabs)if(!panels.some(p=>p.dataset.pane===tab.dataset.panel))tab.hidden=true;
/* A phone should land on the chapter, not on a list it has to scroll past. */
const railIndex=document.querySelector('.chapter-rail details');
if(railIndex&&matchMedia('(max-width:660px),(max-height:520px)').matches)railIndex.open=false;
const store={
 read(){try{return localStorage.getItem('casebook-player')||''}catch{return ''}},
 write(v){try{localStorage.setItem('casebook-player',v)}catch{}}
};
const minis=[...document.querySelectorAll('[data-mini]')];
if(minis.length){
 const sync=on=>{
  document.body.dataset.player=on?'mini':'full';
  for(const b of minis){b.setAttribute('aria-pressed',String(on));b.textContent=on?'展开播放器':'收起播放器';}
 };
 for(const b of minis)b.addEventListener('click',()=>{const on=document.body.dataset.player!=='mini';sync(on);store.write(on?'mini':'full');});
 /* A short viewport cannot afford a pinned player; a saved choice still wins. */
 const saved=store.read();
 sync(saved?saved==='mini':matchMedia('(max-height:520px)').matches);
}
const tracks=new Map();
for(const block of document.querySelectorAll('.subs')){
 for(const c of JSON.parse(block.textContent)){
  const v=document.getElementById('player-'+c.i);
  if(!v||typeof VTTCue!=='function')continue;
  if(!tracks.has(v))tracks.set(v,v.addTextTrack('subtitles','字幕','zh'));
  tracks.get(v).addCue(new VTTCue(c.s,c.e,c.t.replaceAll('<','‹')));
 }
}
for(const [v,t] of tracks)t.mode='showing';
for(const b of document.querySelectorAll('[data-cc]')){
 const v=document.getElementById('player-'+b.dataset.cc),t=tracks.get(v);
 if(!t){b.disabled=true;b.textContent='本集无字幕';b.setAttribute('aria-pressed','false');continue;}
 const sync=()=>{const on=t.mode==='showing';b.textContent=on?'字幕：开':'字幕：关';b.setAttribute('aria-pressed',String(on));};
 b.addEventListener('click',()=>{t.mode=t.mode==='showing'?'hidden':'showing';sync();});
 v.textTracks.addEventListener('change',sync);sync();
}
function fmt(x){const s=Math.floor(x);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
for(const v of document.querySelectorAll('video')){
 const raw=v.id.slice(7);
 v.addEventListener('timeupdate',()=>{document.getElementById('time-'+raw).textContent=fmt(v.currentTime);});
 v.addEventListener('loadedmetadata',()=>{if(v.dataset.target){v.currentTime=Number(v.dataset.target);delete v.dataset.target;}});
}
for(const b of document.querySelectorAll('[data-sec]'))b.addEventListener('click',()=>{
 const v=document.getElementById('player-'+b.dataset.unit);if(!v)return;
 /* Seeking a collapsed player would move a picture nobody can see. */
 if(document.body.dataset.player==='mini'&&minis.length)minis[0].click();
 for(const w of document.querySelectorAll('.player-wrap')){w.hidden=w!==v.parentElement;if(w.hidden)w.querySelector('video').pause();}
 const sec=Number(b.dataset.sec);
 if(v.readyState>0)v.currentTime=sec;else{v.dataset.target=String(sec);v.load();}
 document.getElementById('time-'+b.dataset.unit).textContent=fmt(sec);
});
</script></html>"""

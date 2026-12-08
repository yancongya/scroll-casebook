"""Offline reading view. Player sticks to the top while notes scroll."""
HTML_OPEN="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file:; media-src 'self' data: file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>刷案簿 · 研读工作台</title><style>
*{box-sizing:border-box}body{margin:0;background:#f5f4ef;color:#202e2a;font:16px/1.68 system-ui,sans-serif}
main{max-width:1040px;margin:auto;padding:24px}.workspace{display:block}
.workspace:not(:has(.pinned)){display:block}.reading{min-width:0}
header{padding:24px 30px;background:#213b35;color:#fff;border-radius:14px;margin-bottom:20px}
header span{background:#f5db9e;padding:4px 9px;color:#213b35;font-size:.82rem}h1{font-size:clamp(20px,3vw,36px);line-height:1.28;margin:.37em 0}header p,.minor{margin:.2em 0;font-size:.86em}
.pinned{position:sticky;top:10px;align-self:start;z-index:5;padding:13px;border:1px solid #344840;border-radius:12px;background:#1e2b26;color:#fff}
video{width:100%;display:block;aspect-ratio:16/9;background:#111916;border-radius:6px}.player-name{padding:2px 2px 8px}
.tools{display:flex;gap:10px;align-items:center;justify-content:space-between;padding-top:8px}output{font-variant-numeric:tabular-nums;color:#cadbd3;min-width:50px}
section,nav{margin:0 0 18px;padding:18px 22px;background:#fffefa;border:1px solid #deded4;border-radius:12px}
article{border-top:1px solid #e5e3d7;padding:14px 0;scroll-margin-top:18px}h2,h3,h4{margin:.35em 0}button{font:inherit;border:0;padding:4px 11px;border-radius:6px;background:#e0eddf;color:#244338;font-weight:700;cursor:pointer}
button:disabled{opacity:.5;cursor:default}button:focus-visible,a:focus-visible{outline:3px solid #a46921;outline-offset:2px}
a{color:#2e644e}summary{cursor:pointer;color:#385c4d}details{padding:8px 0}
img{max-width:100%;display:block;border-radius:8px}.source-cover{max-height:225px;object-fit:contain;object-position:left;margin:12px 0}
.stats{display:flex;gap:8px;flex-wrap:wrap}.stats div{background:#f4f2e7;padding:4px 9px;border-radius:4px}.stats dt{font-size:.77em}.stats dd{margin:0;font-weight:700}
figure{margin:14px 0 2px}figcaption{margin:5px 0}.pair{font-size:.9em;color:#485c53;margin:.3em 0 1em}dt{font-weight:700}pre{white-space:pre-wrap;overflow-wrap:anywhere}

.chapter-lead{font-size:1.04rem;color:#384b44}.note-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;margin:13px 0}
.note-block{border-left:4px solid var(--tone);background:var(--tint);padding:11px 13px;border-radius:7px;min-width:0}
.note-block h4{color:var(--tone);display:flex;align-items:center;gap:8px;margin:0 0 5px}.block-icon{width:18px;height:18px;flex:none}
.note-block p,.note-block ol,.note-block h5{margin:.25em 0}.note-block ol{padding-left:24px}.note-block li+li{margin-top:4px}
.tone-blue{--tone:#225f91;--tint:#eef5fc}.tone-green{--tone:#246545;--tint:#e8f6ed}
.tone-amber{--tone:#795009;--tint:#fff4dc}.tone-violet{--tone:#5d4285;--tint:#f2edfb}
.kind-route,.kind-steps,.kind-relation,.kind-comparison{grid-column:1/-1}
.kind-steps ol{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px}
.kind-route ol,.kind-relation ol{display:flex;flex-wrap:wrap;gap:5px 10px;list-style:none;padding:0}
.kind-route li,.kind-relation li{background:#fff;padding:3px 8px;border-radius:4px;margin:0!important}
.kind-route li:not(:last-child):after,.kind-relation li:not(:last-child):after{content:' →';color:var(--tone);margin-left:6px}
.choice-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px}
.choice-grid>div{background:#fff;padding:7px 10px;border-radius:5px}.choice-grid h5{font-size:.97em;color:var(--tone)}
mark{background:#fff0a9;color:#172b26;padding:0 2px;border-radius:2px;font-weight:700}
.note-tail{border-left:3px solid #76a996;padding:4px 9px;background:#eff7ef}.tail-pitfall{border-color:#b98429;background:#fff5dd}
@media(max-width:570px){.note-grid{grid-template-columns:1fr}.kind-steps ol{display:block}}

[hidden]{display:none!important}
@media(max-width:760px){main{padding:10px}.workspace{display:block}.pinned{top:0;padding:7px;margin-bottom:12px;border-radius:0 0 9px 9px}.pinned video{max-height:26vh}.pinned .player-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.reading article{scroll-margin-top:37vh}section,nav{padding:13px}header{padding:19px 15px;margin-bottom:10px}}


/* Studio shell: immersive player; restrained reading canvas; no list of equally weighted cards. */
:root{--fg:#1c1d2b;--sub:#55566b;--accent:#563bd6;--accent-soft:#ece9fb;--line:#dbdbea}
body{background:#eeedf4;color:var(--fg);font-size:15px}
main{max-width:1040px;padding:20px 30px 55px}
.studio-header{background:#171729;display:flex;align-items:center;justify-content:space-between;border-radius:4px 4px 15px 15px;padding:13px 20px;margin-bottom:27px}
.studio-header span{background:none;color:white;padding:0;border-radius:0}
.studio-header .studio-logo{display:grid;place-items:center;background:#b8a9ff;color:#151528;width:35px;height:35px;font:800 22px/1 system-ui}
.studio-brand{display:flex;align-items:center;gap:11px;letter-spacing:.06em;font-weight:760}.studio-brand small{color:#d5cff4;margin-left:8px;font-size:10px;letter-spacing:.12em}.studio-meta{color:#bab5db;font-size:.8rem}
.workspace{display:block}
.pinned{background:transparent;color:var(--fg);border:0;border-radius:0;padding:0;top:0;margin:0 0 16px}
.player-deck{background:#1a1a2d;color:#faf9ff;padding:12px 15px 13px;border-radius:13px;box-shadow:0 9px 23px #26234135}
.deck-kicker,.work-kicker,.studio-kicker{font:700 11px/1.4 system-ui;letter-spacing:.17em}.deck-kicker{color:#c4b9fa;margin:0 2px 9px}.deck-kicker i{display:inline-block;width:7px;height:7px;background:#b5a2ff;border-radius:50%;margin-right:7px}
video{background:#151523;border-radius:7px;max-height:min(34vh,360px);object-fit:contain}.player-name{color:#eeeafd;font-size:.83em}.tools button{background:#39334f;color:#f3edff}.tools output{color:#d9d0ff}
.titlebar{padding:7px 0 16px}.titlebar h1{font-weight:900;font-size:clamp(23px,3.15vw,41px);letter-spacing:-.035em;margin:.25em 0}.titlebar p{color:var(--sub);margin:.5em 0 0;font-size:.9rem}
.studio-kicker,.work-kicker{color:var(--accent)}
.studio-tabs{display:flex;flex-wrap:wrap;gap:4px 16px;border-bottom:1px solid var(--line);margin:0 0 17px;position:sticky;top:var(--pin-h,0px);z-index:4;background:#eeedf4}
.studio-tabs button{background:none;color:var(--sub);border-radius:0;font-size:.91rem;padding:7px 1px;border-bottom:3px solid transparent}
.studio-tabs button[aria-selected=true]{border-bottom-color:var(--accent);color:var(--accent)}
.page-panel{background:#fff;color:var(--fg);border:0;box-shadow:0 3px 12px #2421440c;border-radius:10px;padding:19px 23px}
.chapters .chapter{border:0;padding:7px 0 0;scroll-margin-top:calc(var(--pin-h,0px) + 48px)}.chapter-head{display:flex;align-items:flex-start;gap:11px;margin:10px 0}
.chapter-no{flex:none;width:42px;background:#1a1a2d;color:#eae5ff;text-align:center;font:800 18px/37px system-ui;border-radius:0 7px 7px 7px}
.chapter-head h3{font-size:clamp(19px,2vw,27px);line-height:1.36;margin:2px 0;font-weight:850}
.chapter-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;color:var(--sub);font-size:.85rem}
.chapter-tools button,.evidence button{background:var(--accent-soft);color:#4029b5}
.chapter-lead{color:#292a3d;font-size:1.05rem;line-height:1.65;margin:16px 0}
.chapter-pagination{display:flex;justify-content:space-between;margin-top:15px;padding-top:12px;border-top:1px solid var(--line)}.chapter-pagination button{background:#eeeafa;color:#4d36b3}
.chapter-rail{background:#faf9ff;border:1px solid var(--line);border-radius:11px;padding:12px 14px;margin-top:13px;max-height:none;overflow:visible}
.rail-title{display:flex;justify-content:space-between;align-items:center}.rail-title small{font-size:10px;letter-spacing:.12em;color:#565371}
.chapter-rail ol{list-style:none;padding:0;margin:8px 0 0}
.chapter-rail li{display:grid;grid-template-columns:24px 1fr auto;gap:6px;align-items:center;padding:5px 7px;border-top:1px solid #eae8f4}
.chapter-rail li:has(a[aria-current=true]){background:#eee9ff}
.chapter-rail a{color:#22223b;font-weight:660;font-size:.89rem;text-decoration:none;line-height:1.35}
.rail-n{font-size:.73rem;color:#625b91;font-weight:700}.chapter-rail button{font-size:.74rem;background:#e9e4fa;color:#4e34a4;white-space:nowrap;padding:3px 6px}
.note-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:9px}.kind-steps ol{display:block}.choice-grid{display:grid;grid-template-columns:minmax(0,1fr)}.note-block{border-left-width:3px;border-radius:2px 7px 7px 2px}.note-block:only-child,.kind-concept,.kind-example,.kind-decision,.kind-tradeoff{grid-column:1/-1}
.tone-blue{--tone:#3548a4;--tint:#edf0fb}.tone-violet{--tone:#6241a4;--tint:#f1ecfb}
summary,a{color:#4934a8}mark{background:#f9e98f}.evidence,.answer{border-top:1px solid #eeedf3}.stats div{background:#f0edf9}
.terms dl{display:grid;grid-template-columns:minmax(110px,25%) 1fr;gap:0}.terms dt,.terms dd{padding:8px 7px;border-top:1px solid var(--line);margin:0}
.alternate h3{border-left:3px solid #9071dd;padding-left:8px;margin-top:17px}.alternate small{color:#605d81}
.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:830px){main{padding:10px 13px 30px}.workspace{display:block}.studio-header{margin-bottom:11px}.pinned{top:0;margin:0 0 13px;max-height:47vh}.player-deck{padding:7px 9px}.deck-kicker{display:none}.pinned video{max-height:23vh}
.chapter-rail{margin:5px 0 12px;max-height:none;padding:7px 9px}.rail-title{padding-bottom:2px}.chapter-rail ol{margin:0}.chapter-rail li{padding:3px 4px}.chapter-rail a{font-size:.8rem}.titlebar{padding:6px 0}.studio-tabs{margin-bottom:9px}.page-panel{padding:12px 14px}
.studio-tabs{top:var(--pin-h,0px);z-index:4}.reading article,.page-panel{scroll-margin-top:calc(var(--pin-h,0px) + 48px)}.studio-brand small{display:none}}

</style><main>"""
HTML_END="""</main><script>
const panels=[...document.querySelectorAll('[data-pane]')], tabs=[...document.querySelectorAll('[data-panel]')];
const chapters=[...document.querySelectorAll('.chapter[id]')];
const dock=document.querySelector('.pinned');
if(dock&&typeof ResizeObserver==='function')new ResizeObserver(()=>{
 document.documentElement.style.setProperty('--pin-h',Math.ceil(dock.getBoundingClientRect().height)+'px');
}).observe(dock);
function showPane(name){
 for(const panel of panels)panel.hidden=panel.dataset.pane!==name;
 for(const tab of tabs)tab.setAttribute('aria-selected',String(tab.dataset.panel===name));
}
function showChapter(id,scroll){
 const match=chapters.find(ch=>ch.id===id);
 if(!match)return;
 showPane('study');
 for(const ch of chapters)ch.hidden=ch!==match;
 for(const a of document.querySelectorAll('.chapter-rail a[data-chapter]'))a.setAttribute('aria-current',String(a.dataset.chapter===id));
 if(scroll){
  const y=match.getBoundingClientRect().top;
  const minTop=dock?dock.getBoundingClientRect().height+46:29;
  if(y<minTop||y>innerHeight*.68)match.scrollIntoView({block:'start'});
 }
}
for(const tab of tabs)tab.addEventListener('click',()=>showPane(tab.dataset.panel));
for(const link of document.querySelectorAll('[data-chapter]'))link.addEventListener('click',ev=>{
 ev.preventDefault();
 showChapter(link.dataset.chapter,true);
});
if(chapters.length)showChapter(location.hash.slice(1)||chapters[0].id,false);
for(const tab of tabs)if(!panels.some(p=>p.dataset.pane===tab.dataset.panel))tab.hidden=true;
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
 for(const w of document.querySelectorAll('.player-wrap')){w.hidden=w!==v.parentElement;if(w.hidden)w.querySelector('video').pause();}
 const sec=Number(b.dataset.sec);
 if(v.readyState>0)v.currentTime=sec;else{v.dataset.target=String(sec);v.load();}
 document.getElementById('time-'+b.dataset.unit).textContent=fmt(sec);
});
</script></html>"""

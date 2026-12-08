"""Offline reading view. Player sticks to the top while notes scroll."""
HTML_OPEN="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: file:; media-src 'self' data: file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>刷案簿 · 研读工作台</title><style>
*{box-sizing:border-box}body{margin:0;background:#f5f4ef;color:#202e2a;font:16px/1.68 system-ui,sans-serif}
main{max-width:1380px;margin:auto;padding:24px}.workspace{display:grid;grid-template-columns:minmax(320px,39%) minmax(0,1fr);align-items:start;gap:24px}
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
</style><main>"""
HTML_END="""</main><script>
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

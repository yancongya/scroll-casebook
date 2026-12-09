"""Read-only console that renders the preset registry for humans."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from .study_presets import FILE, load, presets, blocks, prompt_packs, sampling_profiles, workflow_prompts, overview_prompt, auto_routing_prompt

TONE={"blue":"#39547c","green":"#5f7346","amber":"#a8752f","violet":"#6146c4"}

PAGE="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>刷案簿 · 预设控制台</title><style>
:root{--paper:#fcfbf8;--ink:#282521;--muted:#68635c;--rule:#dfd9cf;--link:#39547c;--card:#f6f3ec;--strong:#20201c}
@media(prefers-color-scheme:dark){:root{--paper:#1a1917;--ink:#e6e2da;--muted:#a8a196;--rule:#35322d;--link:#9cb6e2;--card:#232220;--strong:#f2efe8}}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.7 system-ui,"Microsoft YaHei",sans-serif}
main{max-width:960px;margin:auto;padding:26px 30px 80px}h1{font-family:"Songti SC","Noto Serif CJK SC","SimSun",serif;font-size:clamp(24px,4vw,34px);line-height:1.25;margin:0 0 6px;color:var(--strong)}
h2{font-size:1.15rem;margin:34px 0 12px;padding-bottom:6px;border-bottom:1px solid var(--rule)}
h3{font-size:1.02rem;margin:0 0 4px}h3 svg{width:18px;height:18px;vertical-align:-3px;margin-right:6px}
.muted{color:var(--muted);font-size:.86rem;margin:0}
.note{background:var(--card);border-left:2px solid var(--link);padding:9px 13px;margin:14px 0;font-size:.88rem;color:var(--muted)}
.grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(232px,1fr))}
.card{background:var(--card);border-radius:10px;padding:13px 14px}
.card dl{margin:8px 0 0;display:grid;grid-template-columns:auto 1fr;gap:3px 10px;font-size:.85rem}
dt{color:var(--muted)}dd{margin:0;overflow-wrap:anywhere}
.chip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--rule);border-radius:999px;padding:1px 9px;margin:2px 4px 2px 0;font-size:.82rem}
.chip svg{width:14px;height:14px}
.field{margin:9px 0 0}.field b{display:block;font-size:.8rem;color:var(--muted);font-weight:600;margin-bottom:2px}
.field p{margin:0;font-size:.9rem}
table{border-collapse:collapse;width:100%;font-size:.84rem;margin-top:6px}th,td{text-align:left;padding:3px 8px 3px 0;border-top:1px solid var(--rule);vertical-align:top}
th{color:var(--muted);font-weight:600;border-top:0}
.swatch{display:inline-block;width:13px;height:13px;border-radius:3px;vertical-align:-2px;margin-right:5px;border:1px solid var(--rule)}
.badge{font-size:.75rem;border-radius:5px;padding:1px 7px;background:var(--link);color:var(--paper)}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.84rem;margin:6px 0 0}
</style><main id="app"></main><script id="registry" type="application/json">__REGISTRY__</script><script>
const R=JSON.parse(document.getElementById('registry').textContent);
const TONE={blue:"#39547c",green:"#5f7346",amber:"#a8752f",violet:"#6146c4"};
const el=(tag,attrs,html)=>{const n=document.createElement(tag);for(const k in attrs||{})n.setAttribute(k,attrs[k]);if(html!=null)n.innerHTML=html;return n;};
const icon=(b)=>`<svg viewBox="0 0 20 20" fill="none" stroke="${TONE[b.tone]||'currentColor'}" stroke-width="1.7" aria-hidden="true"><path d="${b.icon}"/></svg>`;
const chip=(name)=>{const b=R.blocks[name];return `<span class="chip">${b?icon(b):''}${b?b.label:name}</span>`;};
const app=document.getElementById('app');
app.append(el('h1',null,'预设控制台'),
  el('p',{class:'muted'},`${R.file} · ${Object.keys(R.presets).length} 个预设 · ${Object.keys(R.blocks).length} 种语义块 · schema ${R.schema}`),
  el('p',{class:'note'},'只读视图。改 presets/study.json（内容）、study-prompts.json（提示词）或 study-sampling.json（采样）后刷新；用 <code>study preset validate</code> 校验。'));
app.append(el('h2',null,'语义块目录'));
const g=el('div',{class:'grid'});
for(const [name,b] of Object.entries(R.blocks)){
  const used=Object.entries(R.presets).filter(([,p])=>(p.blocks||[]).includes(name)).map(([k])=>k);
  g.append(el('div',{class:'card'},`<h3>${icon(b)}${b.label}</h3><p class="muted">${name}</p><dl>`
    +`<dt>结构</dt><dd>${b.shape}</dd><dt>配色</dt><dd><span class="swatch" style="background:${TONE[b.tone]}"></span>${b.tone}</dd>`
    +`<dt>用于</dt><dd>${used.length?used.join('、'):'未启用'}</dd></dl>`));
}
app.append(g);
app.append(el('h2',null,'内容预设'));
for(const [name,p] of Object.entries(R.presets)){
  const card=el('div',{class:'card'});
  card.style.marginBottom='12px';
  card.append(el('h3',null,`${p.label} <span class="muted">${name}</span> ${p.decide?'<span class="badge">待 Agent 判定</span>':''}`));
  card.append(el('p',{class:'muted'},p.guide));
  const s=p.sampling||{};
  card.append(el('dl',null,`<dt>采样</dt><dd>每 ${s.sample} 秒一帧候选 · 关键帧 ${s.frames} 张 · OCR ${s.ocr?'开':'关'}</dd>`));
  if(p.decide){
    card.append(el('p',{class:'field'},'<b>内容风格</b>取证时不预设；Agent 读证据后从上面的预设里选一个再写提纲。'));
  }else{
    card.append(el('div',{class:'field'},`<b>章节标签</b>${p.sections.map(x=>`<span class="chip">${x}</span>`).join('')}`));
    card.append(el('div',{class:'field'},`<b>允许的语义块</b>${p.blocks.map(chip).join('')}`));
    card.append(el('div',{class:'field'},`<b>取证提示词</b><p>${p.prompts.evidence}</p>`));
    card.append(el('div',{class:'field'},`<b>写作提示词</b><p>${p.prompts.brief}</p>`));
    if(p.engines&&Object.keys(p.engines).length){
      const rows=Object.entries(p.engines).map(([e,o])=>`<tr><th>${e}</th><td>${Object.entries(o).map(([k,v])=>`${k}=${v}`).join(' · ')}</td></tr>`).join('');
      card.append(el('div',{class:'field'},`<b>上游引擎参数</b><table>${rows}</table>`));
    }
    if(p.editorial){
      const e=p.editorial;
      card.append(el('div',{class:'field'},`<b>图解版式</b><p>${e.tag} · ${e.focus} · ${e.body}</p>`
        +`<p><span class="swatch" style="background:${e.ink}"></span>${e.ink} <span class="swatch" style="background:${e.accent}"></span>${e.accent}</p>`));
    }
  }
  app.append(card);
}
app.append(el('p',{class:'muted'},'本页面不修改任何文件。'));
</script>"""


def page(data=None):
    data=data or load()
    payload={"schema":data["schema"],"file":str(FILE.name),"blocks":data["blocks"],"presets":data["presets"]}
    return PAGE.replace("__REGISTRY__",json.dumps(payload,ensure_ascii=False).replace("<","\\u003c"))


def serve(port):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path not in ("/","/index.html"):
                self.send_error(404);return
            try:
                body=page().encode("utf8")
            except (ValueError,OSError) as exc:
                body=("<!doctype html><meta charset=utf-8><title>预设控制台</title>"
                      f"<p>预设文件无法读取：{exc}</p>").encode("utf8")
            self.send_response(200)
            self.send_header("Content-Type","text/html; charset=utf-8")
            self.send_header("Content-Length",str(len(body)))
            self.send_header("Cache-Control","no-store")
            self.end_headers()
            self.wfile.write(body)
        def log_message(self,*args):
            return
    server=ThreadingHTTPServer(("127.0.0.1",port),Handler)
    print(f"preset console on http://127.0.0.1:{port}/ (read-only, refresh to reload)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


def run(action,name=None,out=None,port=None):
    if action=="validate":
        load()
        prompt_packs()
        sampling_profiles()
        workflow_prompts()
        overview_prompt("practical")
        auto_routing_prompt()
        print("preset registry ok")
        return 0
    if action=="catalog":
        print(json.dumps({"sampling":sampling_profiles(),"prompts":prompt_packs(),"workflow":workflow_prompts(),
                          "overview":{k:overview_prompt(k) for k in ("practical","theory","case","blender","fallback")},
                          "auto_routing":auto_routing_prompt()},ensure_ascii=False,indent=2))
        return 0
    if action=="list":
        for key,p in presets().items():
            style="待 Agent 判定" if p.get("decide") else "、".join(p["blocks"])
            print(f"{key:10} {p['label']}  ·  {style}")
        return 0
    if action=="show":
        if not name:raise ValueError("show needs a preset name")
        choices={**sampling_profiles(),**prompt_packs(),**blocks(),**presets()}
        if name not in choices:raise ValueError("no such preset or block: "+name)
        print(json.dumps(choices[name],ensure_ascii=False,indent=2))
        return 0
    if port:
        return serve(port)
    if not out:
        raise ValueError("console needs --out or --serve")
    out=Path(out)
    if out.exists():raise ValueError("choose a new console output path")
    out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(page(),encoding="utf8")
    print(f"preset console · {out}")
    return 0

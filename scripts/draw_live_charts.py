"""SVG charts, interaction, and decorative entry motion for standalone ticket HTML."""
from datetime import date
from html import escape
from bili_live_layout import (COLORS,HEAT,UNKNOWN,OFFSET,CAL_X,CAL_Y,CAL_W,CAL_H,LENS_X,LENS_Y,LENS_R,heat,lens_data)

STYLE='''<style>
.live-stage{position:relative}.live-stage svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.live [role=button]{pointer-events:auto;cursor:pointer;outline:none;transition:opacity .2s,fill .19s,stroke-width .2s,filter .2s}
.live .day-cell:hover,.live .day-cell:focus-visible,.live .day-cell.on{stroke:#182f75;stroke-width:3}
.live .day-cell.outside{opacity:.18}
.live .arc:hover,.live .arc:focus-visible,.live .arc.on{stroke-width:37}
.live .arc.dim{opacity:.24}
.live .arc,.live .day-cell{animation:mark-in .55s cubic-bezier(.16,.85,.3,1) backwards}
.live .pulse{animation:paper-tap .3s ease-out both}
.live .live-controls{background:var(--paper);margin:0 5.8% 16px;padding:11px 14px 12px;border:1px solid #d9c9ab;border-radius:0 0 12px 12px}
.live .toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px}.live .toolbar label{font-size:14px}
.live .tag-tabs{display:flex;gap:6px;flex-wrap:wrap}
.live .tag-tabs button{border-left:5px solid var(--chip)}
.live output{margin-bottom:0;background:#e9efff}
@keyframes mark-in{from{opacity:0}to{opacity:1}}
@keyframes paper-tap{0%{transform:translateY(3px);opacity:.62}100%{transform:translateY(0);opacity:1}}
@media(prefers-reduced-motion:reduce){.live .arc,.live .day-cell,.live .pulse{animation:none}.live [role=button]{transition:none}}
</style>'''

def svg_for(kind,height,data):
    if kind=="live-calendar":
        days=data["by_date"]
        offset=date.fromisoformat(data["period"]["start"]).weekday()
        maxv=max([x["records"] or 0 for x in days]+[1])
        nodes=[]
        for i,item in enumerate(days):
            col,row=divmod(i+offset,7);x=CAL_X+col*CAL_W;y=OFFSET+CAL_Y+row*CAL_H
            label=item["date"]+" · "+("未知" if item["records"] is None else str(item["records"])+" 条留痕")
            nodes.append(f'<rect class="day-cell" x="{x}" y="{y}" width="{CAL_W-4}" height="{CAL_H-4}" rx="4" fill="{heat(item["records"],maxv)}" data-i="{i}" tabindex="0" role="button" aria-pressed="false" aria-label="{label}"><title>{label}</title></rect>')
    else:
        total=data["partitions"]["labeled_videos"]
        vals=lens_data([(v["label"],v["videos"]) for v in data["partitions"]["top"]],total)
        y=OFFSET+LENS_Y;r=LENS_R-15;x=LENS_X
        nodes=[f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff7e5" stroke="#e9dcc4" stroke-width="30"/>'];cursor=0
        for i,(label,n) in enumerate(vals):
            part=n/total*100
            name=escape(f"{label} · {n} 部 · {part:.1f}%",quote=True)
            gap=min(part*.23,.86)
            nodes.append(f'<circle class="arc" cx="{x}" cy="{y}" r="{r}" pathLength="100" transform="rotate(-90 {x} {y})" fill="none" stroke="{COLORS[i]}" stroke-width="30" stroke-dasharray="{part-gap:.5f} {100-part+gap:.5f}" stroke-dashoffset="{-cursor-gap/2:.5f}" data-i="{i}" tabindex="0" role="button" aria-pressed="false" aria-label="{name}"><title>{name}</title></circle>')
            cursor+=part
        nodes.append(f'<text class="lens-number" x="{x}" y="{y-1}" fill="#293557" text-anchor="middle" font-weight="750" font-size="43">{total}</text><text class="lens-label" x="{x}" y="{y+29}" fill="#566789" text-anchor="middle" font-size="15">带分区的独立视频</text>')
    return f'<svg viewBox="0 0 1100 {height}" aria-label="可交互图表">'+"".join(nodes)+"</svg>"

def controls(kind,data):
    if kind=="live-calendar":
        months=sorted({d["date"][:7] for d in data["by_date"]})
        options='<option value="">全部月份</option>'+''.join(f'<option value="{m}">{int(m[5:])} 月</option>' for m in months)
        body=f'''<div class="toolbar"><label>着色 <select class="live-metric"><option value="records">历史留痕</option><option value="unique">独立视频</option></select></label><label>聚焦 <select class="live-month">{options}</select></label></div><output aria-live="polite">直接点卷轴上的日期格，看当天的留痕、独立视频和官方分区。</output>'''
    else:
        vals=lens_data([(v["label"],v["videos"]) for v in data["partitions"]["top"]],data["partitions"]["labeled_videos"])
        buttons=''.join(f'<button type="button" style="--chip:{COLORS[i]}" data-i="{i}" aria-pressed="false">{escape(label)}</button>' for i,(label,n) in enumerate(vals))
        body=f'<div class="tag-tabs">{buttons}</div><output aria-live="polite">点镜头内的分区色块，或点下方名称，查看这类内容出现过几天。</output>'
    return f'<div class="live-controls">{body}<noscript>当前预览禁用了脚本。请下载 HTML 后用本地浏览器打开；静态成品请查看 PNG。</noscript></div>'

SCRIPT=f'''<script>
"use strict";
{{
const p=JSON.parse(document.querySelector("#report-data").textContent), days=p.by_date;
const palette={HEAT!r}, unknown={UNKNOWN!r};
const fmt=n=>n===null?"未知":String(n);
const paint=(v,max)=>v===null?unknown:v===0?palette[0]:palette[Math.min(4,1+Math.floor(4*(v-1)/Math.max(1,max-1)))];
for(const panel of document.querySelectorAll("[data-live]")){{
 const kind=panel.dataset.live, out=panel.querySelector("output");
 const buttonNodes=Array.from(panel.querySelectorAll("[data-i]"));
 function readout(s){{out.textContent=s;out.classList.remove("pulse");void out.offsetWidth;out.classList.add("pulse")}}
 function activate(node,fn){{
  node.addEventListener("click",fn);
  if(node.namespaceURI==="http://www.w3.org/2000/svg")node.addEventListener("keydown",e=>{{if(e.key==="Enter"||e.key===" "){{e.preventDefault();fn()}}}});
 }}
 if(kind==="live-calendar"){{
  const metric=panel.querySelector(".live-metric"), month=panel.querySelector(".live-month");
  let selected=null;
  function describe(){{if(selected===null)return;
   const d=days[selected], tags=Object.entries(d.tagged_records).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+" "+v+" 条");
   readout(d.date+" · 留痕 "+fmt(d.records)+" · 独立视频 "+fmt(d.unique)+" · "+(tags.join("、")||"无可核实分区"));
  }}
  function update(){{
   const allowed=d=>!month.value||d.date.startsWith(month.value);
   const max=Math.max(1,...days.filter(allowed).map(d=>d[metric.value]||0));
   if(selected!==null&&!allowed(days[selected])){{selected=null;readout("已切换月份。点击高亮的日期格。")}}
   for(const n of buttonNodes){{
    const i=+n.dataset.i,d=days[i], shown=allowed(d), label=d.date+" · "+fmt(d[metric.value])+(metric.value==="unique"?" 部独立视频":" 条留痕");
    n.setAttribute("fill",paint(d[metric.value],max));n.setAttribute("aria-label",label);
    n.querySelector("title").textContent=label;
    n.classList.toggle("outside",!shown);n.classList.toggle("on",selected===i);
    n.setAttribute("aria-pressed",selected===i?"true":"false");n.setAttribute("tabindex",shown?"0":"-1");
   }}
  }}
  for(const n of buttonNodes)activate(n,()=>{{if(n.classList.contains("outside"))return;selected=+n.dataset.i;update();describe()}});
  for(const el of [metric,month])el.addEventListener("change",()=>{{update();describe()}});
 }}else{{
  const vals=p.partitions.top.map(v=>[v.label,v.videos]), total=p.partitions.labeled_videos;
  const rest=total-vals.reduce((t,v)=>t+v[1],0);if(rest>0)vals.push(["其他分区",rest]);
  for(const n of buttonNodes)activate(n,()=>{{
   const i=+n.dataset.i, [name,count]=vals[i], percent=count/total*100;
   for(const m of buttonNodes){{const yes=+m.dataset.i===i;m.classList.toggle("on",yes);m.classList.toggle("dim",!yes);m.setAttribute("aria-pressed",yes?"true":"false")}}
   panel.querySelector(".lens-number").textContent=String(count);panel.querySelector(".lens-label").textContent=percent.toFixed(1)+"% · 独立视频";
   if(i>=p.partitions.top.length){{readout(name+" · "+count+" 部独立视频 · 为分区合并项");return}}
   const matches=days.filter(d=>Object.hasOwn(d.tagged_records,name));
   readout(name+" · "+count+" 部独立视频 · "+matches.length+" 天出现，最近："+matches.slice(-6).map(d=>d.date.slice(5)).join("、"));
  }});
 }}
}}
}}
</script>'''

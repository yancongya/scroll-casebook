"""Web companion: same ticket scene, section-by-section, plus HTML controls in place."""
from base64 import b64encode
from html import escape
from io import BytesIO
import json
from PIL import Image
import draw_live_charts as live

STYLE='''<style>
:root{--ink:#293557;--blue:#2454cf;--paper:#fff9eb;--pink:#ae3b6c;--sky:#e8f0ff}
*{box-sizing:border-box}body{margin:0;background:var(--sky);color:var(--ink);font-family:system-ui,"Microsoft YaHei",sans-serif}
main{max-width:1100px;margin:auto;box-shadow:0 0 80px #c7d8fa;background:var(--sky)}
section,header,footer{display:block;margin:0}.sheet{width:100%;height:auto;display:block}
.ribbon{display:flex;gap:12px;justify-content:flex-end;margin:-8px 5.8% 10px;position:relative}
.actions{margin:0 5.8% 14px;border:1px dashed #c6a8b7;border-radius:13px;background:var(--paper)}
summary{cursor:pointer;padding:10px 15px;font-weight:700;color:var(--pink);font-size:clamp(12px,2vw,17px)}
summary:hover{background:#f8ebf3}summary:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid #a3bdf1}
.content{padding:0 15px 14px}.fields{display:flex;flex-wrap:wrap;gap:8px 13px}
input,select,button{font:inherit;color:var(--ink)}input,select{border:1px solid #b9caef;border-radius:8px;background:#f8fbff;padding:5px}
.chooser{margin-top:12px;max-height:300px;overflow:auto;border-radius:9px}
.data-table{width:100%;border-collapse:collapse;font-size:clamp(12px,2vw,16px)}.data-table th,.data-table td{border-bottom:1px solid #e5d9c2;text-align:left;padding:7px;vertical-align:top}
.data-table th{position:sticky;top:0;background:#e1eaff}.data-table th button{padding:2px 5px;background:transparent;font-weight:700}
.data-table tbody tr:nth-child(even){background:#fff4d9}.data-table tbody tr:focus-within{background:#f2e6ff}
button{border:0;padding:6px 9px;background:#dce8ff;border-radius:7px;cursor:pointer}button[aria-pressed=true]{background:#3055b1;color:#fff}
output{display:block;margin:10px 0;padding:10px 13px;background:#ede8ff;border-left:4px solid #7361ac}
footer a{display:block;text-align:center;padding:6px 10px 16px;color:#284ca9;text-underline-offset:3px}
.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media(max-width:540px){.fields{font-size:13px}.content{padding:0 8px 10px}.chooser button{font-size:12px}}
</style>'''
SCRIPT='''<script>
"use strict";
const info=JSON.parse(document.querySelector("#report-data").textContent);
const days=info.by_date, show=x=>x===null?"未知":String(x), ops=info.operations;
const tags=Array.from(new Set(days.flatMap(d=>Object.keys(d.tagged_records)))).sort();
for(const panel of document.querySelectorAll("[data-widget]")){
 const name=panel.dataset.widget, out=panel.querySelector("output");
 if(name==="dates"){
  const from=panel.querySelector(".from"), to=panel.querySelector(".to"), metric=panel.querySelector(".metric"), menu=panel.querySelector("tbody"), filter=panel.querySelector(".filter");
  from.value=days[0]?.date||"";to.value=days.at(-1)?.date||"";
  for(const tag of tags){const o=document.createElement("option");o.value=tag;o.textContent=tag;filter.append(o);}
  let order="date",descending=false;
  function update(){
   menu.replaceChildren();const wanted=filter.value;
   const picked=days.filter(d=>d.date>=(from.value||"")&&d.date<=(to.value||"9999")&&(!wanted||Object.hasOwn(d.tagged_records,wanted)));
   const value=d=>wanted?d.tagged_records[wanted]:d[metric.value];
   picked.sort((a,b)=>{
    if(order==="date")return (descending?-1:1)*a.date.localeCompare(b.date);
    const x=value(a),y=value(b);if(x===null||y===null)return x===y?0:x===null?1:-1;
    return (descending?-1:1)*(x-y)||a.date.localeCompare(b.date);
   });
   out.textContent=picked.length?picked.length+" 天 · 点表头排序，点日期展开该日明细。":"此筛选条件没有匹配日期。";
   for(const d of picked){
    const row=document.createElement("tr"), when=document.createElement("td"), b=document.createElement("button");
    b.type="button";b.textContent=d.date;b.setAttribute("aria-label","查看 "+d.date+" 的明细");
    b.addEventListener("click",()=>{
     const areas=Object.entries(d.tagged_records).sort((a,b)=>b[1]-a[1]).map(([k,n])=>k+" "+n+" 条").join("、");
     out.textContent=d.date+" · 留痕 "+show(d.records)+" · 日内独立视频 "+show(d.unique)+" · "+(areas||"无可核实分区");
    });
    when.append(b);row.append(when);
    for(const v of [show(value(d)),Object.entries(d.tagged_records).map(([k,n])=>k+" "+n).join(" / ")||"—"]){
     const td=document.createElement("td");td.textContent=v;row.append(td);
    }menu.append(row);
   }
  }
  for(const x of [from,to,metric,filter])x.addEventListener("change",()=>{metric.disabled=!!filter.value;update()});
  for(const b of panel.querySelectorAll("th button"))b.addEventListener("click",()=>{
   const old=order;order=b.dataset.sort;descending=old===order?!descending:order==="metric";
   for(const th of panel.querySelectorAll("th"))th.removeAttribute("aria-sort");
   b.parentElement.setAttribute("aria-sort",descending?"descending":"ascending");update();
  });
  update();
 }else if(name==="tags"){
  const select=panel.querySelector("select"), menu=panel.querySelector("tbody");
  for(const tag of tags){const o=document.createElement("option");o.value=tag;o.textContent=tag;select.append(o);}
  const describe=()=>{
   menu.replaceChildren();
   if(!tags.length){out.textContent="本期没有可核实的官方分区。";return;}
   const subset=days.filter(d=>Object.hasOwn(d.tagged_records,select.value)).sort((a,b)=>b.tagged_records[select.value]-a.tagged_records[select.value]);
   const n=subset.reduce((N,d)=>N+d.tagged_records[select.value],0);
   out.textContent=select.value+" · "+subset.length+" 天有留痕 · "+n+" 条历史记录";
   for(const r of subset){const tr=document.createElement("tr");for(const v of [r.date,r.tagged_records[select.value]]){const td=document.createElement("td");td.textContent=v;tr.append(td);}menu.append(tr);}
  };select.addEventListener("change",describe);describe();
 }else if(name==="operations"){
  const g=(x,k)=>x?show(x[k]):"未知";
  const verbs={favorites:["新收藏","取消收藏"],queue:["新加入","移出"],likes:["新点赞","取消点赞"]};
  out.textContent=(ops.changes||[]).map(x=>{
   const v=verbs[x.kind], bits=[];
   if(x.added)bits.push(v[0]+" "+x.added+" 部");
   if(x.removed)bits.push(v[1]+" "+x.removed+" 部");
   return x.label+"："+bits.join("、");
  }).join("；")||"暂无可核实的清单差异，不能当作零操作。";

 }else{
  const s=info.summary;
  out.textContent="留痕 "+s.records+" 条 · "+s.unique+" 部独立视频 · "+s.revisits+" 条重复留痕 · "+s.active_days+" 天有记录（不是播放次数）。";
 }
}
</script>'''
WIDGETS={
 "dates":('翻日期 · 查看每天的留痕和分区','''<div class="fields"><label>开始 <input class="from" type="date"></label><label>结束 <input class="to" type="date"></label><label>显示 <select class="metric"><option value="records">历史留痕</option><option value="unique">日内独立视频</option></select></label><label>分区 <select class="filter"><option value="">所有分区</option></select></label></div><div class="chooser"><table class="data-table"><thead><tr><th><button type="button" data-sort="date">日期 ↕</button></th><th><button type="button" data-sort="metric">计数 ↕</button></th><th>可核实分区</th></tr></thead><tbody></tbody></table></div>'''),
 "tags":('翻分区 · 看这个分区出现过几天','<label>选择分区 <select></select></label><div class="chooser"><table class="data-table"><thead><tr><th>有留痕的日期</th><th>该分区留痕</th></tr></thead><tbody></tbody></table></div>'),
 "operations":('核对片单 · 查看操作统计','<p>期间新增且期末仍在列表，不能还原操作日志。</p>'),
 "achievements":('核对成就 · 查看实际计数单位','<p>只比较同一视频的同一分 P。进度差不是实际观看时间；没有可比快照时不显示分钟数。</p>'),
}

def page_from_sections(data,png,regions):
    who=data["account_profile"]; snippets=[]
    title="B 站"+data["period"]["name"]+"度手账"
    image=Image.open(png)
    try:
        for i,(y,name,kind) in enumerate(regions):
            tail=regions[i+1][0] if i+1<len(regions) else image.height
            if tail<=y:continue
            with BytesIO() as fp:
                image.crop((0,y,image.width,tail)).save(fp,format="PNG",optimize=True)
                src="data:image/png;base64,"+b64encode(fp.getvalue()).decode("ascii")
            tag={"hero":"header","footer":"footer"}.get(kind,"section")
            alt=name
            if kind=="hero":
                stats="；".join(label+str(who.get(k) if who.get(k) is not None else "未取得") for label,k in
                    (("视频投稿：","published_videos"),("粉丝：","followers")))
                alt="；".join(v for v in [title,who.get("name"),who.get("bio"),stats] if v)
            box=f'<{tag} aria-label="{escape(name,quote=True)}"><img class="sheet" src="{src}" width="{image.width}" height="{tail-y}" alt="{escape(alt,quote=True)}"'+(' loading="lazy"' if i else '')+'>'
            if kind in {"live-calendar","live-lens"}:
                box=f'<section class="live" data-live="{kind}" aria-label="{escape(name,quote=True)}"><div class="live-stage"><img class="sheet" src="{src}" width="{image.width}" height="{tail-y}" alt="{escape(alt,quote=True)}">'+live.svg_for(kind,tail-y,data)+'</div>'+live.controls(kind,data)
            if kind in WIDGETS:
                label,fields=WIDGETS[kind]
                box+=f'<details class="actions" data-widget="{kind}"><summary>{label}</summary><div class="content">{fields}<output aria-live="polite"></output></div></details>'
            if kind=="footer":
                box+=f'<a href="{escape(data["repository"]["url"],quote=True)}">打开 GitHub 项目仓库</a>'
            snippets.append(box+f'</{tag}>')
    finally:image.close()
    payload=json.dumps(data,ensure_ascii=False).replace("<","\\u003c").replace(">","\\u003e").replace("&","\\u0026")
    return '''<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">'''+f"<title>{title}</title>"+STYLE+live.STYLE+f"<main><h1 class='visually-hidden'>{title}</h1>"+"".join(snippets)+f'</main><script id="report-data" type="application/json">{payload}</script>'+SCRIPT+live.SCRIPT+"</html>"

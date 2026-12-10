"""Optional, provenance-labeled chapter visuals. No HTML or scripts come from JSON."""
from html import escape
from pathlib import Path
import re

KINDS={"diagram":"原理示意","generated":"AI 辅助插画","render":"Blender 实渲对照"}
LEAF=re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,60}\.(?:png|jpe?g)")
COLORS=("#f2bf9d","#955879","#30233d","#fffbff")


def normalize_visuals(rows):
    if not isinstance(rows,list) or len(rows)>3:
        raise ValueError("a chapter may contain at most 3 auxiliary visuals")
    out=[]
    for v in rows:
        if not isinstance(v,dict) or v.get("type") not in ("image","threshold"):
            raise ValueError("unknown chapter visual type")
        label=v.get("caption")
        if not isinstance(label,str) or not 1<=len(label.strip())<=160 or any(ord(c)<32 for c in label):
            raise ValueError("chapter visual needs a short caption")
        if v["type"]=="image":
            if set(v)!={"type","origin","file","caption"} or v.get("origin") not in KINDS or not isinstance(v.get("file"),str) or not LEAF.fullmatch(v["file"]):
                raise ValueError("auxiliary images require a local PNG/JPG basename and declared provenance")
        elif set(v)!={"type","caption"}:
            raise ValueError("interactive visual takes no custom code or inline HTML")
        out.append(dict(v))
    return out


def local_visual(authored_dir, name):
    root=Path(authored_dir).resolve()/"visuals"
    src=root/name
    if (not LEAF.fullmatch(name) or root.is_symlink() or src.is_symlink() or not src.is_file() or
            not src.resolve().is_relative_to(root.resolve()) or src.stat().st_size>10_000_000):
        raise ValueError("invalid auxiliary image")
    return src


def stage_draft_visuals(draft, source, work):
    """Freeze supplied figures with the draft, so resuming does not depend on its original path."""
    from hashlib import sha256
    import tempfile
    for c in draft.get("chapters",[]):
        if "visuals" not in c:continue
        rows=normalize_visuals(c["visuals"])
        for v in rows:
            if v["type"]!="image":continue
            try:
                path=local_visual(source,v["file"])
            except ValueError:
                # A partial revision may reference one of the assets just staged from its parent draft.
                path=local_visual(work,v["file"])
            payload=path.read_bytes()
            root=work/"visuals"
            if root.is_symlink():raise ValueError("unsafe staged visual directory")
            root.mkdir(exist_ok=True)
            name="visual-"+sha256(payload).hexdigest()[:40]+path.suffix.lower()
            dest=root/name
            if dest.is_symlink():raise ValueError("unsafe staged visual file")
            if not dest.is_file() or dest.read_bytes()!=payload:
                with tempfile.NamedTemporaryFile(dir=root,delete=False) as f:
                    staging=Path(f.name)
                    f.write(payload);f.flush()
                # Close the handle before replace so Windows can move the file.
                try:
                    staging.replace(dest)
                finally:
                    staging.unlink(missing_ok=True)
            v["file"]=name
        c["visuals"]=rows


def export_visual(v, authored_dir, out, chapter, number):
    from PIL import Image
    rel=f"visuals/{chapter}-{number}.png"
    target=out/rel;target.parent.mkdir(exist_ok=True)
    if v["type"]=="threshold":
        static_threshold(target)
    else:
        src=local_visual(authored_dir,v["file"])
        with Image.open(src) as im:
            if im.format not in ("JPEG","PNG") or im.width*im.height>10_000_000:
                raise ValueError("auxiliary image must be a bounded PNG/JPEG")
            safe=im.convert("RGB")
            safe.thumbnail((1000,900))
            safe.save(target,optimize=True)
    return {**{k:val for k,val in v.items() if k!="file"},"image":rel}


def badge(v):
    return "原理模拟（非原片、非实渲）" if v["type"]=="threshold" else KINDS[v["origin"]]


def static_threshold(path):
    from PIL import Image,ImageDraw
    from .study_longimage import font
    img=Image.new("RGB",(960,336),"#f5f0e8"); d=ImageDraw.Draw(img)
    d.text((24,15),"只改一个阈值：脸部边界平移，眼白到点才切换",font=font(28,True),fill="#292437")
    light,shadow,ink,white=COLORS
    for n,v in enumerate((22,50,78)):
        x=40+n*310
        d.rounded_rectangle((x,75,x+265,298),radius=14,fill="#fffdf9")
        box=(x+61,98,x+203,240)
        circ=Image.new("L",(143,143));ImageDraw.Draw(circ).ellipse((0,0,142,142),fill=255)
        face=Image.new("RGB",(143,143),shadow)
        ImageDraw.Draw(face).rectangle((0,0,round(142*v/100),142),fill=light)
        img.paste(face,box[:2],circ)
        for X in (x+89,x+145):
            d.ellipse((X,152,X+29,174),fill=white if v>=58 else "#b48ebc",outline=ink,width=2)
            d.ellipse((X+11,156,X+18,170),fill=ink)
        d.text((x+132,278),f"{v/100:.2f}  ·  "+("眼白亮" if v>=58 else "眼白暗"),font=font(21),fill="#4c4057",anchor="mm")
    img.save(path,optimize=True)


def html(v, web):
    label=escape(badge(v)); cap=escape(v["caption"])
    fig=f'<figure class="study-visual"><img loading="lazy" alt="{cap}" src="{web(v["image"])}"><figcaption><b>{label}</b> · {cap}</figcaption></figure>'
    if v["type"]!="threshold":
        return fig
    # Standard range input remains keyboard accessible; image is the fallback and print version.
    return (
        f'<div class="threshold-visual" data-threshold-demo><div class="threshold-static">{fig}</div>'
        '<div class="threshold-ui" hidden>'
        f'<p class="visual-kicker">{label}</p><h4>{cap}</h4>'
        '<div class="threshold-stage" aria-hidden="true"><div class="threshold-face">'
        '<i class="threshold-eye"></i><i class="threshold-eye"></i></div></div>'
        '<label>共用阈值 <output aria-live="polite">0.50 · 眼白暗</output>'
        '<input type="range" min="0" max="100" value="50" aria-label="共用阈值"></label>'
        '<button type="button" class="threshold-play">播放一次对照</button>'
        '<p class="threshold-hint">把滑块拖过 0.58：皮肤阴影随阈值移动，两个眼白只在临界点一起切换。</p>'
        '</div></div>'
    )


STYLE="""<style>
.study-visual,.threshold-visual{margin:1.3rem 0}
.study-visual img{display:block;width:100%;height:auto;border-radius:10px}
.study-visual figcaption{font-size:.9rem;margin:.45rem 0;color:#655971}
.threshold-ui{padding:clamp(14px,4vw,28px);background:#f5f0e8;border:1px solid #e6dce7;border-radius:14px;color:#292437}
.visual-kicker{color:#775269;font-size:.8rem;margin:0}
.threshold-ui h4{margin:.25rem 0 .6rem;font-size:1.15rem}
.threshold-stage{display:grid;place-items:center;background:#211e2d;border-radius:10px;min-height:170px;margin-bottom:.8rem}
.threshold-face{width:140px;aspect-ratio:1;border-radius:50%;display:flex;align-items:center;justify-content:center;gap:12px;background:linear-gradient(90deg,#f2bf9d var(--threshold,50%),#955879 var(--threshold,50%))}
.threshold-eye{width:34px;height:24px;border-radius:50%;display:grid;place-items:center;border:2px solid #30233d;background:#b48ebc}
.threshold-eye::after{content:'';width:9px;height:15px;border-radius:50%;background:#30233d}
.threshold-face[data-lit=true] .threshold-eye{background:#fffbff}
.threshold-ui label{display:grid;grid-template-columns:auto 1fr;gap:.4rem 1rem;align-items:center}
.threshold-ui input{grid-column:1/-1;width:100%;accent-color:#76516d}
.threshold-ui output{text-align:right;font-variant-numeric:tabular-nums}
.threshold-play{margin-top:.65rem}
.threshold-hint{font-size:.86rem;line-height:1.6;margin:.55rem 0 0}
@media print{.threshold-ui{display:none!important}.threshold-static{display:block!important}}
</style>"""
SCRIPT="""<script>
for(const box of document.querySelectorAll('[data-threshold-demo]')){
  const ui=box.querySelector('.threshold-ui'), input=ui.querySelector('input'),
        face=ui.querySelector('.threshold-face'), out=ui.querySelector('output');
  const sync=()=>{const v=input.valueAsNumber, lit=v>=58;
    face.style.setProperty('--threshold',v+'%');face.dataset.lit=String(lit);
    out.textContent=(v/100).toFixed(2)+' · '+(lit?'眼白亮':'眼白暗');};
  const play=ui.querySelector('.threshold-play');let animation=0;
  input.addEventListener('input',()=>{cancelAnimationFrame(animation);play.disabled=false;sync();});
  play.addEventListener('click',()=>{
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){input.value=input.valueAsNumber>=58?'22':'78';sync();return;}
    play.disabled=true;input.value='22';sync();
    let start=0;
    const tick=(ms)=>{if(!start)start=ms;const step=Math.min(1,(ms-start)/1600);
      input.value=String(Math.round(22+56*step));sync();
      if(step<1)animation=requestAnimationFrame(tick);else play.disabled=false;};
    animation=requestAnimationFrame(tick);
  });sync();
  box.querySelector('.threshold-static').hidden=true;ui.hidden=false;
}
</script>"""

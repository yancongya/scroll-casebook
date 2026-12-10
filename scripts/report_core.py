"""Read-only report contract: no authentication, network, rendering, or sending."""
import datetime as dt, json, re, statistics
from collections import Counter
from pathlib import Path
from bili_narrative import DEFAULT_KEYWORDS, enrich, fallback
from bili_timeline import chart_timeline
from bili_daily_view import day_evidence
from bili_checkin import assemble
from bili_periods import compile_period
from bili_period_extra import build_extra
from bili_account_card import account

VERSION="bili-report/v1"
REGISTRY={}
def metric(key,label,unit):
    def wrap(fn):
        if key in REGISTRY: raise ValueError(f"duplicate dimension: {key}")
        REGISTRY[key]=(label,unit,fn)
        return fn
    return wrap
@metric("records","历史记录","条")
def records(x): return len(x["rows"])
@metric("creators","涉及 UP 主","位")
def creators(x): return len({r["author"] for r in x["rows"] if r.get("author")})
@metric("active_days","有记录的天数","天")
def active_days(x): return len(x["by_date"])
@metric("tag_coverage","有分区标签","条")
def tag_coverage(x):return sum(x["tags"].values())
@metric("latest_queue","待看快照总数","条")
def latest_queue(x):return x["queue"]
@metric("max_progress","最远保存进度","秒")
def max_progress(x):
    return max((m["site_progress"] for m in x["meta"]
                if type(m.get("site_progress")) is int and 0<=m["site_progress"]<86400), default=None)
@metric("queue_change","待看净变化","条")
def queue_change(x):
    return None if x["queue"] is None or x["previous"] is None else x["queue"]-x["previous"]

def load_profile(path=None):
    p=Path(path) if path else Path(__file__).with_name("profile.json")
    spec=json.loads(p.read_text())
    assert spec["schema"]==VERSION, "profile schema mismatch"
    for section in ("palette","metrics","narrative","agent_brief"):
        if section not in spec:raise ValueError(f"profile missing {section}")
    if len(set(spec["metrics"]))!=len(spec["metrics"]):raise ValueError("duplicate metric ids")
    for key in spec["metrics"]:
        if key not in REGISTRY:raise ValueError(f"unknown dimension: {key}")
    if "keyword_patterns" in spec:
        rules=spec["keyword_patterns"]
        if not isinstance(rules,dict) or len(rules)>64:
            raise ValueError("keyword_patterns must have at most 64 title rules")
        for term,pattern in rules.items():
            if not 0<len(term)<=25 or not isinstance(pattern,str) or not 0<len(pattern)<=160:
                raise ValueError("invalid keyword rule")
            try:re.compile(pattern)
            except re.error as exc:raise ValueError("invalid keyword pattern") from exc
    for key,val in spec["palette"].items():
        if not re.fullmatch(r"#[0-9a-fA-F]{6}",val):raise ValueError(f"invalid palette color: {key}")
    return spec

def natural_window(mode, as_of):
    day=dt.datetime.fromisoformat(as_of).date()
    if mode=="日":start=day;end=day+dt.timedelta(days=1)
    elif mode=="周":start=day-dt.timedelta(days=day.weekday());end=start+dt.timedelta(days=7)
    else:
        if mode not in {"月","季","年"}:raise ValueError(f"unknown time scale: {mode}")
        size={"月":1,"季":3,"年":12}[mode]
        month=(day.month-1)//size*size+1
        start=day.replace(month=month,day=1)
        end=dt.date(day.year+(month+size-1)//12,(month+size-1)%12+1,1)
    return start,end

def build(report, meta, profile, period, on=None):
    start,end=natural_window(period,on or report["as_of"])
    limit=dt.datetime.fromisoformat(report["as_of"])
    uniq={}
    for row in report["items"]:
        try:
            t=dt.datetime.fromisoformat(row["viewed_at"]).astimezone(limit.tzinfo)
        except (KeyError,TypeError,ValueError):continue
        if start<=t.date()<end and t<=limit:
            uniq[(row.get("bvid") or row.get("title"),t.isoformat())]=row
    rows=list(uniq.values()); times=[dt.datetime.fromisoformat(row["viewed_at"]).astimezone(limit.tzinfo) for row in rows]
    dates=Counter(str(t.date()) for t in times)
    slots=Counter((str(t.date()),t.hour//4) for t in times)
    pairs={(r.get("bvid"),r.get("viewed_at")) for r in rows}
    m=[x for x in meta if (x.get("bvid"),x.get("viewed_at")) in pairs]
    m=list({(x.get("bvid"),x.get("viewed_at")):x for x in m}.values())
    tags=Counter(x["site_tag"] for x in m if x.get("site_tag"))
    authors=Counter(r["author"] for r in rows if r.get("author"))
    capture=report.get("queue")
    previous=report.get("previous_queue") if report.get("validated_start_snapshot") else None
    facts={"rows":rows,"meta":m,"by_date":dates,"tags":tags,"queue":capture,"previous":previous}
    dims=[]
    for metric_id in profile["metrics"]:
        label,unit,calc=REGISTRY[metric_id];value=calc(facts)
        dims.append({"id":metric_id,"label":label,"value":value,"unit":unit,"status":"available" if value is not None else "unavailable"})
    peak=slots.most_common(1)[0] if slots else None
    top_tag=tags.most_common(1)[0] if tags else None
    top_up=authors.most_common(1)[0] if authors else None
    top_video={}
    titles={(r.get("bvid"),r.get("viewed_at")):str(r.get("title") or "")[:66] for r in rows}
    for m0 in m:
        q=m0.get("site_progress")
        if type(q) is int and 0<=q<86400 and q>top_video.get("seconds",-1):
            top_video={"seconds":q,"bvid":m0.get("bvid"),"title":titles.get((m0.get("bvid"),m0.get("viewed_at")))}
    examples=[]
    for (day,bin0),n in slots.most_common(3):
        titles=[str(r.get("title",""))[:66] for r,t in zip(rows,times) if (str(t.date()),t.hour//4)==(day,bin0)][:2]
        examples.append({"date":day,"hour":bin0*4,"count":n,"title_examples":titles})
    lengths=[n for n in (report.get("watch_later_duration_samples") or []) if type(n) is int and 0<n<=86400]
    bins=[sum(f(n) for n in lengths) for f in (lambda n:n<180,lambda n:180<=n<600,lambda n:600<=n<1200,lambda n:n>=1200)]
    structure={"buckets":bins,"median":round(statistics.median(lengths)),"durations":len(lengths)} if lengths else None
    span=report.get("coverage") or "未验证覆盖"
    charts=chart_timeline(period,start,end,limit,times,report)
    return {"schema":VERSION,"synthetic":report.get("synthetic") is True,"account_profile":account(report.get("account_profile")),"period":period,"start":str(start),"end_exclusive":str(end),
            "source_as_of":report["as_of"],"coverage":span,
            "source_status":{k:report.get("sources",{}).get(k) for k in ("view_history","profile","following","activity")},
            "progress_delta":report.get("progress_delta") or {"state":"needs_baseline","positive_seconds":None,"advanced_videos":None,"days_compared":0,"comparable_parts":0,"completed_markers":None},"days_with_records":sorted(dates),
            "dimensions":dims,"daily_focus":day_evidence(rows,times,report,m) if period=="日" else None,
            "daily_checkin":assemble(report,rows,limit,start) if period=="日" else None,"watch_later_structure":structure,"charts":charts,"period_extra":build_extra(period,start,end,limit,rows,times,m,report),"period_story":compile_period(period,rows,times,m,charts,report) if period!="日" else None,"agent_evidence":{
                **enrich(rows,times,authors,tags,report,profile.get("keyword_patterns",DEFAULT_KEYWORDS),period),
                "count":len(rows),"creator_count":len(authors),"tags":tags.most_common(8),
                "top_tags_labelled":sum(tags.values()),"top_creators":authors.most_common(5),
                "top_up":top_up,"top_tag":top_tag,"peak":peak,"examples":examples,
                "farthest_saved_progress":top_video,"queue_change_available":capture is not None and previous is not None},
            "render":{"palette":profile["palette"],"narrative":profile["narrative"],"agent_brief":profile["agent_brief"]}}

def lines(model, context=None):
    e=model["agent_evidence"]
    peak=e["peak"]
    when=(f"{peak[0][0][5:]} {peak[0][1]*4:02d}:00–{peak[0][1]*4+4:02d}:00 有 {peak[1]} 条"
          if peak else "未取得可比较时段")
    tag=e["top_tag"]
    main_tag=f"{tag[0]}（{tag[1]}／{e['top_tags_labelled']} 条带标签记录）" if tag else "未取得平台标签"
    values={"peak":when,"top_tag":main_tag,"count":e["count"],"creators":e["creator_count"],"keywords":"待分析",
            "watch_focus":"见下方分区和观看数据",
            "action_note":"缺期初快照，无法回推收藏和待看的增减"}
    if "date_focus" in e:values.update(fallback(e))
    values.update(context or {})
    return [(block["label"],block["template"].format_map(values)) for block in model["render"]["narrative"]]

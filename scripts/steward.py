#!/usr/bin/env python3
from __future__ import annotations
import argparse,collections,datetime as dt,hashlib,html,io,json,os,platform,re,shutil,stat,subprocess,sys,tarfile,tempfile,urllib.parse,urllib.request,zipfile
from pathlib import Path
from report_core import build,load_profile,lines

VERSION="0.2.0"
RELEASES={
 ("linux","x86_64"):("linux-x86_64.tar.gz","7a89d4f70de127ddaab32ee30d38b02c09f92851756d531d37140bcca94486ac"),
 ("linux","arm64"):("linux-aarch64.tar.gz","acc1b699013c1a7f88b5d5f442d9d629cabb9b05071e8b8c30252ce1121b0d6e"),
 ("darwin","x86_64"):("macos-x86_64.tar.gz","df5d02ce8b2275991ee918ec751a875dd469f08d80a6e79cbf32588fe98c7357"),
 ("darwin","arm64"):("macos-aarch64.tar.gz","0cba4207b316868afe0025f2e57d316296da2ee34b814b41c3f555ce326f57df"),
 ("windows","x86_64"):("windows-x86_64.zip","f8b31c5f63963dfec93e4e71184b8f312c688a5ffe13d988e9fe52222b035617"),
}
GITHUB="https://github.com/azazo1/bili-cli/releases/download"
SNAP="media-steward/snapshot-v1"
class Stop(Exception):pass
def machine():
 return platform.system().lower(),{"amd64":"x86_64","aarch64":"arm64"}.get(platform.machine().lower(),platform.machine().lower())
def own(path):
 path.mkdir(parents=True,exist_ok=True,mode=0o700)
 if not path.is_dir():raise Stop("private directory unavailable")
 if os.name=="posix":
  os.chmod(path,0o700)
 return path
def able(b):
 return b.is_file() and os.access(b,os.X_OK)
def archive_binary(data,exe,zipped):
 if zipped:
  with zipfile.ZipFile(io.BytesIO(data)) as a:
   members=[x for x in a.infolist() if x.filename in {exe,"./"+exe} and not x.is_dir() and not stat.S_ISLNK(x.external_attr>>16)]
   if len(members)!=1 or not 0<members[0].file_size<=48*1024*1024:raise Stop("unexpected release member")
   return a.read(members[0])
 with tarfile.open(fileobj=io.BytesIO(data),mode="r:gz") as a:
  members=[x for x in a.getmembers() if x.name in {exe,"./"+exe} and x.isfile() and not (x.issym() or x.islnk())]
  if len(members)!=1 or not 0<members[0].size<=48*1024*1024:raise Stop("unexpected release member")
  return a.extractfile(members[0]).read()
class Bili:
 def __init__(self,state,binary=None,auth_home=None):
  self.state=state
  self.exe="bili.exe" if os.name=="nt" else "bili"
  self.bin=binary or state/"bin"/self.exe
  self.home=auth_home or state/"account"
  self.external_home=auth_home is not None
 def account_home(self):
  if not self.external_home:return own(self.home)
  if not self.home.is_dir():raise Stop("explicit account home is unavailable")
  if os.name=="posix" and self.home.stat().st_mode & 0o077:raise Stop("explicit account home is not private")
  return self.home
 def env(self):
  home=str(self.home)
  # Never fall through into the person's unrelated browser or home profile.
  return {**os.environ,"HOME":home,"XDG_CONFIG_HOME":home,"USERPROFILE":home,"APPDATA":home,"LOCALAPPDATA":home}
 def install(self):
  if able(self.bin):return self.bin
  release=RELEASES.get(machine())
  if not release:raise Stop("no pinned release for this runtime; supply a trusted binary explicitly")
  tail,check=release; name=f"bilibili-cli-{VERSION}-{tail}"
  if not re.fullmatch(r"[0-9a-f]{64}",check):raise Stop("missing full release checksum")
  req=urllib.request.Request(f"{GITHUB}/v{VERSION}/{name}",headers={"User-Agent":"media-steward/0.1"})
  try:
   with urllib.request.urlopen(req,timeout=25) as q:
    final=urllib.parse.urlsplit(q.geturl())
    if final.scheme!="https" or not final.hostname or not (final.hostname=="github.com" or final.hostname.endswith(".githubusercontent.com")):
     raise Stop("unexpected release redirect")
    buf=q.read(48*1024*1024+1)
  except OSError:raise Stop("could not download the official release") from None
  if len(buf)>48*1024*1024 or hashlib.sha256(buf).hexdigest()!=check:raise Stop("release SHA-256 mismatch")
  binary=archive_binary(buf,self.exe,tail.endswith(".zip"))
  own(self.bin.parent)
  with tempfile.NamedTemporaryFile(dir=self.bin.parent,delete=False) as f:
   tmp=Path(f.name);f.write(binary)
  try:
   tmp.chmod(0o700);tmp.replace(self.bin)
  finally:
   tmp.unlink(missing_ok=True)
  return self.bin
 def process(self,args,timeout):
  if not able(self.bin):raise Stop("CLI not installed; run setup or pass a trusted --binary")
  self.account_home()
  return subprocess.run([str(self.bin.resolve()),*args],env=self.env(),capture_output=True,text=True,timeout=timeout,encoding="utf-8",errors="replace")
 def query(self,args,timeout=23):
  try:
   p=self.process([*args,"--json"],timeout);d=json.loads(p.stdout)
  except (ValueError,OSError,subprocess.TimeoutExpired):
   raise Stop("platform read failed or returned an unexpected response") from None
  if p.returncode or not d.get("ok"):
   err=d.get("error")
   code=err.get("code") if isinstance(err,dict) else None
   allowed={"not_authenticated","rate_limited","network_error","permission_denied","risk_control"}
   raise Stop(code if isinstance(code,str) and code in allowed else "platform rejected the read")
  return d.get("data")
 def login(self):
  if not able(self.bin):raise Stop("run setup before login")
  self.account_home()
  # Do not read or print the saved authentication file.
  try:
   p=subprocess.run([str(self.bin.resolve()),"me","login"],env=self.env(),timeout=205)
  except subprocess.TimeoutExpired:raise Stop("QR login timed out") from None
  if p.returncode:raise Stop("login did not complete")
  self.query(["me","status"])
 def snapshot(self,limit):
  issues={};values={}
  commands={"view_history":["me","history","--max",str(limit)],"favorite_folders":["me","fav"],"watch_later":["video","watch-later"]}
  for key,args in commands.items():
   try:values[key]=self.query(args)
   except Stop as e:issues[key]=str(e)
  if not values:raise Stop("no account source could be read; check login or platform availability")
  items=[]
  for x in (values.get("view_history") or {}).get("items",[]):
   if not isinstance(x,dict):continue
   items.append({k:x[k] for k in ("bvid","viewed_at","title","author") if k in x})
  meta=[{k:x[k] for k in ("bvid","viewed_at","site_tag","site_progress","site_duration") if k in x}
        for x in (values.get("view_history") or {}).get("items",[]) if isinstance(x,dict)]
  later=values.get("watch_later") or {}
  queue=later.get("count")
  return {"schema":SNAP,"source":"bilibili","as_of":dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).isoformat(timespec="minutes"),
   "coverage":"最新历史页和当前快照；不代表完整周期","items":items,"meta":meta,
   "queue":queue if isinstance(queue,int) else None,
   "queue_sample_count":len(later.get("items") or []) if "watch_later" in values else None,
   "folder_counts":[{"title":i.get("title",""),"count":i.get("media_count")} for i in (values.get("favorite_folders") or []) if isinstance(i,dict)] if "favorite_folders" in values else None,
   "sources":{x:{"state":"sample" if x in values else "unavailable","reason":issues.get(x)} for x in commands}}
 def video(self,value):
  x=value.strip()
  if "://" in x:
   u=urllib.parse.urlsplit(x)
   if u.scheme not in {"https","http"} or u.hostname not in {"bilibili.com","www.bilibili.com","m.bilibili.com"}:
    raise Stop("only canonical Bilibili video links are accepted")
   m=re.fullmatch(r"/video/(BV[0-9A-Za-z]{10})/?",u.path)
   if not m:raise Stop("expected a Bilibili /video/BV… URL")
   x=m.group(1)
  if not re.fullmatch(r"BV[0-9A-Za-z]{10}",x):raise Stop("expected a valid BV id")
  data=self.query(["video",x])
  if not isinstance(data,dict):raise Stop("video details unavailable")
  safe=("id","bvid","title","description","desc","owner","author","upper","published_at","duration","duration_seconds","tname","video","info")
  def fields(z):
   return {k:v for k,v in z.items() if k in safe and (isinstance(v,(str,int,bool)) or k in {"owner","upper","author","video","info"} and isinstance(v,dict))}
  out=fields(data)
  for k,v in list(out.items()):
   if isinstance(v,dict):
    if k in {"owner","author","upper"}:out[k]={m:v[m] for m in ("name","uname","id","mid") if m in v and isinstance(v[m],(str,int))}
    else:out[k]={m:u for m,u in fields(v).items() if isinstance(u,(str,int,bool))}
  return out
PLATFORMS={"bilibili":Bili}

def write_json(obj,path):
 text=json.dumps(obj,ensure_ascii=False,indent=2)
 if path:
  path.parent.mkdir(parents=True,exist_ok=True)
  fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
  with os.fdopen(fd,"w",encoding="utf-8") as f:f.write(text+"\n")
 else:print(text)
def read(name):
 return json.loads(name.read_text(encoding="utf-8"))
def emit_report(inp,profile,period,on=None):
 if inp.get("schema")!=SNAP:raise Stop("unknown snapshot schema")
 report=build(inp,inp.get("meta",[]),profile,period,on)
 report["sources"]=inp.get("sources",{})
 report["draft_narrative"]=[{"label":label,"text":s} for label,s in lines(report)]
 return report
def main():
 p=argparse.ArgumentParser(description="Read-only media reporting skill")
 p.add_argument("--platform",choices=sorted(PLATFORMS),default="bilibili")
 p.add_argument("--state",type=Path,default=Path(os.environ.get("BILIBILI_SKILL_STATE",os.environ.get("MEDIA_STEWARD_STATE",Path.home()/".bilibili-skill"))))
 p.add_argument("--binary",type=Path,help="Explicit trusted Bilibili CLI")
 p.add_argument("--auth-home",type=Path,help="Explicit existing isolated account home; never copies credentials")
 sub=p.add_subparsers(dest="cmd",required=True)
 d=sub.add_parser("doctor");d.add_argument("--check-login",action="store_true")
 s=sub.add_parser("setup");s.add_argument("--login",action="store_true")
 sub.add_parser("login")
 s=sub.add_parser("snapshot");s.add_argument("--limit",type=int,default=24,choices=range(1,31),metavar="1..30");s.add_argument("--out",type=Path,required=True)
 x=sub.add_parser("video");x.add_argument("url");x.add_argument("--out",type=Path)
 r=sub.add_parser("report");r.add_argument("snapshot",type=Path);r.add_argument("--period",choices=list("日周月季年"),default="日");r.add_argument("--on",help="ISO date inside a past natural period; uses snapshot as_of for data cutoff");r.add_argument("--profile",type=Path);r.add_argument("--editorial",type=Path,help="Optional date-bound Agent copy for daily report");r.add_argument("--out",type=Path,required=True)
 q=sub.add_parser("account-profile",help="Read signed-in profile into a private JSON file");q.add_argument("--out",type=Path,required=True)
 b=sub.add_parser("bundle",help="Generate Markdown, JSON metadata, ticket PNG and interactive HTML in one run")
 b.add_argument("snapshot",type=Path);b.add_argument("--period",choices=list("日周月季年"),default="日")
 b.add_argument("--on");b.add_argument("--profile",type=Path);b.add_argument("--out-dir",type=Path,required=True)
 b.add_argument("--cover-art",type=Path,help="Optional local PNG/JPEG cover for ticket layout")
 b.add_argument("--avatar",type=Path,help="Optional local avatar; existing Dot avatar used only for real reports")
 b.add_argument("--account-profile",type=Path,help="Optional private profile JSON from account-profile")
 g=sub.add_parser("render");g.add_argument("model",type=Path);g.add_argument("--out",type=Path,required=True);g.add_argument("--template",choices=("auto","pixel","ticket","scrapbook","classic"),default="auto");g.add_argument("--avatar",type=Path,help="Optional local PNG/JPEG avatar");g.add_argument("--cover-art",type=Path,help="Local PNG/JPEG cover art for the ticket PNG");g.add_argument("--display-name",help="Optional local avatar label");g.add_argument("--account-profile",type=Path,help="Optional private account metadata")
 a=p.parse_args()
 try:
  os.umask(0o077)
  if a.cmd=="bundle":
   from bili_account_card import account
   from export_report_bundle import write_bundle
   m=emit_report(read(a.snapshot),load_profile(a.profile),a.period,a.on)
   if a.account_profile:m["account_profile"]=account(read(a.account_profile))
   assets=Path(__file__).resolve().parents[1]/"assets"
   cover=assets/"bili-ticket-cover.png";avatar=assets/"bili-ticket-avatar.png"
   write_bundle(m,a.out_dir,a.cover_art or (cover if cover.is_file() else None),
       a.avatar or (avatar if avatar.is_file() and not m.get("synthetic") else None))
   return
  if a.cmd=="report":
   model=emit_report(read(a.snapshot),load_profile(a.profile),a.period,a.on)
   if a.editorial:
    if a.period!="日":raise Stop("editorial copy applies only to the daily report")
    from bili_editorial import editorial_copy
    model["daily_editorial"]=editorial_copy(model,read(a.editorial))
   write_json(model,a.out);return
  if a.cmd=="render":
   model=read(a.model)
   if a.account_profile:
    from bili_account_card import account
    model["account_profile"]=account(read(a.account_profile))
   if a.template=="auto":
    a.template="ticket" if a.out.suffix.lower()==".png" else "scrapbook"
   if a.template=="pixel":
    from draw_pixel_day import pixel_png
    assets=Path(__file__).resolve().parents[1]/"assets"
    avatar=assets/"bili-ticket-avatar.png"
    label=a.display_name
    if label is None and (saved:=assets/"bili-ticket-avatar-name.txt").is_file():
     with saved.open(encoding="utf-8") as fp: label=fp.read(40).strip()
    pixel_png(model,a.out,a.avatar or (avatar if avatar.is_file() else None),label)
   elif a.template=="ticket" and a.out.suffix.lower()==".png" and "charts" in model:
    from draw_ticket import render_ticket
    assets=Path(__file__).resolve().parents[1]/"assets"
    def local(file):
     candidate=assets/file
     return candidate if candidate.is_file() else None
    label=a.display_name
    if label is None and not model.get("synthetic") and (saved:=local("bili-ticket-avatar-name.txt")):
     with saved.open(encoding="utf-8") as fp: label=fp.read(40).strip()
    render_ticket(model,a.out,a.cover_art or local("bili-ticket-cover.png"),
                  a.avatar or (local("bili-ticket-avatar.png") if not model.get("synthetic") else None),label)
   elif a.template in ("ticket","scrapbook") and "charts" in model:
    if a.cover_art or a.display_name:raise Stop("cover artwork and display-name are only supported by the ticket PNG template")
    from draw_scrapbook import render_scrapbook
    render_scrapbook(model,a.out,a.avatar)
   else:
    if a.avatar:raise Stop("avatar is only available for the scrapbook template with a new report model")
    from draw_report import render
    render(model,a.out)
   return
  adapter=PLATFORMS[a.platform]
  b=adapter(a.state.expanduser().resolve(),a.binary,a.auth_home)
  if a.cmd=="doctor":
   status={"platform":"bilibili","cli_available":able(b.bin),"pinned_package":machine() in RELEASES,"authorized":None}
   if a.check_login and status["cli_available"]:
    try:b.query(["me","status"]); status["authorized"]=True
    except Stop:status["authorized"]=None;status["authorization_verified"]=False
   write_json(status,None)
  elif a.cmd=="setup":
   b.install()
   if a.login:b.login()
   write_json({"platform":"bilibili","installed":True,"login_verified":True if a.login else None},None)
  elif a.cmd=="login":b.login();write_json({"platform":"bilibili","login_verified":True},None)
  elif a.cmd=="account-profile":
   from bili_account_card import read_current
   write_json(read_current(b.query,dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).isoformat(timespec="minutes"),Stop),a.out)
  elif a.cmd=="snapshot":write_json(b.snapshot(a.limit),a.out)
  elif a.cmd=="video":write_json(b.video(a.url),a.out)
 except (Stop,OSError,ValueError) as e:
  p.exit(1,str(e)+"\n")
if __name__=="__main__":main()

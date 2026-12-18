#!/usr/bin/env python3
"""Read-only GitHub daily collector. Live data never falls back to fixtures."""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
from html.parser import HTMLParser
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

SCHEMA = "scroll.github-daily.live/v1"
TZ = dt.timezone(dt.timedelta(hours=8), "Asia/Shanghai")
STATUSES = {"ok", "partial", "unavailable", "not_applicable"}
REPO = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")
ROOT = Path(__file__).resolve().parents[1]
SOURCE_NAMES = ("account", "events", "notifications", "prs", "issue_changes", "repo_activity",
                "workflows", "deployments", "releases", "radar", "trending", "picks")


def timestamp(value):
    if not value:
        return None
    return dt.datetime.fromisoformat(value.replace("Z", "+00:00"))


def iso(value):
    return value.isoformat()


def utc(value):
    return value.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def now():
    return dt.datetime.now(TZ)


def window(date):
    day = dt.date.fromisoformat(date)
    start = dt.datetime.combine(day, dt.time.min, TZ)
    return start, start + dt.timedelta(days=1)


def url(repo):
    return "https://github.com/" + repo


def valid_repo(name):
    if not REPO.fullmatch(name):
        raise ValueError("repository must be OWNER/REPO")
    return name


class GitHubError(RuntimeError):
    pass


class GitHub:
    """Only GET REST requests and a fixed read-only GraphQL query."""
    def __init__(self, executable="gh"):
        self.executable = executable
        self.deadline = time.monotonic() + 750

    def _run(self, args):
        remaining=self.deadline-time.monotonic()
        if remaining<=0:
            raise GitHubError("collection time budget exhausted")
        try:
            proc = subprocess.run([self.executable, "api", "--hostname", "github.com", *args], capture_output=True,
                                  encoding="utf-8", errors="replace", timeout=min(45,remaining),
                                  env={**os.environ, "GH_PROMPT_DISABLED": "1"})
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise GitHubError(type(exc).__name__) from None
        if proc.returncode:
            # Never persist raw stderr; it can contain private names or URLs.
            match = re.search(r"HTTP (\d{3})", proc.stderr)
            raise GitHubError("HTTP " + match.group(1) if match else "gh request failed")
        try:
            return json.loads(proc.stdout)
        except ValueError:
            raise GitHubError("invalid JSON response") from None

    def get(self, path, **params):
        path += ("?" + urllib.parse.urlencode(params)) if params else ""
        return self._run(["--method", "GET", path])

    def viewer(self, start, end):
        query = """query($from:DateTime!, $to:DateTime!){
          viewer {login name avatarUrl url followers{totalCount} following{totalCount}
            starredRepositories{totalCount} repositories(ownerAffiliations:OWNER){totalCount}
            contributionsCollection(from:$from,to:$to){
              restrictedContributionsCount contributionCalendar{totalContributions weeks{contributionDays{
                date contributionCount contributionLevel color}}}}}}"""
        payload = self._run(["graphql", "-f", "query=" + query,
                             "-f", "from=" + utc(start), "-f", "to=" + utc(end)])
        if payload.get("errors") or not payload.get("data", {}).get("viewer"):
            raise GitHubError("GraphQL viewer unavailable")
        return payload["data"]["viewer"]

    def pull_review(self, repo, number):
        owner, name = valid_repo(repo).split("/")
        query = """query($owner:String!,$name:String!,$number:Int!){
          repository(owner:$owner,name:$name){pullRequest(number:$number){
            reviewDecision mergeStateStatus commits(last:1){nodes{commit{statusCheckRollup{state}}}}
          }}}"""
        payload = self._run(["graphql", "-f", "query="+query, "-f", "owner="+owner,
                             "-f", "name="+name, "-F", "number="+str(number)])
        if payload.get("errors"):
            raise GitHubError("PR review status unavailable")
        pr = (payload.get("data",{}).get("repository") or {}).get("pullRequest")
        if not isinstance(pr,dict):
            raise GitHubError("PR review details not visible")
        nodes=(pr.get("commits") or {}).get("nodes") or []
        checks=((nodes[0].get("commit") or {}).get("statusCheckRollup") or {}).get("state") if nodes else None
        return {"review_decision":pr.get("reviewDecision"),"merge_state":pr.get("mergeStateStatus"),
                "checks_state":checks}


def pages(api, endpoint, *, cap=3, rows_key=None, **params):
    rows = []
    incomplete = False
    for page in range(1, cap+1):
        obj = api.get(endpoint, per_page=100, page=page, **params)
        batch = obj.get(rows_key, []) if rows_key else obj
        if not isinstance(batch, list):
            raise GitHubError("unexpected page type")
        if isinstance(obj, dict):
            incomplete |= bool(obj.get("incomplete_results"))
        rows.extend(batch)
        if len(batch) < 100:
            return rows, not incomplete
    return rows, False


def in_window(value, start, end):
    parsed = timestamp(value)
    return parsed is not None and start <= parsed < end


def source(status, scope, complete=False, error=None):
    return {"status": status, "scope": scope, "complete": bool(complete),
            "captured_at": iso(now()), "error": error}


def health_status(records):
    if not records:
        return "not_applicable", False
    values = [r["status"] for r in records]
    if all(s == "ok" for s in values):
        return "ok", True
    if all(s == "unavailable" for s in values):
        return "unavailable", False
    return "partial", False


def normalize_event(item):
    repo = (item.get("repo") or {}).get("name")
    payload = item.get("payload") or {}
    if not repo or not REPO.fullmatch(repo) or not item.get("id") or not item.get("created_at"):
        return None
    head = payload.get("head")
    return {"id": str(item["id"]), "type": item.get("type", "Unknown"), "repo": repo,
            "occurred_at": item["created_at"], "url": url(repo)+("/commit/"+head if head else ""),
            "ref": payload.get("ref"), "head": head, "before": payload.get("before"),
            "public": item.get("public")}


def normalize_pr(item, detail=None):
    detail = detail or {}
    href = item.get("html_url") or ""
    repo = (item.get("repository_url") or "").split("/repos/")[-1]
    if not REPO.fullmatch(repo) and href.startswith("https://github.com/"):
        repo = "/".join(href.split("/")[3:5])
    return {"repo": repo, "number": item.get("number"), "title": item.get("title"), "url": href,
            "created_at": item.get("created_at"), "updated_at": item.get("updated_at"),
            "draft": detail.get("draft", item.get("draft")), "state": item.get("state"),
            "mergeable": detail.get("mergeable"), "merge_state": detail.get("mergeable_state"),
            "review_decision": None, "checks_state": None,
            "checks_url": href+"/checks" if href else None,
            "detail_status": "ok" if detail else "unavailable"}


def repo_record(repo, obj):
    return {"repo": repo, "url": obj.get("html_url", url(repo)), "description": obj.get("description"),
            "language": obj.get("language"), "stars": obj.get("stargazers_count"),
            "forks": obj.get("forks_count"), "pushed_at": obj.get("pushed_at"),
            "archived": obj.get("archived"), "private": obj.get("private")}


TRENDING_URL = "https://github.com/trending?since=daily"
TRENDING_LIMIT = 50
TOPIC_WORKFLOWS = {
    "after-effects": "AE 插件、脚本和动画制作工作流",
    "blender": "Blender 建模、节点和动画工作流",
    "agent-skills": "Agent Skills 自动化和任务流水线",
    "motion-design": "动态图形与动画制作工作流",
    "developer-tools": "开发、测试和发布工具链",
}


class TrendingParser(HTMLParser):
    """Keep the official article order; API stars must never reorder the board."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_article=False
        self.in_heading=False
        self.current=None
        self.body=[]
        self.rows=[]

    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if tag=="article" and "Box-row" in (attrs.get("class") or "").split():
            self.in_article=True
            self.current=None
            self.body=[]
        if self.in_article and tag=="h2":
            self.in_heading=True
        if self.in_article and self.in_heading and tag=="a":
            href=attrs.get("href") or ""
            candidate=href.lstrip("/")
            if href.startswith("/") and REPO.fullmatch(candidate) and self.current is None:
                self.current=candidate

    def handle_data(self,data):
        if self.in_article:
            self.body.append(data)

    def handle_endtag(self,tag):
        if tag=="h2":
            self.in_heading=False
        if tag=="article" and self.in_article:
            if self.current:
                m=re.search(r"([0-9,]+)\s+stars?\s+today\b"," ".join(self.body),re.I)
                self.rows.append((self.current,int(m.group(1).replace(",","")) if m else None))
            self.in_article=False
            self.in_heading=False


def parse_trending(html):
    parser=TrendingParser()
    parser.feed(html)
    names=[name.casefold() for name,_ in parser.rows]
    if not names or len(names)!=len(set(names)):
        raise GitHubError("official Trending board absent or ambiguous")
    return parser.rows


FEED_SCOPE = "authenticated GitHub REST received_events: observed events from followed users/watched repositories, not the algorithmic Home feed or complete account coverage"
FEED_PAGE_CAP = 3
FEED_HIGHLIGHT_LIMIT = 8


def collect_feed(api, login, date):
    start,end=window(date)
    captured=now()
    capture_start=dt.datetime.combine(captured.date(),dt.time.min,TZ)
    overlap=capture_start==start
    endpoint="users/"+login+"/received_events"
    evidence="https://api.github.com/"+endpoint
    coverage={"pages_read":0,"visible_records":0,"unique_records":0,"api_page_complete":False,
              "page_cap":FEED_PAGE_CAP,"record_cap":FEED_PAGE_CAP*100,"edition_status":"unavailable",
              "capture_day_status":"not_applicable" if overlap else "unavailable","ignored_noise":0,"outside_window":0,
              "observed_meaningful":0,"observed_engagement":0,
              "latency_note":"GitHub REST events can be delayed 30 seconds to six hours; at most 300 events in the past 30 days"}
    feed={"source_url":evidence,"scope":FEED_SCOPE,"captured_at":iso(captured),"status":"unavailable","complete":False,
          "coverage":coverage,"events":[],"edition_events":[],"capture_day_events":[],"highlights":[],"engagement":[]}
    rows=[]
    for page in range(1,FEED_PAGE_CAP+1):
        try:
            # Do not read /feeds (which may expose private feed token URLs).
            batch=api.get(endpoint,per_page=100,page=page)
            if not isinstance(batch,list):raise GitHubError("received event response not a list")
        except (GitHubError,ValueError,TypeError,OSError):
            break
        coverage["pages_read"]+=1
        rows.extend(batch[:100])
        if len(batch)<100:
            coverage["api_page_complete"]=True
            break
    coverage["visible_records"]=len(rows)
    if not coverage["pages_read"]:
        return feed
    edition_status="ok" if coverage["api_page_complete"] and captured>=end+dt.timedelta(hours=6) and captured-start<=dt.timedelta(days=30) else "partial"
    coverage["edition_status"]=edition_status
    # Even successful pagination is not a claim that the live capture-day feed is complete.
    coverage["capture_day_status"]="not_applicable" if overlap else "partial"
    feed["status"]="partial"
    seen=set()
    normalized=[]
    detail_paths={}
    def subject(value):
        if not isinstance(value,str):return None
        return " ".join(value.split())[:200] or None
    def positive_number(value):
        if isinstance(value,int) and not isinstance(value,bool) and value>0:return value
        if isinstance(value,str) and value.isdecimal() and int(value)>0:return int(value)
        return None
    for row in rows:
        try:
            event_id=str(row.get("id") or "")
            if not event_id or event_id in seen:
                continue
            seen.add(event_id)
            stamp=row.get("created_at")
            ts=timestamp(stamp)
            if ts is None or ts>captured:
                coverage["outside_window"]+=1
                continue
            if start<=ts<end:period="edition"
            elif not overlap and capture_start<=ts<=captured:period="capture_day"
            else:
                coverage["outside_window"]+=1
                continue
            repo=(row.get("repo") or {}).get("name")
            actor=(row.get("actor") or {}).get("login")
            if not repo or not REPO.fullmatch(repo) or not actor:
                coverage["ignored_noise"]+=1
                continue
            typ=row.get("type")
            payload=row.get("payload") or {}
            action=payload.get("action")
            isbot=actor.casefold().endswith("[bot]") or actor.casefold() in {"dependabot","github-actions","renovate"}
            kind=None;title=None;href=url(repo);detail=None;sha=None;number=None;title_source="unavailable"
            if typ=="WatchEvent" and action in {None,"started"} and not isbot:
                kind="star";action="starred"
            elif typ=="ForkEvent" and not isbot:
                kind="fork";action="forked"
            elif typ=="PullRequestEvent" and action in {"opened","reopened","closed","ready_for_review"}:
                pr=payload.get("pull_request") or {}
                number=positive_number(payload.get("number") or pr.get("number"))
                if not number:
                    coverage["ignored_noise"]+=1;continue
                kind="pr";href=url(repo)+"/pull/"+str(number);title=subject(pr.get("title") or payload.get("title"))
                if action=="closed" and pr.get("merged") is True:action="merged"
                if isbot and action not in {"merged","closed"}:
                    coverage["ignored_noise"]+=1;continue
                detail="repos/"+repo+"/pulls/"+str(number)
            elif typ=="IssuesEvent" and action in {"opened","reopened","closed"} and not isbot:
                issue=payload.get("issue") or {}
                number=positive_number(issue.get("number") or payload.get("number"))
                if not number:
                    coverage["ignored_noise"]+=1;continue
                kind="issue";href=url(repo)+"/issues/"+str(number);title=subject(issue.get("title") or payload.get("title"))
                detail="repos/"+repo+"/issues/"+str(number)
            elif typ=="ReleaseEvent" and action in {"published","released","prereleased"}:
                release=payload.get("release") or {}
                if release.get("draft") is True:
                    coverage["ignored_noise"]+=1;continue
                kind="release";title=subject(release.get("name") or release.get("tag_name") or payload.get("title"))
                tag=release.get("tag_name")
                href=url(repo)+("/releases/tag/"+urllib.parse.quote(str(tag),safe="") if tag else "/releases")
                release_id=positive_number(release.get("id") or payload.get("release_id"))
                if release_id:detail="repos/"+repo+"/releases/"+str(release_id)
            elif typ=="PushEvent":
                kind="push";action="pushed";sha=payload.get("head");ref=payload.get("ref")
                commits=payload.get("commits") or []
                commit=next((c for c in reversed(commits) if c.get("sha")==sha),None)
                if commit:title=subject((commit.get("message") or "").splitlines()[0] if commit.get("message") else None)
                title=title or subject(payload.get("title"))
                if isinstance(sha,str) and re.fullmatch(r"[0-9a-fA-F]{7,64}",sha) and set(sha)!={"0"}:
                    href=url(repo)+"/commit/"+sha;detail="repos/"+repo+"/commits/"+sha
                else:
                    href=url(repo)+"/activity"
                if not title and ref:
                    title=subject(ref);title_source="ref"
            elif typ=="CreateEvent" and payload.get("ref_type")=="tag" and not isbot:
                tag=payload.get("ref")
                if tag:
                    kind="tag";action="created";title=subject(tag);href=url(repo)+"/tree/"+urllib.parse.quote(str(tag),safe="")
            # Bot labels, assignment churn, watch noise, routine review/comments and unknown events
            # are intentionally not promoted to headline GitHub activity.
            if not kind:
                coverage["ignored_noise"]+=1;continue
            if title and title_source=="unavailable":title_source="payload"
            event={"id":event_id,"kind":kind,"event_type":typ,"actor":actor,"repo":repo,"action":action,
                   "title":title,"occurred_at":stamp,"url":href,"period":period,"evidence_url":evidence,
                   "title_source":title_source,"sha":sha,"number":number}
            normalized.append(event)
            if detail:detail_paths[event_id]=detail
        except (ValueError,TypeError,KeyError,AttributeError):
            coverage["ignored_noise"]+=1
    coverage["unique_records"]=len(seen)
    normalized.sort(key=lambda item:timestamp(item["occurred_at"]),reverse=True)
    highlights=[];highlight_repos=set();engagement={}
    for event in normalized:
        key=event["repo"].casefold()
        if event["kind"] in {"star","fork"}:
            ek=(key,event["period"])
            ent=engagement.setdefault(ek,{"repo":event["repo"],"period":event["period"],"stars":0,"forks":0,
                                        "latest_at":event["occurred_at"],"url":url(event["repo"])})
            ent["stars" if event["kind"]=="star" else "forks"]+=1
            coverage["observed_engagement"]+=1
            continue
        coverage["observed_meaningful"]+=1
        if key not in highlight_repos and len(highlights)<FEED_HIGHLIGHT_LIMIT:
            highlights.append(event);highlight_repos.add(key)
    # At most one direct evidence lookup per selected event, never fetch full feeds/logs.
    for event in highlights:
        detail=detail_paths.get(event["id"])
        if detail and event["title_source"] in {"unavailable","ref"}:
            try:
                record=api.get(detail)
                if event["kind"]=="push":
                    message=(record.get("commit") or {}).get("message")
                    title=subject(message.splitlines()[0] if message else None)
                else:
                    title=subject(record.get("title") or record.get("name") or record.get("tag_name"))
                if title:
                    event["title"]=title;event["title_source"]="api"
                if event["kind"]=="pr" and event["action"]=="closed" and record.get("merged_at"):
                    merged=timestamp(record["merged_at"])
                    if merged and abs((merged-timestamp(event["occurred_at"])).total_seconds())<=120:
                        event["action"]="merged"
                event["detail_evidence_url"]="https://api.github.com/"+detail
            except (GitHubError,ValueError,TypeError,OSError):
                event["detail_status"]="unavailable"
        if not event.get("title"):
            event["title_source"]="unavailable"
            event["title"]=None
    feed.update({"events":normalized,"edition_events":[r for r in normalized if r["period"]=="edition"],
                 "capture_day_events":[r for r in normalized if r["period"]=="capture_day"],
                 "highlights":highlights,"engagement":list(engagement.values())})
    return feed


def put_feed(result,feed):
    result["feed"]=feed
    result["sources"]["feed"]={"status":feed["status"],"scope":feed["scope"],"complete":feed["complete"],
                               "captured_at":feed["captured_at"],"error":None if feed["status"]!="unavailable" else "received_events unavailable"}
    return result


def collect(date, api, repos=(), watches=(), topics=(), max_repos=20, trending_loader=None):
    start, end = window(date)
    result = {"schema": SCHEMA, "synthetic": False, "edition_date": date,
              "window": {"start": iso(start), "end_exclusive": iso(end), "timezone": "Asia/Shanghai"},
              "captured_at": iso(now()), "sources": {}, "account": {},
              "activity": {"events": [], "counts": {"total": None, "pushes": None, "by_type": {}}, "projects": []},
              "inbox": {"notifications": {"unread": None}, "open_prs": [], "changes": []},
              "project_health": {"workflows": [], "deployments": [], "releases": [], "coverage": []},
              "radar": [], "trending_top_5": [], "curated_picks": []}
    src = result["sources"]

    def attempt(name, scope, fn):
        try:
            value, complete = fn()
            src[name] = source("ok" if complete else "partial", scope, complete)
            return value
        except (GitHubError, ValueError, KeyError, TypeError, OSError) as exc:
            src[name] = source("unavailable", scope, error=type(exc).__name__)
            return None

    # Authenticate against GitHub.com only. An unauthenticated run is not a live report.
    rest = api.get("user")
    login = rest.get("login")
    if not login:
        raise GitHubError("authenticated account unavailable")
    put_feed(result,collect_feed(api,login,date))
    account = {"login": login, "name": rest.get("name"), "avatar_url": rest.get("avatar_url"),
               "url": rest.get("html_url"), "public_repos": rest.get("public_repos"),
               "owned_repos": None, "followers": rest.get("followers"), "following": rest.get("following"),
               "starred_repos": None, "calendar": {"total": None, "days": []}, "edition_contributions": None}
    # GitHub contribution dates have their own calendar semantics. Keep the raw date keys.
    graph = attempt("account", "authenticated viewer and 365-day contribution calendar",
                    lambda: (api.viewer(end-dt.timedelta(days=365), end-dt.timedelta(seconds=1)), True))
    if graph:
        calendar = graph["contributionsCollection"]["contributionCalendar"]
        days = [{"date": d["date"], "count": d["contributionCount"], "level": d["contributionLevel"],
                 "color": d["color"]} for w in calendar["weeks"] for d in w["contributionDays"]]
        days = [d for d in days if (end-dt.timedelta(days=365)).date().isoformat() <= d["date"] <= date]
        account.update({"owned_repos": graph["repositories"]["totalCount"],
                        "starred_repos": graph["starredRepositories"]["totalCount"],
                        "calendar": {"total": sum(d["count"] for d in days), "days": days},
                        "edition_contributions": next((d["count"] for d in days if d["date"] == date), None),
                        "restricted_contributions": graph["contributionsCollection"].get("restrictedContributionsCount")})
    else:
        src["account"]["status"] = "partial"
    result["account"] = account

    def get_events():
        records, complete = pages(api, "users/"+login+"/events")
        complete = complete and now() >= end+dt.timedelta(hours=6)
        # The endpoint is bounded to 300 events/30 days, with up to 6 hours latency.
        if now()-start > dt.timedelta(days=30):
            complete = False
        found = {}
        for row in records:
            item = normalize_event(row)
            if item and in_window(item["occurred_at"], start, end):
                found[item["id"]] = item
        return sorted(found.values(), key=lambda r:r["occurred_at"], reverse=True), complete
    events = attempt("events", "account event feed; bounded API, visible events only", get_events)
    if events is not None:
        counts = Counter(r["type"] for r in events)
        result["activity"]["events"] = events
        result["activity"]["counts"] = {"total": len(events), "pushes": counts["PushEvent"], "by_type": dict(counts)}
        names = Counter(r["repo"] for r in events)
        result["activity"]["projects"] = [
            {"repo": name, "event_count": count, "push_count": sum(r["repo"] == name and r["type"] == "PushEvent" for r in events),
             "latest_at": max(r["occurred_at"] for r in events if r["repo"] == name), "url": url(name)}
            for name, count in names.most_common()]
    else:
        names = Counter()

    notifications = attempt("notifications", "unread notifications at capture time",
                            lambda: pages(api, "notifications", all="false"))
    if notifications is not None:
        result["inbox"]["notifications"] = {"unread": len(notifications) if src["notifications"]["complete"] else None,
                                              "visible_unread": len(notifications)}

    def open_prs():
        queries = ("is:pr is:open author:"+login, "is:pr is:open review-requested:"+login,
                   "is:pr is:open assignee:"+login)
        dedup = {}
        complete = True
        for query in queries:
            rows, full = pages(api, "search/issues", rows_key="items", q=query, sort="updated", order="desc")
            complete &= full
            for row in rows:
                item = normalize_pr(row)
                key = (item["repo"], item["number"])
                if key not in dedup:
                    try:
                        # gh pr view supplies reviewDecision / statusCheckRollup when authorized.
                        detail = api.get("repos/"+valid_repo(item["repo"])+"/pulls/"+str(item["number"]))
                    except (GitHubError, ValueError):
                        detail = None
                        complete = False
                    normalized = normalize_pr(row, detail)
                    try:
                        normalized.update(api.pull_review(item["repo"],item["number"]))
                    except (GitHubError, ValueError):
                        complete = False
                        normalized["detail_status"] = "partial" if detail else "unavailable"
                    dedup[key] = normalized
        return list(dedup.values()), complete
    open_rows = attempt("prs", "open authored/assigned/review-requested PRs at capture time", open_prs)
    if open_rows is not None:
        result["inbox"]["open_prs"] = open_rows

    def issue_changes():
        # Search by actual timestamp, not date-rounded search alone; no inference from 'updated'.
        rows_by_key = {}
        complete = True
        dates = utc(start)+".."+utc(end-dt.timedelta(seconds=1))
        for scope in ("author:"+login, "user:"+login):
            for field, kind, action in (("created","any","opened"), ("closed","any","closed"), ("merged","pr","merged")):
                q = scope+" "+field+":"+dates+(" is:pr" if kind == "pr" else "")
                rows, full = pages(api, "search/issues", rows_key="items", q=q, sort="updated", order="desc")
                complete &= full
                for row in rows:
                    actual_kind = "pr" if row.get("pull_request") else "issue"
                    ts = ((row.get("pull_request") or {}).get("merged_at") if action=="merged" else row.get(field+"_at"))
                    if action=="closed" and actual_kind=="pr" and (row.get("pull_request") or {}).get("merged_at"):
                        continue
                    if not in_window(ts,start,end):
                        # Search merge timestamps may be omitted; mark source partial, not fictional dates.
                        if action=="merged" and not ts:
                            complete=False
                        continue
                    item = normalize_pr(row)
                    key = (item["repo"], item["number"], action)
                    rows_by_key[key] = {k:item[k] for k in ("repo","number","title","url")}
                    rows_by_key[key].update({"kind": actual_kind,"action":action,"occurred_at":ts})
        return sorted(rows_by_key.values(), key=lambda r:r["occurred_at"], reverse=True), complete
    changes = attempt("issue_changes", "authored or owned PR/Issue created, closed, merged in date window", issue_changes)
    if changes is not None:
        result["inbox"]["changes"] = changes

    chosen = list(dict.fromkeys([valid_repo(r) for r in repos] + list(names) +
                                [r["repo"] for r in (open_rows or []) if REPO.fullmatch(r["repo"])]))
    chosen = chosen[:max_repos]
    # No blanket scan of all private repos. Project coverage explicitly lists scope.
    project = result["project_health"]
    project["selected_repos"] = chosen
    project["coverage_scope"] = "explicit repos + visible event repos + open PR repos; not all owned repositories"

    def repo_scan(name, repo, fn):
        try:
            rows, complete = fn()
            status = "ok" if complete else "partial"
        except (GitHubError, ValueError, KeyError, TypeError, OSError):
            rows, complete, status = [], False, "unavailable"
        project["coverage"].append({"repo": repo, "source": name, "status":status,"complete":complete})
        return rows

    def repo_activity(repo):
        rows, complete = pages(api,"repos/"+repo+"/activity", cap=2, time_period="week")
        old = min((timestamp(r.get("pushed_at")) for r in rows if r.get("pushed_at")), default=None)
        complete = complete or bool(old and old<start)
        if now()-start > dt.timedelta(days=7):
            complete=False
        return [{"repo": repo, "id": str(r["id"]), "type": r.get("activity_type") or r.get("push_type"),
                 "occurred_at": r.get("pushed_at"), "url":url(repo)+"/activity",
                 "ref":r.get("ref"), "head":r.get("after"), "before":r.get("before"),
                 "actor_is_viewer":(r.get("actor") or {}).get("login")==login or (r.get("pusher") or {}).get("login")==login}
                for r in rows if in_window(r.get("pushed_at"),start,end) and "id" in r],complete

    job_budget = 5
    failing_conclusions = {"failure", "timed_out", "action_required", "startup_failure"}

    def workflows(repo):
        nonlocal job_budget
        # Current status is latest observed within a workflow+branch identity. A
        # previous failure is recovered only if a later completed success is observed.
        rows, complete = pages(api, "repos/"+repo+"/actions/runs", rows_key="workflow_runs", cap=2)
        def run_key(row):
            return (row.get("workflow_id") or ("unknown",row["id"]), row.get("head_branch"),
                    (row.get("head_repository") or {}).get("id"))
        def order(row):
            return (row.get("created_at") or "", row.get("id") or 0)
        latest, successes = {}, {}
        for row in rows:
            key = run_key(row)
            if key not in latest or order(row)>order(latest[key]):
                latest[key]=row
            if row.get("status")=="completed" and row.get("conclusion")=="success":
                if key not in successes or order(row)>order(successes[key]):
                    successes[key]=row
        selected = {}
        for row in rows:
            if in_window(row.get("created_at"),start,end) or in_window(row.get("updated_at"),start,end):
                selected[row["id"]] = row
        for row in latest.values():
            selected[row["id"]]=row
        records=[]
        for row in selected.values():
            key=run_key(row)
            is_current=latest[key]["id"]==row["id"]
            conclusion=row.get("conclusion")
            current_status=row.get("status")
            failed=current_status=="completed" and conclusion in failing_conclusions
            recovery=successes.get(key)
            recovered=failed and recovery and order(recovery)>order(row)
            if is_current:
                if failed:
                    health="failing_current"
                elif current_status=="completed" and conclusion=="success":
                    health="passing_current"
                elif current_status in {"queued","in_progress","waiting","requested","pending"}:
                    health="pending_current"
                elif current_status=="completed" and conclusion in {"cancelled","skipped","neutral","stale"}:
                    health="neutral_current"
                else:
                    health="unknown_current"
            else:
                health="recovered" if recovered else "failed_historical" if failed else "historical"
            record={"repo":repo,"id":row["id"],"workflow_id":row.get("workflow_id"),"name":row.get("name"),
                    "branch":row.get("head_branch"),"sha":row.get("head_sha"),"status":current_status,
                    "conclusion":conclusion,"created_at":row.get("created_at"),"updated_at":row.get("updated_at"),
                    "url":row.get("html_url"),"latest_for_branch":is_current,"health_state":health,
                    "recovered_by":{"id":recovery["id"],"url":recovery.get("html_url"),"updated_at":recovery.get("updated_at")} if recovered else None,
                    "in_edition":in_window(row.get("created_at"),start,end) or in_window(row.get("updated_at"),start,end),
                    "failed_job":None,"failure_detail_status":"not_applicable"}
            # Avoid reading upstream or unrelated repository logs. Inspect job metadata only,
            # bounded to five failing current runs in repositories owned by this account.
            if health=="failing_current":
                record["failure_detail_status"]="not_requested"
                if repo.split("/",1)[0].casefold()==login.casefold() and job_budget>0:
                    job_budget-=1
                    try:
                        obj=api.get("repos/"+repo+"/actions/runs/"+str(row["id"])+"/jobs",per_page=100,filter="latest")
                        jobs=obj.get("jobs") or []
                        record["failure_detail_status"]="ok" if obj.get("total_count",len(jobs))<=len(jobs) else "partial"
                        failures=[j for j in jobs if j.get("conclusion") in failing_conclusions]
                        if failures:
                            job=failures[-1]
                            steps=[s for s in job.get("steps",[]) if s.get("conclusion") in failing_conclusions]
                            record["failed_job"]={"name":job.get("name"),"step":steps[-1].get("name") if steps else None,
                                                  "url":job.get("html_url"),"conclusion":job.get("conclusion")}
                    except (GitHubError,ValueError,TypeError):
                        record["failure_detail_status"]="unavailable"
            records.append(record)
        return records,complete

    def deployments(repo):
        rows, complete = pages(api,"repos/"+repo+"/deployments",cap=1)
        latest = {}
        for row in rows:
            env = row.get("environment")
            if env not in latest or row.get("created_at","")>latest[env].get("created_at",""):
                latest[env]=row
        rows = [r for r in rows if in_window(r.get("created_at"),start,end) or latest.get(r.get("environment"),{}).get("id")==r["id"]]
        result = []
        for r in rows[:12]:
            try:
                states = api.get("repos/"+repo+"/deployments/"+str(r["id"])+"/statuses",per_page=1)
                state = states[0] if states else {}
            except GitHubError:
                state={}
                complete=False
            result.append({"repo":repo,"id":r["id"],"environment":r.get("environment"),"sha":r.get("sha"),
                           "ref":r.get("ref"),"state":state.get("state"),"created_at":r.get("created_at"),
                           "updated_at":state.get("updated_at") or r.get("updated_at"),
                           "url":state.get("log_url") or url(repo)+"/deployments",
                           "latest_for_environment":latest.get(r.get("environment"),{}).get("id")==r["id"]})
        return result,complete and len(rows)<=12

    def releases(repo):
        rows, complete = pages(api, "repos/"+repo+"/releases",cap=1)
        latest = next((r for r in rows if not r.get("draft") and r.get("published_at")),None)
        chosen = [r for r in rows if not r.get("draft") and in_window(r.get("published_at"),start,end)]
        if latest and latest not in chosen:
            chosen.append(latest)
        return [{"repo":repo,"id":r["id"],"tag":r.get("tag_name"),"name":r.get("name"),
                 "published_at":r.get("published_at"),"draft":r.get("draft"),"prerelease":r.get("prerelease"),
                 "asset_count":len(r.get("assets",[])),"url":r.get("html_url"),
                 "in_edition":in_window(r.get("published_at"),start,end)} for r in chosen],complete

    result["activity"]["repository_activities"]=[]
    for repo in chosen:
        result["activity"]["repository_activities"].extend(repo_scan("repo_activity",repo,lambda:repo_activity(repo)))
        for key, fn in (("workflows",workflows),("deployments",deployments),("releases",releases)):
            project[key].extend(repo_scan(key,repo,lambda:fn(repo)))
    for key in ("repo_activity","workflows","deployments","releases"):
        status, complete=health_status([r for r in project["coverage"] if r["source"]==key])
        src[key]=source(status, project["coverage_scope"],complete)
    return refresh_recommendations(result,api,watches,topics,trending_loader)


def discover_watches(api,login,watches,start,as_of):
    """Bounded, account-scoped upstream discovery: explicit entries always take precedence."""
    selected={}
    explicit_count=0
    for watch in watches:
        repo,_,baseline=watch.partition("@")
        repo=valid_repo(repo)
        key=repo.casefold()
        if key not in selected:
            selected[key]={"repo":repo,"baseline":baseline or None,"watch_sources":["explicit"]}
            explicit_count+=1
    explicit_cap=explicit_count>12
    selected=dict(list(selected.items())[:12])
    candidates={}
    sources={}
    capture_start=dt.datetime.combine(as_of.date(),dt.time.min,TZ)
    since=max(min(start,capture_start),as_of-dt.timedelta(days=7))
    for label,endpoint,params in (("subscribed","user/subscriptions",{}),("starred","user/starred",{"sort":"updated","direction":"desc"})):
        try:
            rows,full=pages(api,endpoint,cap=1,**params)
            sources[label]={"status":"ok" if full else "partial","complete":full,"visible_count":len(rows),"eligible_count":0,"page_cap":1,"per_page":100}
            for raw in rows:
                row=raw.get("repo") if isinstance(raw.get("repo"),dict) else raw
                name=row.get("full_name")
                if not name or not REPO.fullmatch(name) or name.split("/",1)[0].casefold()==login.casefold() or row.get("archived"):
                    continue
                key=name.casefold()
                # Explicit watches retain their provenance even if their latest push is old.
                if key in selected and label not in selected[key]["watch_sources"]:
                    selected[key]["watch_sources"].append(label)
                ts=timestamp(row.get("pushed_at"))
                if ts is None or not since<=ts<=as_of:
                    continue
                sources[label]["eligible_count"]+=1
                if key in selected:
                    continue
                entry=candidates.setdefault(key,{"repo":name,"baseline":None,"watch_sources":[],"pushed_at":row.get("pushed_at")})
                if label not in entry["watch_sources"]:
                    entry["watch_sources"].append(label)
                if ts>timestamp(entry["pushed_at"]):
                    entry["pushed_at"]=row["pushed_at"]
        except (GitHubError,ValueError,TypeError):
            sources[label]={"status":"unavailable","complete":False,"visible_count":None,"eligible_count":None,"page_cap":1,"per_page":100}
    automatic_limit=min(4,max(0,12-len(selected)))
    additions=sorted(candidates.values(),key=lambda row:timestamp(row["pushed_at"]),reverse=True)[:automatic_limit]
    for entry in additions:
        selected[entry["repo"].casefold()]=entry
    statuses=[row["status"] for row in sources.values()]
    status="ok" if all(v=="ok" for v in statuses) and not explicit_cap and len(candidates)<=automatic_limit else "unavailable" if all(v=="unavailable" for v in statuses) and not selected else "partial"
    return list(selected.values()),{"status":status,"scope":"bounded account subscriptions/starred; recent non-owned unarchived repositories, not all followed activity",
            "captured_at":iso(as_of),"since":iso(since),"sources":sources,"explicit_count":explicit_count,
            "explicit_capped":explicit_cap,"automatic_candidates_seen":len(candidates),"automatic_selected":len(additions),
            "selected_count":len(selected),"max_selected":12,"automatic_limit":4,"selection_truncated":len(candidates)>automatic_limit}


def refresh_recommendations(result,api,watches=(),topics=(),trending_loader=None):
    date=result["edition_date"]
    start,end=window(date)
    login=result["account"]["login"]
    src=result["sources"]
    def attempt(name,scope,fn):
        try:
            value,complete=fn()
            src[name]=source("ok" if complete else "partial",scope,complete)
            return value
        except (GitHubError,ValueError,KeyError,TypeError,OSError) as exc:
            src[name]=source("unavailable",scope,error=type(exc).__name__)
            return None
    selected_watches,discovery=discover_watches(api,login,watches,start,now())
    result["radar_discovery"]=discovery
    # Per-repo evidence remains separate from account events, avoiding double-counting.
    def radar():
        items=[]
        complete=True
        as_of=now()
        capture_start=dt.datetime.combine(as_of.date(),dt.time.min,TZ)
        capture_overlaps=(capture_start==start)
        for watch in selected_watches:
            repo=watch["repo"]
            baseline=watch["baseline"] or ""
            endpoint="repos/"+repo
            item={"repo":repo,"url":url(repo),"baseline":baseline or None,"status":"unavailable",
                  "latest_sha":None,"ahead_by":None,"behind_by":None,"updates":[],
                  "watch_sources":watch["watch_sources"],
                  "updates_status":"unavailable","edition_updates_status":"unavailable",
                  "capture_day_updates_status":"not_applicable" if capture_overlaps else "unavailable",
                  "edition_update_count":None,"capture_day_update_count":None,
                  "observed_edition_updates":0,"observed_capture_day_updates":0,
                  "updates_captured_at":iso(as_of),"update_sources":{}}
            # HEAD is a version snapshot only, never a feed item. These requests are independent
            # of the dated update sources, so a missing baseline cannot erase real activity.
            try:
                meta=api.get(endpoint)
                item.update(repo_record(repo,meta))
                branch=meta.get("default_branch")
                if branch:
                    head=api.get(endpoint+"/commits/"+urllib.parse.quote(branch,safe=""))
                    item.update({"latest_sha":head.get("sha"),"status":"unknown_baseline" if not baseline else "unknown"})
                    if baseline and head.get("sha"):
                        try:
                            compare=api.get(endpoint+"/compare/"+urllib.parse.quote(baseline+"..."+str(head["sha"]),safe="."))
                            item.update({"ahead_by":compare.get("ahead_by"),"behind_by":compare.get("behind_by"),"status":compare.get("status")})
                        except GitHubError:
                            item["status"]="comparison_unavailable"
                            complete=False
            except (GitHubError,ValueError):
                complete=False
            found={}
            coverage={}
            def add(uid,kind,ts,href,title=None,sha=None):
                if not ts or not href:
                    return
                parsed=timestamp(ts)
                if parsed is None or parsed>as_of:
                    return
                if in_window(ts,start,end):
                    period="edition"
                elif not capture_overlaps and capture_start<=parsed<=as_of:
                    period="capture_day"
                else:
                    return
                found[uid]={"id":uid,"kind":kind,"occurred_at":ts,"url":href,"title":title,"sha":sha,"period":period}
            for name,query in (("activity",{"time_period":"week"}),
                               ("releases",{}),("pulls",{"state":"all","sort":"updated","direction":"desc"})):
                try:
                    rows,full=pages(api,endpoint+"/"+name,cap=1,**query)
                    coverage[name]="ok" if full else "partial"
                    for row in rows:
                        rid=str(row.get("id") or row.get("number") or "")
                        if not rid:
                            continue
                        if name=="activity":
                            kind=row.get("activity_type") or row.get("push_type")
                            head=row.get("after")
                            # A merge can also appear as a PR lifecycle event: retain evidence
                            # but represent it as repository activity, not a second PR merge.
                            add("activity:"+rid,"repository_"+(kind or "change"),row.get("pushed_at"),
                                url(repo)+"/commit/"+head if head and set(head)!={"0"} else url(repo)+"/activity",
                                row.get("ref"),head)
                        elif name=="releases":
                            if not row.get("draft") and row.get("published_at"):
                                add("release:"+rid,"release",row.get("published_at"),row.get("html_url") or url(repo)+"/releases",
                                    row.get("name") or row.get("tag_name"))
                        else:
                            href=row.get("html_url") or (url(repo)+"/pull/"+str(row["number"]) if row.get("number") else None)
                            add("pr-opened:"+rid,"pr_opened",row.get("created_at"),href,row.get("title"))
                            if row.get("merged_at"):
                                add("pr-merged:"+rid,"pr_merged",row.get("merged_at"),href,row.get("title"),row.get("merge_commit_sha"))
                            elif row.get("closed_at"):
                                add("pr-closed:"+rid,"pr_closed",row.get("closed_at"),href,row.get("title"))
                except (GitHubError,ValueError,TypeError,KeyError):
                    coverage[name]="unavailable"
            def aggregate(values):
                if all(v=="ok" for v in values):return "ok"
                if all(v=="unavailable" for v in values):return "unavailable"
                return "partial"
            capture_status=aggregate(list(coverage.values()))
            edition_coverage=dict(coverage)
            if as_of-start>dt.timedelta(days=7):
                edition_coverage["activity"]="partial" if coverage["activity"]!="unavailable" else "unavailable"
            edition_status=aggregate(list(edition_coverage.values()))
            if as_of<end and not capture_overlaps and edition_status=="ok":
                edition_status="partial"
            sorted_updates=sorted(found.values(),key=lambda r:r["occurred_at"],reverse=True)
            edition_n=sum(r["period"]=="edition" for r in sorted_updates)
            capture_n=sum(r["period"]=="capture_day" for r in sorted_updates)
            combined=aggregate([edition_status] + ([] if capture_overlaps else [capture_status]))
            item.update({"updates":sorted_updates,"updates_status":combined,"edition_updates_status":edition_status,
                         "capture_day_updates_status":"not_applicable" if capture_overlaps else capture_status,
                         "edition_update_count":edition_n if edition_status=="ok" else None,
                         "capture_day_update_count":capture_n if not capture_overlaps and capture_status=="ok" else None,
                         "observed_edition_updates":edition_n,"observed_capture_day_updates":capture_n,
                         "update_sources":coverage,"edition_source_coverage":edition_coverage})
            if combined!="ok": complete=False
            items.append(item)
        return items,complete
    if selected_watches:
        result["radar"]=attempt("radar","explicit + bounded subscribed/starred discovery; dated activity, releases and PR lifecycle; capture-day separate",radar) or []
        if result["radar_discovery"]["status"]!="ok" and src["radar"]["status"]=="ok":
            src["radar"]["status"]="partial"
            src["radar"]["complete"]=False
    else:
        result["radar"]=[]
        state=result["radar_discovery"]["status"]
        src["radar"]=source("not_applicable" if state=="ok" else state,
                            "no recent candidates in bounded subscribed/starred discovery")

    all_trending_names=set()
    result["trending_board"]={"total_rows_observed":None,"returned_count":0,"truncated":None,"limit":TRENDING_LIMIT,
                              "source_url":TRENDING_URL,"captured_at":iso(now()),"source_sha256":None}
    def trends():
        captured=now()
        if trending_loader:
            html=trending_loader()
        else:
            req=urllib.request.Request(TRENDING_URL,headers={"User-Agent":"Mozilla/5.0","Accept":"text/html"})
            with urllib.request.urlopen(req,timeout=20) as response:
                final=urllib.parse.urlsplit(response.geturl())
                if final.scheme!="https" or final.hostname!="github.com" or final.path!="/trending":
                    raise GitHubError("unexpected Trending redirect")
                html=response.read(2_000_001).decode("utf-8",errors="replace")
                if len(html.encode("utf-8"))>2_000_000:
                    raise GitHubError("Trending page exceeds bounded size")
        ranked=parse_trending(html)
        digest=hashlib.sha256(html.encode("utf-8")).hexdigest()
        all_trending_names.update(repo.casefold() for repo,_ in ranked)
        result["trending_board"]={"total_rows_observed":len(ranked),"returned_count":min(len(ranked),TRENDING_LIMIT),
                                  "truncated":len(ranked)>TRENDING_LIMIT,"limit":TRENDING_LIMIT,"source_url":TRENDING_URL,
                                  "captured_at":iso(captured),"source_sha256":digest}
        items=[]
        complete=True
        for rank,(repo,stars_today) in enumerate(ranked[:TRENDING_LIMIT],start=1):
            try:
                item=repo_record(repo,api.get("repos/"+repo))
                metadata_status="ok"
            except GitHubError:
                complete=False
                metadata_status="unavailable"
                item={"repo":repo,"url":url(repo),"description":None,"stars":None,"forks":None,"language":None}
            item.update({"rank":rank,"source_url":TRENDING_URL,"board":"daily","captured_at":iso(captured),
                         "source_sha256":digest,"stars_today":stars_today,"metadata_status":metadata_status})
            items.append(item)
        return items,complete and len(ranked)<=TRENDING_LIMIT
    result["trending"]=attempt("trending","official GitHub Trending full daily board at capture time; source order retained; safety cap 50, not historical",trends) or []
    result["trending_top_5"]=result["trending"][:5]
    def picks():
        chosen_topics=list(dict.fromkeys(topics or TOPIC_WORKFLOWS))
        complete=len(chosen_topics)<=10
        queried=chosen_topics[:10]
        cutoff=(now().date()-dt.timedelta(days=7)).isoformat()
        excluded=all_trending_names
        buckets={topic:[] for topic in queried}
        catalog={}
        successes=0
        for topic in queried:
            if not re.fullmatch(r"[a-z0-9-]+",topic):
                complete=False
                continue
            query="topic:"+topic+" pushed:>="+cutoff+" archived:false is:public stars:>=10"
            try:
                rows=api.get("search/repositories",q=query,sort="stars",order="desc",per_page=8)
            except GitHubError:
                complete=False
                continue
            successes+=1
            complete &= not rows.get("incomplete_results",False)
            for r in rows.get("items",[]):
                repo=r.get("full_name")
                ts=timestamp(r.get("pushed_at"))
                if not repo or not REPO.fullmatch(repo) or repo.casefold() in excluded or not ts or ts.astimezone(TZ).date().isoformat()<cutoff or ts>now() or r.get("private") or r.get("archived") or not isinstance(r.get("stargazers_count"),int) or r["stargazers_count"]<10:
                    continue
                key=repo.casefold()
                if key not in catalog:
                    item=repo_record(repo,r)
                    item.update({"topics":[],"selection_evidence":[]})
                    catalog[key]=item
                if topic not in catalog[key]["topics"]:
                    catalog[key]["topics"].append(topic)
                    catalog[key]["selection_evidence"].append({"topic":topic,"query":query,"pushed_at":r.get("pushed_at"),
                         "source_url":"https://github.com/search?"+urllib.parse.urlencode({"q":query,"type":"repositories"})})
                    buckets[topic].append(key)
        if queried and not successes:
            raise GitHubError("topic searches unavailable")
        for bucket in buckets.values():
            bucket.sort(key=lambda key:(catalog[key].get("stars") or 0,catalog[key].get("pushed_at") or ""),reverse=True)
        # One candidate per topic in each round, never up to 3 from the first
        # two search results. Date-rotate >5 configured topics fairly.
        if len(queried)>5:
            offset=dt.date.fromisoformat(date).toordinal()%len(queried)
            queried=queried[offset:]+queried[:offset]
        seen=set()
        result_rows=[]
        while len(result_rows)<5:
            before=len(result_rows)
            for topic in queried:
                bucket=buckets[topic]
                while bucket and bucket[0] in seen:
                    bucket.pop(0)
                if not bucket or len(result_rows)>=5:
                    continue
                key=bucket.pop(0)
                seen.add(key)
                item=catalog[key]
                item["topic"]=topic
                item["matched_workflow"]=TOPIC_WORKFLOWS.get(topic,"Configured topic: "+topic)
                item["reason"]="Search matched topic "+topic+"; verified recent pushed_at and at least 10 stars"
                result_rows.append(item)
            if len(result_rows)==before:
                break
        return result_rows,complete
    result["curated_picks"]=attempt("picks","distinct public topic search candidates, >=10 stars and verified recent pushed_at; round-robin and excluded official Trending",picks) or []
    result["captured_at"]=iso(now())
    validate(result)
    return result


def validate_home_feed(home, login):
    """A bounded, visible signed-in Home capture, NOT the REST event feed."""
    if not isinstance(home,dict) or home.get("source_url")!="https://github.com/" or home.get("account","").casefold()!=login.casefold() or home.get("source")!="signed-in-home":
        raise ValueError("Home Feed source/account mismatch")
    capture=timestamp(home.get("captured_at"))
    rows=home.get("items")
    if not capture or home.get("scope") not in {"first_visible_page","expanded_visible_pages"} or not isinstance(rows,list) or not 1<=len(rows)<=50:
        raise ValueError("Home Feed requires bounded page capture")
    if [r.get("position") for r in rows]!=list(range(1,len(rows)+1)):
        raise ValueError("Home Feed must retain visible row order")
    expanded=home.get("scope")=="expanded_visible_pages"
    if expanded:
        coverage=home.get("coverage") or {}
        if coverage.get("rows_observed")!=len(rows) or not isinstance(coverage.get("more_available"),bool):
            raise ValueError("Home Feed observed row coverage mismatch")
        groups={}
        for row in rows:
            card=row.get("card_position"); sub=row.get("sub_position")
            if not isinstance(card,int) or not isinstance(sub,int) or card<1 or sub<1:
                raise ValueError("expanded Home Feed requires card and child order")
            groups.setdefault(card,[]).append(sub)
        if list(groups)!=list(range(1,len(groups)+1)) or coverage.get("cards_observed")!=len(groups) or any(v!=list(range(1,len(v)+1)) for v in groups.values()) or [r["card_position"] for r in rows]!=sorted(r["card_position"] for r in rows):
            raise ValueError("Home Feed card coverage/order mismatch")
    seen=set()
    for r in rows:
        repo=r.get("repo",""); kind=r.get("kind"); url=r.get("url","")
        if not REPO.fullmatch(repo) or kind not in {"release","trending","recommended","activity","discussion","star","fork","push","pull_request","issue"} or not isinstance(r.get("caption"),str) or not r["caption"].strip() or len(r["caption"])>1000:
            raise ValueError("invalid Home Feed card")
        base="https://github.com/"+repo
        if not (url==base or url.startswith(base+"/")) or (not expanded and url in seen) or r.get("id")!=str(r["position"]):
            raise ValueError("invalid or duplicate Home Feed source link")
        seen.add(url)
        stamp=timestamp(r.get("occurred_at"))
        if expanded and kind not in {"trending","recommended"} and (not stamp or stamp>capture or r.get("time_basis") not in {"card","event"}):
            raise ValueError("Home Feed activity requires observed time and time basis")
        if kind=="release" and (not stamp or stamp>capture or "/releases/tag/" not in url or not r.get("version")):
            raise ValueError("Home Feed release needs observed tag and timestamp")
        if kind in {"trending","recommended"} and (url!=base or r.get("occurred_at")):
            raise ValueError("Home suggestions cannot invent event timestamps")
        n=r.get("occurrences",1)
        if not isinstance(n,int) or not 1<=n<=50:
            raise ValueError("invalid Home Feed occurrence count")
    return home


def validate(data):
    if data.get("schema")!=SCHEMA or data.get("synthetic") is not False:
        raise ValueError("not a live report contract")
    start,end=window(data["edition_date"])
    if data.get("window")!={"start":iso(start),"end_exclusive":iso(end),"timezone":"Asia/Shanghai"}:
        raise ValueError("invalid edition window")
    if not timestamp(data.get("captured_at")) or not data.get("account",{}).get("login"):
        raise ValueError("missing authenticated identity or capture time")
    sources=data.get("sources",{})
    for name in SOURCE_NAMES:
        s=sources.get(name,{})
        if s.get("status") not in STATUSES or not isinstance(s.get("complete"),bool) or not s.get("scope") or not timestamp(s.get("captured_at")):
            raise ValueError("missing or invalid source coverage: "+name)
        if s["complete"] != (s["status"]=="ok"):
            raise ValueError("contradictory source coverage: "+name)
    activity=data["activity"]
    events=activity["events"]
    ids=set()
    for row in events:
        if not row.get("id") or row["id"] in ids or not in_window(row.get("occurred_at"),start,end):
            raise ValueError("duplicate or out-of-window event")
        ids.add(row["id"])
    count=Counter(row["type"] for row in events)
    actual=activity["counts"]
    if sources["events"]["status"]=="unavailable":
        if events or actual["total"] is not None or actual["pushes"] is not None:
            raise ValueError("unavailable source cannot provide invented count")
    elif actual != {"total":len(events),"pushes":count["PushEvent"],"by_type":dict(count)}:
        raise ValueError("event counts do not match rows")
    for change in data["inbox"]["changes"]:
        if not in_window(change.get("occurred_at"),start,end):
            raise ValueError("out-of-window issue/PR lifecycle change")
    days=data["account"]["calendar"]["days"]
    daykeys=set()
    for day in days:
        if day["date"] in daykeys or not isinstance(day["count"],int) or day["count"]<0:
            raise ValueError("invalid contribution day")
        daykeys.add(day["date"])
    if days and data["account"]["calendar"]["total"] != sum(d["count"] for d in days):
        raise ValueError("contribution total mismatch")
    if data["account"]["edition_contributions"] != next((d["count"] for d in days if d["date"]==data["edition_date"]),None):
        raise ValueError("edition contribution mismatch")
    for row in data["project_health"]["coverage"]:
        if not REPO.fullmatch(row["repo"]) or row["status"] not in STATUSES or row["complete"]!=(row["status"]=="ok"):
            raise ValueError("invalid project coverage")
    capture=timestamp(data["captured_at"])
    capture_start=dt.datetime.combine(capture.astimezone(TZ).date(),dt.time.min,TZ)
    for radar in data.get("radar",[]):
        if "updates" not in radar:  # backward-compatible live v1 snapshots
            continue
        update_ids=set()
        counts=Counter()
        for update in radar["updates"]:
            if not update.get("id") or update["id"] in update_ids or not update.get("url"):
                raise ValueError("invalid or duplicate radar update")
            update_ids.add(update["id"])
            stamp=timestamp(update.get("occurred_at"))
            period=update.get("period")
            if not stamp or stamp>capture or (period=="edition" and not start<=stamp<end) or (period=="capture_day" and (not capture_start<=stamp<=capture or start<=stamp<end)) or period not in {"edition","capture_day"}:
                raise ValueError("radar update outside its claimed period")
            counts[period]+=1
        for period in ("edition","capture_day"):
            state=radar.get(period+"_updates_status")
            count=radar.get(period+"_update_count")
            if state not in STATUSES or (state=="ok" and count!=counts[period]) or (state!="ok" and count is not None):
                raise ValueError("radar source status/count mismatch")
            if radar.get("observed_"+period+"_updates")!=counts[period]:
                raise ValueError("radar observed count mismatch")
    feed=data.get("feed")
    if feed is not None:
        fs=sources.get("feed",{})
        feed_capture=timestamp(feed.get("captured_at"))
        if not feed_capture or fs.get("captured_at")!=feed.get("captured_at") or fs.get("status")!=feed.get("status") or fs.get("complete")!=feed.get("complete") or feed.get("status") not in STATUSES:
            raise ValueError("received feed source status mismatch")
        expected="https://api.github.com/users/"+data["account"]["login"]+"/received_events"
        if feed.get("source_url")!=expected or not feed.get("scope"):
            raise ValueError("received feed source identity mismatch")
        day_start=dt.datetime.combine(feed_capture.astimezone(TZ).date(),dt.time.min,TZ)
        seen=set();previous=None;events=feed["events"]
        for row in events:
            stamp=timestamp(row.get("occurred_at"));period=row.get("period")
            if not row.get("id") or row["id"] in seen or not stamp or stamp>feed_capture or row.get("evidence_url")!=expected or not row.get("url"):
                raise ValueError("invalid received event")
            if previous is not None and stamp>previous:
                raise ValueError("received feed order must be latest first")
            if (period=="edition" and not start<=stamp<end) or (period=="capture_day" and (not day_start<=stamp<=feed_capture or start<=stamp<end)) or period not in {"edition","capture_day"}:
                raise ValueError("received event outside claimed window")
            seen.add(row["id"]);previous=stamp
        if feed["edition_events"]!=[r for r in events if r["period"]=="edition"] or feed["capture_day_events"]!=[r for r in events if r["period"]=="capture_day"]:
            raise ValueError("received event window partition mismatch")
        highlights=feed["highlights"]
        expected_highlights=[];seen_repos=set()
        for row in events:
            key=row["repo"].casefold()
            if row["kind"] in {"star","fork"} or key in seen_repos:continue
            expected_highlights.append(row);seen_repos.add(key)
            if len(expected_highlights)>=FEED_HIGHLIGHT_LIMIT:break
        if highlights!=expected_highlights:
            raise ValueError("received highlight selection mismatch")
        engagement_count=sum((r["stars"]+r["forks"]) for r in feed["engagement"])
        coverage=feed["coverage"]
        if engagement_count!=sum(r["kind"] in {"star","fork"} for r in events) or coverage["observed_engagement"]!=engagement_count or coverage["observed_meaningful"]!=len(events)-engagement_count:
            raise ValueError("received event counts mismatch")
        if coverage["page_cap"]!=FEED_PAGE_CAP or coverage["record_cap"]!=FEED_PAGE_CAP*100 or not 0<=coverage["pages_read"]<=FEED_PAGE_CAP or not len(events)<=coverage["unique_records"]<=coverage["visible_records"]<=coverage["record_cap"]:
            raise ValueError("received event coverage cap mismatch")
        if feed["status"]=="unavailable" and (events or coverage["pages_read"]):
            raise ValueError("unavailable received feed cannot invent events")
    if "home_feed" in data:
        home=validate_home_feed(data["home_feed"],data["account"]["login"])
        hs=sources.get("home_feed",{})
        if hs and (hs.get("captured_at")!=home["captured_at"] or hs.get("status")!="partial" or hs.get("complete") is not False):
            raise ValueError("Home Feed coverage must match bounded capture")
    board=data.get("trending",data.get("trending_top_5",[]))
    has_full_board="trending" in data
    if has_full_board:
        evidence=data.get("trending_board",{})
        total=evidence.get("total_rows_observed")
        if evidence.get("limit")!=TRENDING_LIMIT or evidence.get("returned_count")!=len(board) or data.get("trending_top_5")!=board[:5]:
            raise ValueError("full Trending board coverage mismatch")
        if total is not None:
            if not isinstance(total,int) or total<1 or len(board)!=min(total,TRENDING_LIMIT) or evidence.get("truncated")!=(total>TRENDING_LIMIT):
                raise ValueError("official Trending board truncation mismatch")
        elif board or evidence.get("truncated") is not None:
            raise ValueError("unavailable official board cannot invent coverage")
    if any("rank" in row for row in board):
        if len(board)>(TRENDING_LIMIT if has_full_board else 5) or [row.get("rank") for row in board]!=list(range(1,len(board)+1)):
            raise ValueError("official Trending ranks must preserve source order")
        if len({row.get("repo","").casefold() for row in board})!=len(board) or any(row.get("source_url")!=TRENDING_URL or row.get("board")!="daily" or not re.fullmatch(r"[0-9a-f]{64}",row.get("source_sha256","")) for row in board):
            raise ValueError("invalid official Trending source evidence")
    picks=data.get("curated_picks",[])
    if any("selection_evidence" in row for row in picks):
        keys=[row.get("repo","").casefold() for row in picks]
        if len(keys)>5 or len(set(keys))!=len(keys) or set(keys)&{row.get("repo","").casefold() for row in board}:
            raise ValueError("duplicate recommendation")
        if any(not row.get("selection_evidence") or row.get("topic") not in row.get("topics",[]) for row in picks):
            raise ValueError("missing recommendation evidence")
    return data


def checked_output_path(path):
    path=Path(path).expanduser().resolve()
    if path.is_relative_to(ROOT) or any((parent/".git"/"HEAD").is_file() or (parent/".git").is_file()
                                       for parent in path.parents):
        raise ValueError("live report output must be outside any Git checkout")
    if path.exists() or path.is_symlink():
        raise ValueError("live report output must not already exist")
    return path


def write_private(path, data):
    path=checked_output_path(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    fd,tmp=tempfile.mkstemp(prefix=".github-daily-",suffix=".tmp",dir=path.parent)
    try:
        with os.fdopen(fd,"w",encoding="utf-8") as f:
            json.dump(data,f,ensure_ascii=False,indent=2)
            f.write("\n")
        # Same-directory hardlink creates the target atomically and fails if it exists.
        os.link(tmp,path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    sub=parser.add_subparsers(dest="command",required=True)
    run=sub.add_parser("collect")
    run.add_argument("--date",default=(now().date()-dt.timedelta(days=1)).isoformat())
    run.add_argument("--output",required=True)
    run.add_argument("--repo",action="append",default=[])
    run.add_argument("--watch",action="append",default=[])
    run.add_argument("--topic",action="append",default=[])
    run.add_argument("--max-repos",type=int,default=20,choices=range(1,41))
    run.add_argument("--gh",default="gh")
    refresh=sub.add_parser("refresh-discovery",help="refresh only upstream radar, official Trending and topic picks from a valid private snapshot")
    refresh.add_argument("--input",required=True)
    refresh.add_argument("--output",required=True)
    refresh.add_argument("--watch",action="append",default=[])
    refresh.add_argument("--topic",action="append",default=[])
    refresh.add_argument("--gh",default="gh")
    feed_refresh=sub.add_parser("refresh-feed",help="refresh only authorized received events from a valid private snapshot")
    feed_refresh.add_argument("--input",required=True)
    feed_refresh.add_argument("--output",required=True)
    feed_refresh.add_argument("--gh",default="gh")
    home_import=sub.add_parser("import-home-feed",help="import actual visible signed-in GitHub Home cards; never reconstruct from REST")
    for flag in ("--input","--capture","--output"):
        home_import.add_argument(flag,required=True)
    check=sub.add_parser("validate")
    check.add_argument("file")
    args=parser.parse_args(argv)
    try:
        if args.command=="collect":
            # Validate destination before reading account data.
            checked_output_path(args.output)
            data=collect(args.date,GitHub(args.gh),args.repo,args.watch,args.topic,args.max_repos)
            write_private(args.output,data)
            print("Live report collected; source coverage:",", ".join(k+"="+v["status"] for k,v in data["sources"].items()))
        elif args.command=="import-home-feed":
            checked_output_path(args.output)
            data=validate(json.loads(Path(args.input).read_text(encoding="utf-8-sig")))
            home=validate_home_feed(json.loads(Path(args.capture).read_text(encoding="utf-8-sig")),data["account"]["login"])
            data["home_feed"]=home
            data["sources"]["home_feed"]={"status":"partial","complete":False,"scope":home["scope"],"captured_at":home["captured_at"]}
            validate(data)
            write_private(args.output,data)
            print("Home Feed imported:",len(home["items"]),"visible rows")
        elif args.command=="refresh-feed":
            checked_output_path(args.output)
            data=validate(json.loads(Path(args.input).read_text(encoding="utf-8-sig")))
            api=GitHub(args.gh)
            viewer=api.get("user")
            if str(viewer.get("login", "")).casefold()!=str(data["account"]["login"]).casefold():
                raise ValueError("refresh account differs from snapshot account")
            data.setdefault("base_captured_at",data["captured_at"])
            data["refreshed_sources"]=["feed"]
            feed=collect_feed(api,data["account"]["login"],data["edition_date"])
            put_feed(data,feed)
            data["feed_refreshed_at"]=feed["captured_at"]
            validate(data)
            write_private(args.output,data)
            print("Live received feed refreshed; source coverage:",feed["status"],"observed:",len(feed["events"]),"highlights:",len(feed["highlights"]))
        elif args.command=="refresh-discovery":
            checked_output_path(args.output)
            data=validate(json.loads(Path(args.input).read_text(encoding="utf-8-sig")))
            api=GitHub(args.gh)
            viewer=api.get("user")
            if str(viewer.get("login", "")).casefold()!=str(data["account"]["login"]).casefold():
                raise ValueError("refresh account differs from snapshot account")
            watches=args.watch or [r["repo"]+("@"+r["baseline"] if r.get("baseline") else "")
                                     for r in data.get("radar",[]) if "explicit" in r.get("watch_sources",["explicit"])]
            data.setdefault("base_captured_at",data["captured_at"])
            data["refreshed_sources"]=["radar","trending","picks"]
            data=refresh_recommendations(data,api,watches,args.topic)
            data["discovery_refreshed_at"]=data["captured_at"]
            write_private(args.output,data)
            print("Live discovery refreshed; source coverage:",", ".join(k+"="+data["sources"][k]["status"] for k in data["refreshed_sources"]))
        else:
            validate(json.loads(Path(args.file).read_text(encoding="utf-8-sig")))
            print("Live report contract valid")
        return 0
    except (ValueError,GitHubError,KeyError,TypeError,OSError) as exc:
        print("Live report failed:",type(exc).__name__,file=sys.stderr)
        return 1


if __name__=="__main__":
    raise SystemExit(main())

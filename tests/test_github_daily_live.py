"""Offline contract regressions: no credentials or private production data."""
import copy
import datetime as dt
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import github_daily_live as live

DATE="2026-01-10"
NOW=dt.datetime(2026,1,11,12,tzinfo=live.TZ)
TS="2026-01-10T10:00:00Z"
REPO="fixture/demo"
PR={"number":3,"title":"fixture change","state":"open","html_url":"https://github.com/fixture/demo/pull/3",
    "repository_url":"https://api.github.com/repos/fixture/demo","created_at":TS,"updated_at":TS,
    "pull_request":{}}


class FakeAPI:
    def __init__(self, fail_events=False, fail_runs=False):
        self.fail_events=fail_events
        self.fail_runs=fail_runs

    def get(self,path,**params):
        if path=="user":
            return {"login":"fixture","name":"Fixture","avatar_url":"https://avatars.githubusercontent.com/u/1",
                    "html_url":"https://github.com/fixture","public_repos":1,"followers":0,"following":0}
        if path=="users/fixture/events":
            if self.fail_events: raise live.GitHubError("HTTP 403")
            e={"id":"1","type":"PushEvent","repo":{"name":REPO},"created_at":TS,
               "payload":{"ref":"refs/heads/main","head":"abcd"},"public":False}
            return [e,e,{**e,"id":"2","created_at":"2026-01-10T16:00:00Z"}]
        if path in {"notifications","user/subscriptions","user/starred","users/fixture/received_events"}:
            return []
        if path=="search/issues":
            q=params["q"]
            if "is:open" in q: return {"items":[PR]}
            if "created:" in q: return {"items":[PR]}
            return {"items":[]}
        if path.endswith("/pulls/3"):
            return {"draft":False,"mergeable":False,"mergeable_state":"dirty"}
        if path.endswith("/activity"):
            return [{"id":2,"push_type":"normal","pushed_at":TS,"after":"abcd","before":"efgh"}]
        if path.endswith("/actions/runs"):
            if self.fail_runs: raise live.GitHubError("HTTP 403")
            return {"workflow_runs":[{"id":10,"workflow_id":1,"name":"CI","head_branch":"main",
                     "head_sha":"abcd","status":"completed","conclusion":"success","created_at":TS,
                     "updated_at":TS,"html_url":"https://github.com/fixture/demo/actions/runs/10"},
                    {"id":9,"workflow_id":1,"name":"CI","head_branch":"main",
                     "head_sha":"efgh","status":"completed","conclusion":"failure","created_at":"2026-01-10T09:00:00Z",
                     "updated_at":"2026-01-10T09:00:00Z"}]}
        if path.endswith("/deployments"):
            return [{"id":4,"environment":"production","created_at":TS,"sha":"abcd"}]
        if path.endswith("/deployments/4/statuses"):
            return [{"state":"success","updated_at":TS}]
        if path.endswith("/releases"):
            return [{"id":5,"tag_name":"v1","published_at":TS,"draft":False,"assets":[{}]}]
        if path=="search/repositories":
            return {"items":[]}
        if path=="repos/"+REPO:
            return {"html_url":"https://github.com/fixture/demo","stargazers_count":1}
        raise AssertionError(path)

    def viewer(self,start,end):
        return {"repositories":{"totalCount":1},"starredRepositories":{"totalCount":0},
                "contributionsCollection":{"contributionCalendar":{"weeks":[{"contributionDays":[
                    {"date":DATE,"contributionCount":2,"contributionLevel":"FIRST_QUARTILE","color":"#1a1"}]}]}}}

    def pull_review(self,repo,number):
        return {"review_decision":"CHANGES_REQUESTED","merge_state":"DIRTY","checks_state":"FAILURE"}


def report(api=None):
    with patch.object(live,"now",return_value=NOW):
        return live.collect(DATE,api or FakeAPI(),repos=[REPO],trending_loader=lambda: '<html>unavailable</html>')


class TestLive(unittest.TestCase):
    def test_home_feed_contract_and_mismatch_rejection(self):
        d=report()
        h={"source":"signed-in-home","source_url":"https://github.com/","account":"fixture",
           "captured_at":NOW.isoformat(),"scope":"first_visible_page","items":[
             {"id":"1","position":1,"repo":"fixture/demo","kind":"release","url":"https://github.com/fixture/demo/releases/tag/v1","version":"v1","occurred_at":"2026-01-11T10:00:00+08:00","caption":"visible release","occurrences":2},
             {"id":"2","position":2,"repo":"fixture/pick","kind":"recommended","url":"https://github.com/fixture/pick","caption":"visible pick"}]}
        d["home_feed"]=h
        live.validate(d)
        for change in ("identity","source","order","duplicate","future","fake_recommendation_time"):
            bad=copy.deepcopy(d); b=bad["home_feed"]
            if change=="identity": b["account"]="other"
            elif change=="source": b["source_url"]="https://api.github.com/users/fixture/received_events"
            elif change=="order": b["items"].reverse()
            elif change=="duplicate": b["items"][1].update(repo="fixture/demo",kind="activity",url=b["items"][0]["url"])
            elif change=="future": b["items"][0]["occurred_at"]="2026-01-12T10:00:00+08:00"
            else: b["items"][1]["occurred_at"]="2026-01-11T10:00:00+08:00"
            with self.subTest(change=change), self.assertRaises(ValueError):
                live.validate(b)

    def test_import_home_feed_is_private_and_preserves_rest_source(self):
        original=report()
        capture={"source":"signed-in-home","source_url":"https://github.com/","account":"fixture",
                 "captured_at":NOW.isoformat(),"scope":"first_visible_page","items":[
                    {"id":"1","position":1,"kind":"trending","repo":"fixture/pick",
                     "url":"https://github.com/fixture/pick","caption":"actual visible card"}]}
        with tempfile.TemporaryDirectory() as tmp:
            old,new,cap=(Path(tmp)/f for f in ("old.json","new.json","capture.json"))
            live.write_private(old,original)
            cap.write_text(json.dumps(capture))
            before=old.read_bytes()
            args=["import-home-feed","--input",str(old),"--capture",str(cap),"--output",str(new)]
            self.assertEqual(live.main(args),0)
            fresh=json.loads(new.read_text())
            self.assertEqual(fresh["home_feed"],capture)
            self.assertEqual(fresh["sources"]["home_feed"]["status"],"partial")
            self.assertEqual(fresh["feed"],original["feed"])
            self.assertEqual(old.read_bytes(),before)
            self.assertEqual(live.main(args),1)

    def test_expanded_home_preserves_grouped_release_and_repeated_repo(self):
        d=report()
        rows=[]
        for pos, (card,sub,kind,url) in enumerate([(1,1,"release","/releases/tag/v2"),(1,2,"release","/releases/tag/v2"),(2,1,"release","/releases/tag/v1"),(3,1,"discussion","/discussions/2"),(4,1,"star","")],1):
            row={"id":str(pos),"position":pos,"card_position":card,"sub_position":sub,"kind":kind,"repo":"fixture/demo","url":"https://github.com/fixture/demo"+url,"caption":"visible content","occurred_at":NOW.isoformat(),"time_basis":"card"}
            if kind=="release":row["version"]=url.split("/")[-1]
            rows.append(row)
        home={"source":"signed-in-home","source_url":"https://github.com/","account":"fixture","captured_at":NOW.isoformat(),"scope":"expanded_visible_pages","coverage":{"cards_observed":4,"rows_observed":5,"more_available":True},"items":rows}
        d["home_feed"]=home
        self.assertEqual(len(live.validate(d)["home_feed"]["items"]),5)
        for change in ("row_count","card_count","child_order"):
            bad=copy.deepcopy(d)
            if change=="row_count":bad["home_feed"]["coverage"]["rows_observed"]=4
            elif change=="card_count":bad["home_feed"]["coverage"]["cards_observed"]=3
            else:bad["home_feed"]["items"][1]["sub_position"]=3
            with self.subTest(change=change), self.assertRaises(ValueError):live.validate(bad)

    def test_real_contract_separates_time_windows_and_deduplicates(self):
        d=report()
        self.assertEqual(d["activity"]["counts"],{"total":1,"pushes":1,"by_type":{"PushEvent":1}})
        self.assertEqual(len(d["activity"]["repository_activities"]),1)
        self.assertEqual(d["account"]["edition_contributions"],2)
        self.assertEqual(d["inbox"]["notifications"]["unread"],0)
        self.assertEqual(d["inbox"]["open_prs"][0]["checks_state"],"FAILURE")
        self.assertEqual(d["inbox"]["open_prs"][0]["checks_url"],"https://github.com/fixture/demo/pull/3/checks")
        self.assertEqual(len(d["inbox"]["changes"]),1)
        self.assertEqual(d["project_health"]["deployments"][0]["state"],"success")
        self.assertEqual(d["project_health"]["releases"][0]["asset_count"],1)
        self.assertTrue(d["project_health"]["workflows"][0]["latest_for_branch"])
        self.assertFalse(d["project_health"]["workflows"][1]["latest_for_branch"])
        self.assertEqual(d["project_health"]["workflows"][0]["health_state"],"passing_current")
        self.assertEqual(d["project_health"]["workflows"][1]["health_state"],"recovered")
        self.assertEqual(d["project_health"]["workflows"][1]["recovered_by"]["id"],10)
        self.assertEqual(d["project_health"]["workflows"][1]["workflow_id"],1)
        self.assertFalse(d["synthetic"])
        self.assertEqual(d["sources"]["trending"]["status"],"unavailable")
        self.assertEqual(d["trending_top_5"],[])
        live.validate(d)

    def test_current_failure_jobs_are_bounded_and_owned(self):
        class FailureAPI(FakeAPI):
            def __init__(self):
                super().__init__(); self.jobs=[]
            def get(self,path,**params):
                if path.endswith("/actions/runs"):
                    return {"workflow_runs":[{"id":20+i,"workflow_id":20+i,"name":"fixture CI", "head_branch":"main",
                        "status":"completed","conclusion":"failure","created_at":TS,"updated_at":TS} for i in range(6)]
                               + [{"id":80,"workflow_id":80,"head_branch":"main","status":"completed","conclusion":"cancelled",
                                   "created_at":TS,"updated_at":TS},
                                  {"id":81,"workflow_id":81,"head_branch":"main","status":"in_progress","conclusion":None,
                                   "created_at":TS,"updated_at":TS}]}
                if path.endswith("/jobs"):
                    self.jobs.append(path)
                    return {"total_count":1,"jobs":[{"name":"Build", "conclusion":"failure",
                          "html_url":"https://github.com/fixture/demo/actions/runs/20/job/1",
                          "steps":[{"name":"Install","conclusion":"success"},{"name":"Compile","conclusion":"failure"}]}]}
                return super().get(path,**params)
        api=FailureAPI()
        with patch.object(live,"now",return_value=NOW):
            d=live.collect(DATE,api,repos=["upstream/project",REPO],trending_loader=lambda:'<html/>')
        self.assertEqual(len(api.jobs),5)
        self.assertTrue(all("repos/fixture/demo/" in endpoint for endpoint in api.jobs))
        owned=[row for row in d["project_health"]["workflows"] if row["repo"]==REPO]
        self.assertEqual(sum(r["health_state"]=="failing_current" for r in owned),6)
        details=[r for r in owned if r["failed_job"]]
        self.assertEqual(len(details),5)
        self.assertEqual(details[0]["failed_job"]["step"],"Compile")
        self.assertEqual([r for r in owned if r["id"]==80][0]["health_state"],"neutral_current")
        self.assertEqual([r for r in owned if r["id"]==81][0]["health_state"],"pending_current")

    def test_radar_only_real_current_period_with_partial_source(self):
        class RadarAPI(FakeAPI):
            def get(self,path,**params):
                if path.startswith("repos/watch/"):
                    repo="/".join(path.split("/")[1:3]);suffix=path[len("repos/"+repo):]
                    if suffix=="":return {"default_branch":"main","pushed_at":"2024-01-02T00:00:00Z"}
                    if suffix=="/commits/main":return {"sha":"old-head"}
                    if suffix=="/activity":
                        if repo=="watch/quiet":return []
                        return [{"id":1,"pushed_at":TS,"push_type":"normal","after":"new"},
                                {"id":2,"pushed_at":"2024-01-02T00:00:00Z","push_type":"normal","after":"ancient"},
                                {"id":3,"pushed_at":"2026-01-11T05:00:00Z","push_type":"normal","after":"future"}]
                    if suffix=="/releases":
                        if repo=="watch/quiet":return []
                        return [{"id":11,"published_at":"2026-01-11T03:00:00Z","tag_name":"v2","draft":False},
                                {"id":12,"published_at":"2025-12-31T00:00:00Z","tag_name":"v1","draft":False}]
                    if suffix=="/pulls":
                        if repo=="watch/partial":raise live.GitHubError("HTTP 403")
                        if repo=="watch/quiet":return []
                        return [{"id":21,"number":1,"created_at":"2025-12-01T00:00:00Z","merged_at":TS,"title":"Merged"}]
                return super().get(path,**params)
        with patch.object(live,"now",return_value=NOW):
            d=live.collect(DATE,RadarAPI(),repos=[REPO],watches=["watch/active","watch/quiet","watch/partial"],trending_loader=lambda:'<html/>')
        active,quiet,partial=d["radar"]
        self.assertEqual(active["latest_sha"],"old-head")
        self.assertEqual(active["edition_update_count"],2)
        self.assertEqual(active["capture_day_update_count"],1)
        self.assertEqual({r["kind"] for r in active["updates"]},{"repository_normal","release","pr_merged"})
        self.assertEqual(quiet["edition_update_count"],0)
        self.assertEqual(quiet["updates_status"],"ok")
        self.assertEqual(partial["updates_status"],"partial")
        self.assertIsNone(partial["edition_update_count"])
        self.assertEqual(partial["observed_edition_updates"],1)
        bad=copy.deepcopy(d);bad["radar"][0]["updates"][0]["occurred_at"]="2024-01-01T00:00:00Z"
        with self.assertRaisesRegex(ValueError,"outside its claimed period"):live.validate(bad)

    def test_official_board_order_and_distinct_topic_round_robin(self):
        names=["official/first","official/second","official/third","official/fourth","official/fifth"]+["official/repo"+str(i) for i in range(6,12)]
        html="".join("<article class='Box-row'><h2><a href='/"+name+"'>"+name+"</a></h2><div>1,234 stars today</div></article>" for name in names)
        class RecommendationAPI(FakeAPI):
            def get(self,path,**params):
                if path.startswith("repos/official/"):
                    repo=path[len("repos/"):]
                    return {"html_url":"https://github.com/"+repo,"stargazers_count":names.index(repo)*100}
                if path=="search/repositories":
                    topic=params["q"].split()[0].split(":")[1]
                    def candidate(repo):return {"full_name":repo,"pushed_at":TS,"stargazers_count":10,"private":False}
                    return {"items":[candidate("official/first"),candidate("official/repo11"),candidate("shared/"+topic),{**candidate("empty/new"),"stargazers_count":0},candidate("shared/common"),
                                      candidate("shared/backup-"+topic)]}
                return super().get(path,**params)
        with patch.object(live,"now",return_value=NOW):
            d=live.collect(DATE,RecommendationAPI(),repos=[REPO],trending_loader=lambda:html)
        self.assertEqual([x["repo"] for x in d["trending"]],names)
        self.assertEqual([x["rank"] for x in d["trending"]],list(range(1,12)))
        self.assertEqual([x["repo"] for x in d["trending_top_5"]],names[:5])
        self.assertEqual(d["trending_board"]["total_rows_observed"],11)
        self.assertFalse(d["trending_board"]["truncated"])
        self.assertEqual([x["rank"] for x in d["trending_top_5"]],list(range(1,6)))
        self.assertEqual(d["trending_top_5"][0]["stars_today"],1234)
        self.assertEqual(len(d["trending_top_5"][0]["source_sha256"]),64)
        picks=d["curated_picks"]
        self.assertEqual(len(picks),5)
        self.assertEqual({x["topic"] for x in picks},set(live.TOPIC_WORKFLOWS))
        self.assertFalse({x["repo"] for x in picks}&set(names))
        self.assertEqual(len({x["repo"] for x in picks}),5)
        self.assertTrue(all(x["matched_workflow"] and x["selection_evidence"] for x in picks))
        self.assertTrue(all(x["stars"]>=10 and "stars:>=10" in x["selection_evidence"][0]["query"] for x in picks))
        bad=copy.deepcopy(d);bad["trending"].reverse();bad["trending_top_5"]=bad["trending"][:5]
        with self.assertRaisesRegex(ValueError,"ranks"):live.validate(bad)
        bad=copy.deepcopy(d);bad["curated_picks"][0]["repo"]=names[0]
        with self.assertRaisesRegex(ValueError,"duplicate recommendation"):live.validate(bad)

    def test_official_full_board_cap_discloses_truncation_and_excludes_hidden_rank(self):
        names=["official/repo"+str(i) for i in range(1,52)]
        html="".join("<article class='Box-row'><h2><a href='/"+name+"'>"+name+"</a></h2></article>" for name in names)
        class BoardAPI(FakeAPI):
            def get(self,path,**params):
                if path.startswith("repos/official/"):return {"stargazers_count":100}
                if path=="search/repositories":
                    return {"items":[{"full_name":names[-1],"pushed_at":TS,"stargazers_count":100}]}
                return super().get(path,**params)
        with patch.object(live,"now",return_value=NOW):
            d=live.collect(DATE,BoardAPI(),repos=[REPO],trending_loader=lambda:html)
        self.assertEqual(len(d["trending"]),50)
        self.assertEqual(d["trending"][-1]["rank"],50)
        self.assertEqual(d["trending_board"]["total_rows_observed"],51)
        self.assertTrue(d["trending_board"]["truncated"])
        self.assertEqual(d["sources"]["trending"]["status"],"partial")
        self.assertEqual(d["curated_picks"],[])
        bad=copy.deepcopy(d);bad["trending_board"]["truncated"]=False
        with self.assertRaisesRegex(ValueError,"truncation"):live.validate(bad)

    def test_watch_discovery_is_bounded_and_preserves_source_provenance(self):
        class DiscoveryAPI:
            def get(self,path,**params):
                self.assertions=(params["per_page"],params["page"])
                def row(name,ts=TS,archived=False):return {"full_name":name,"pushed_at":ts,"archived":archived}
                if path=="user/subscriptions":
                    return [row("watch/explicit"),row("watch/both"),row("fixture/own"),row("watch/archived",archived=True),
                            row("watch/old","2020-01-01T00:00:00Z"),row("watch/one"),row("watch/two"),row("watch/three"),row("watch/four")]
                if path=="user/starred":
                    return [row("watch/both"),row("watch/latest","2026-01-11T03:00:00Z")]
                raise AssertionError(path)
        api=DiscoveryAPI()
        rows,coverage=live.discover_watches(api,"fixture",["watch/explicit@pinned"],live.window(DATE)[0],NOW)
        by_name={r["repo"]:r for r in rows}
        self.assertEqual(len(rows),5)
        self.assertEqual(by_name["watch/explicit"]["baseline"],"pinned")
        self.assertEqual(by_name["watch/explicit"]["watch_sources"],["explicit","subscribed"])
        self.assertEqual(by_name["watch/both"]["watch_sources"],["subscribed","starred"])
        self.assertIn("watch/latest",by_name)
        self.assertNotIn("fixture/own",by_name)
        self.assertNotIn("watch/archived",by_name)
        self.assertNotIn("watch/old",by_name)
        self.assertEqual(coverage["status"],"partial")
        self.assertTrue(coverage["selection_truncated"])
        self.assertEqual(coverage["automatic_selected"],4)
        self.assertEqual(api.assertions,(100,1))
        rows,coverage=live.discover_watches(api,"fixture",["watch/repo"+str(i) for i in range(15)],live.window(DATE)[0],NOW)
        self.assertEqual(len(rows),12)
        self.assertEqual(coverage["automatic_selected"],0)
        self.assertTrue(coverage["explicit_capped"])

    def test_refresh_cli_keeps_original_and_non_discovery_sources(self):
        original=report()
        later=NOW+dt.timedelta(minutes=30)
        actual_refresh=live.refresh_recommendations
        def refresh(data,api,watches,topics):
            return actual_refresh(data,api,watches,topics,lambda:'<html/>')
        with tempfile.TemporaryDirectory() as tmp:
            old=Path(tmp)/"old.json"; new=Path(tmp)/"refresh.json"
            live.write_private(old,original)
            before=old.read_bytes()
            with patch.object(live,"GitHub",return_value=FakeAPI()), patch.object(live,"now",return_value=later),patch.object(live,"refresh_recommendations",side_effect=refresh):
                self.assertEqual(live.main(["refresh-discovery","--input",str(old),"--output",str(new)]),0)
                self.assertEqual(live.main(["refresh-discovery","--input",str(old),"--output",str(new)]),1)
            d=json.loads(new.read_text())
            self.assertEqual(old.read_bytes(),before)
            self.assertEqual(d["base_captured_at"],original["captured_at"])
            self.assertEqual(d["discovery_refreshed_at"],live.iso(later))
            self.assertEqual(d["refreshed_sources"],["radar","trending","picks"])
            for key in original["sources"]:
                if key not in d["refreshed_sources"]:self.assertEqual(d["sources"][key],original["sources"][key])
            self.assertEqual(d["activity"],original["activity"])
            class Other(FakeAPI):
                def get(self,path,**params):
                    return {"login":"wrong"} if path=="user" else super().get(path,**params)
            refused=Path(tmp)/"refused.json"
            with patch.object(live,"GitHub",return_value=Other()):
                self.assertEqual(live.main(["refresh-discovery","--input",str(old),"--output",str(refused)]),1)
            self.assertFalse(refused.exists())

    def test_received_feed_highlights_latest_real_title_and_window(self):
        def event(id,repo,typ,ts=TS,payload=None,actor="followed-user"):
            return {"id":str(id),"type":typ,"created_at":ts,"actor":{"login":actor},"repo":{"name":repo},"payload":payload or {}}
        fresh="2026-01-11T03:50:00Z";older_today="2026-01-11T03:00:00Z"
        rows=[event(1,"follow/project","PullRequestEvent",fresh,{"action":"opened","number":3}),
              event(2,"follow/project","PullRequestEvent",older_today,{"action":"opened","number":2,"pull_request":{"title":"older same repo"}}),
              event(3,"follow/tool","PushEvent",older_today,{"head":"abcdef123","ref":"refs/heads/main"}),
              event(4,"follow/old","IssuesEvent",TS,{"action":"opened","issue":{"number":1,"title":"yesterday issue"}}),
              event(5,"follow/popular","WatchEvent",fresh,{"action":"started"}),
              event(6,"follow/popular","ForkEvent",older_today),
              event(7,"follow/noise","IssuesEvent",fresh,{"action":"labeled","issue":{"number":7}},actor="github-actions[bot]"),
              event(8,"follow/ancient","PullRequestEvent","2025-01-01T00:00:00Z",{"action":"opened","number":1}),
              event(9,"follow/future","PullRequestEvent","2026-01-11T05:00:00Z",{"action":"opened","number":1}),
              event(1,"follow/project","PullRequestEvent",fresh,{"action":"opened","number":3})]
        class FeedAPI(FakeAPI):
            def __init__(self):super().__init__();self.details=[]
            def get(self,path,**params):
                if path=="users/fixture/received_events":return rows
                if path=="repos/follow/project/pulls/3":self.details.append(path);return {"title":"Actual pull request title"}
                if path=="repos/follow/tool/commits/abcdef123":self.details.append(path);return {"commit":{"message":"Actual commit subject\nDetails"}}
                return super().get(path,**params)
        api=FeedAPI()
        with patch.object(live,"now",return_value=NOW):
            feed=live.collect_feed(api,"fixture",DATE)
        self.assertEqual([x["repo"] for x in feed["highlights"]],["follow/project","follow/tool","follow/old"])
        self.assertEqual([x["title"] for x in feed["highlights"]],["Actual pull request title","Actual commit subject","yesterday issue"])
        self.assertEqual(feed["highlights"][0]["title_source"],"api")
        self.assertEqual(feed["highlights"][0]["occurred_at"],fresh)
        self.assertEqual(len(api.details),2)
        self.assertEqual(len(feed["edition_events"]),1)
        self.assertEqual(len(feed["capture_day_events"]),5)
        self.assertEqual(feed["engagement"][0]["stars"],1)
        self.assertEqual(feed["engagement"][0]["forks"],1)
        self.assertEqual(feed["coverage"]["ignored_noise"],1)
        self.assertEqual(feed["coverage"]["outside_window"],2)
        self.assertEqual(feed["coverage"]["edition_status"],"ok")
        self.assertEqual(feed["coverage"]["capture_day_status"],"partial")
        d=report();live.put_feed(d,feed);live.validate(d)
        bad=copy.deepcopy(d);bad["feed"]["highlights"].reverse()
        with self.assertRaisesRegex(ValueError,"highlight"):live.validate(bad)

    def test_received_feed_caps_three_pages_and_never_invents_zero(self):
        class Full:
            def __init__(self,fail=False):self.pages=[];self.fail=fail
            def get(self,path,**params):
                self.pages.append(params["page"])
                if self.fail:raise live.GitHubError("HTTP 403")
                return [{"id":str(params["page"]*100+i),"type":"WatchEvent","created_at":TS,"actor":{"login":"user"},"repo":{"name":"follow/project"},"payload":{"action":"started"}} for i in range(100)]
        with patch.object(live,"now",return_value=NOW):
            api=Full();feed=live.collect_feed(api,"fixture",DATE)
            missing=live.collect_feed(Full(fail=True),"fixture",DATE)
        self.assertEqual(api.pages,[1,2,3])
        self.assertEqual(feed["coverage"]["visible_records"],300)
        self.assertFalse(feed["coverage"]["api_page_complete"])
        self.assertEqual(feed["coverage"]["edition_status"],"partial")
        self.assertEqual(feed["highlights"],[])
        self.assertEqual(feed["engagement"][0]["stars"],300)
        self.assertEqual(missing["status"],"unavailable")
        self.assertEqual(missing["coverage"]["edition_status"],"unavailable")
        self.assertEqual(missing["coverage"]["pages_read"],0)

    def test_refresh_feed_isolates_other_sources_and_checks_identity(self):
        original=report();later=NOW+dt.timedelta(minutes=45)
        with tempfile.TemporaryDirectory() as tmp:
            old=Path(tmp)/"old.json";new=Path(tmp)/"feed.json"
            live.write_private(old,original);before=old.read_bytes()
            with patch.object(live,"GitHub",return_value=FakeAPI()),patch.object(live,"now",return_value=later):
                self.assertEqual(live.main(["refresh-feed","--input",str(old),"--output",str(new)]),0)
                self.assertEqual(live.main(["refresh-feed","--input",str(old),"--output",str(new)]),1)
            refreshed=json.loads(new.read_text())
            self.assertEqual(old.read_bytes(),before)
            self.assertEqual(refreshed["captured_at"],original["captured_at"])
            self.assertEqual(refreshed["feed_refreshed_at"],live.iso(later))
            self.assertEqual(refreshed["refreshed_sources"],["feed"])
            for key in original["sources"]:
                if key!="feed":self.assertEqual(refreshed["sources"][key],original["sources"][key])
            self.assertEqual(refreshed["radar"],original["radar"])
            class Other(FakeAPI):
                def get(self,path,**params):return {"login":"other"} if path=="user" else super().get(path,**params)
            refused=Path(tmp)/"wrong.json"
            with patch.object(live,"GitHub",return_value=Other()):
                self.assertEqual(live.main(["refresh-feed","--input",str(old),"--output",str(refused)]),1)
            self.assertFalse(refused.exists())

    def test_unavailable_not_zero_and_scope(self):
        d=report(FakeAPI(fail_events=True,fail_runs=True))
        self.assertIsNone(d["activity"]["counts"]["total"])
        self.assertEqual(d["sources"]["events"]["status"],"unavailable")
        self.assertEqual(d["sources"]["workflows"]["status"],"unavailable")
        self.assertIn("not all owned",d["project_health"]["coverage_scope"])
        self.assertEqual(d["project_health"]["workflows"],[])

    def test_rejects_tampering(self):
        d=report()
        for mutation in (
            lambda x:x.update(synthetic=True),
            lambda x:x["activity"]["counts"].update(total=99),
            lambda x:x["activity"]["events"].append(copy.deepcopy(x["activity"]["events"][0])),
            lambda x:x["activity"]["events"][0].update(occurred_at="2026-01-10T16:00:00Z"),
            lambda x:x["sources"]["events"].update(complete=False),
            lambda x:x["account"]["calendar"].update(total=99)):
            bad=copy.deepcopy(d); mutation(bad)
            with self.assertRaises(ValueError):live.validate(bad)

    def test_cli_collect_validate_no_repo_write(self):
        d=report()
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"live.json"
            with patch.object(live,"collect",return_value=d):
                self.assertEqual(live.main(["collect","--date",DATE,"--output",str(p)]),0)
            self.assertEqual(live.main(["validate",str(p)]),0)
            self.assertEqual(json.loads(p.read_text())["edition_date"],DATE)
            before=p.read_bytes()
            with self.assertRaises(ValueError):live.write_private(p,d)
            self.assertEqual(p.read_bytes(),before)
            other=Path(tmp)/"other-checkout"
            (other/".git").mkdir(parents=True)
            (other/".git"/"HEAD").write_text("ref: refs/heads/main")
            with self.assertRaises(ValueError):live.write_private(other/"private.json",d)
        with self.assertRaises(ValueError):live.write_private(live.ROOT/"never-write.json",d)

    def test_review_null_is_not_failure_and_missing_pr_is_unavailable(self):
        gh=live.GitHub()
        with patch.object(gh,"_run",return_value={"data":{"repository":{"pullRequest":{
                "reviewDecision":None,"mergeStateStatus":"UNKNOWN","commits":{"nodes":[]}}}}}):
            self.assertEqual(gh.pull_review(REPO,3),{"review_decision":None,"merge_state":"UNKNOWN","checks_state":None})
        with patch.object(gh,"_run",return_value={"data":{"repository":{"pullRequest":None}}}):
            with self.assertRaises(live.GitHubError):gh.pull_review(REPO,3)

    def test_readonly_client_and_no_leak_from_failure(self):
        from subprocess import CompletedProcess
        with patch.object(live.subprocess,"run",return_value=CompletedProcess([],1,"","token=secret HTTP 403")) as run:
            with self.assertRaisesRegex(live.GitHubError,"HTTP 403"):
                live.GitHub().get("user")
            command=run.call_args.args[0]
            self.assertIn("GET",command)
            self.assertIn("github.com",command)
            self.assertNotIn("token=secret",str(command))


if __name__=="__main__":
    unittest.main()

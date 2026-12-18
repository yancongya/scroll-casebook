import json
import os
from pathlib import Path
import sys
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
import render_github_daily as render


def fixture():
    return {"schema":"scroll.github-daily.live/v1","synthetic":False,"edition_date":"2026-12-17",
            "captured_at":"2026-12-18T08:00:00+08:00",
            "account":{"login":"example","name":"<script>unsafe</script>","owned_repos":8,"public_repos":4,
                       "edition_contributions":0,"calendar":{"days":[{"date":"2026-12-17","count":0,"level":"NONE"}]}},
            "sources":{"events":{"status":"partial","complete":False,"scope":"<img src=x>"}},
            "inbox":{"notifications":{"unread":None},"open_prs":[{"repo":"example/tool","number":4,"title":"A <B>","merge_state":"dirty","url":"javascript:alert(1)"}]},
            "activity":{"counts":{"total":2,"by_type":{"PushEvent":2}},
                        "events":[{"type":"PushEvent","occurred_at":"2026-12-17T03:00:00Z"}],
                        "projects":[{"repo":"example/very-long-repository-name-overflow-guard","event_count":2,"push_count":2,"url":"https://github.com/example/tool"}]},
            "project_health":{"workflows":[{"repo":"example/tool","name":"Test","conclusion":"failure","in_edition":True,"branch":"main","url":"https://github.com/example/tool/actions/runs/1"}],"deployments":[],"releases":[]},
            "radar":[{"repo":"example/other","status":"unknown_baseline"}],
            "trending_top_5":[{"repo":"example/tool","description":"EXACT_OFFICIAL_DESCRIPTION_DO_NOT_RENDER","url":"https://github.com/example/tool","stars":4}],
            "curated_picks":[]}

class GitHubVisualTest(unittest.TestCase):
    def test_demo_and_live_share_layout_and_do_not_fake_missing_data(self):
        demo=render.render_bundle()
        live=render.render_bundle(focus="auto",live=fixture())
        self.assertTrue(demo["json"]["synthetic"])
        self.assertFalse(live["json"]["synthetic"])
        for x in (demo,live):
            for cls in ("year-grid","half-grid","heat-block","health","profile","activity","picks","signature"):
                self.assertIn(cls,x["html"])
        self.assertIn("未采集",live["html"])
        self.assertIn("数据未确认",live["html"])
        self.assertNotIn("EXACT_OFFICIAL_DESCRIPTION_DO_NOT_RENDER",live["html"])
        self.assertIn("当前失败",live["html"])
        self.assertIn("&lt;script&gt;unsafe",live["html"])
        self.assertNotIn('href="javascript:',live["html"])
        self.assertIn("https://github.com/example/tool/actions/runs/1",live["html"])
        self.assertNotIn("合成演示 · 非真实日报",live["html"])
        self.assertIn("已取得可见事件 2",live["html"])

    def test_recovered_is_not_an_alert_and_trending_shows_capture_date(self):
        snapshot=fixture()
        snapshot["project_health"]["workflows"][0]["health_state"]="recovered"
        snapshot["sources"]["trending"]={"status":"ok","complete":True,"scope":"official",
                                          "captured_at":"2026-12-18T10:20:00+08:00"}
        html=render.render_bundle(live=snapshot)["html"]
        self.assertIn("成功及已恢复不列",html)
        self.assertNotIn("当前失败",html)
        self.assertIn("2026-12-18 采集 · 非日报日期回溯",html)
        self.assertLess(html.index('class="summary"'), html.index('class="heatbox"'))
        self.assertIn("https://github.com/trending?since=daily",html)

    def test_same_ci_and_deployment_run_collapsed(self):
        snap=fixture()
        snap["project_health"]["deployments"]=[{"repo":"example/tool",
            "environment":"github-pages","state":"failure","ref":"main",
            "updated_at":"2026-12-17T10:00:00Z","latest_for_environment":True,
            "url":"https://github.com/example/tool/actions/runs/1/job/9"}]
        rows=render.health_problems(snap)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0][3],"CI + 部署")
        self.assertEqual(rows[0][4],"当前失败")

    def test_home_has_priority_and_page_order(self):
        data=fixture()
        data["feed"]={"highlights":[{"id":"old","repo":"example/stale"}]}
        data["home_feed"]={"captured_at":"2026-12-18T08:00:00+08:00","items":[
            {"id":"1","repo":"example/release","version":"v2","kind":"release","occurred_at":"2026-12-18T07:00:00+08:00","url":"https://github.com/example/release/releases/tag/v2","caption":"visible release","occurrences":2},
            {"id":"2","repo":"example/pick","kind":"recommended","url":"https://github.com/example/pick","caption":"visible pick"}]}
        html=render.visual_radar(data,{},None)
        self.assertIn("GitHub Home",html)
        self.assertIn("v2 ×2",html)
        self.assertIn("推荐",html)
        self.assertLess(html.index("example/release"),html.index("example/pick"))
        self.assertNotIn("example/stale",html)
        self.assertNotIn("example/other",html)

    def test_expanded_home_does_not_collapse_distinct_versions_or_stars(self):
        data=fixture()
        rows=[]
        for pos, (card,sub,kind,url,version) in enumerate([(1,1,"release","/releases/tag/v2","v2"),(1,2,"release","/releases/tag/v2","v2"),(2,1,"release","/releases/tag/v1","v1"),(3,1,"discussion","/discussions/2",""),(4,1,"star","","")],1):
            rows.append({"id":str(pos),"position":pos,"card_position":card,"sub_position":sub,"kind":kind,"repo":"example/tool","url":"https://github.com/example/tool"+url,"caption":"visible content","occurred_at":"2026-12-18T07:00:00+08:00","time_basis":"card","version":version})
        data["home_feed"]={"scope":"expanded_visible_pages","captured_at":"2026-12-18T08:00:00+08:00","coverage":{"cards_observed":4,"rows_observed":5,"more_available":True},"items":rows}
        html=render.visual_home_feed(data,None)
        self.assertIn("4 张原卡片 · 5 条原始记录",html)
        self.assertEqual(html.count('class="home-repo"'),1)
        self.assertIn("v2 +1 ×2",html)
        self.assertIn("★",html)
        self.assertIn("讨论",html)
        self.assertIn('title="v2 / v1"',html)
        self.assertIn("/releases/tag/v2",html)
        self.assertEqual(len(data["home_feed"]["items"]),5)
        editorial={"sections":{"radar":{"paragraphs":["版本变化｜修复关键问题"],"evidence":["https://github.com/example/tool/releases/tag/v2"]}}}
        html=render.visual_home_feed(data,editorial)
        self.assertIn('class="home-insight"',html)
        self.assertIn("版本变化",html)
        self.assertIn("修复关键问题",html)
        self.assertNotIn("visible content",html)

    def test_distinct_compact_components_preserve_meaningful_sources(self):
        snap=fixture()
        inbox=render.visual_inbox(snap,{},None)
        self.assertIn("desk-counts",inbox)
        self.assertIn("desk-token-flow",inbox)
        self.assertIn("冲突",inbox)
        self.assertNotIn("A &lt;B&gt;",inbox)
        health=render.visual_health(snap)
        self.assertIn("incident-line",health)
        self.assertIn("当前失败",health)
        self.assertIn("https://github.com/example/tool/actions/runs/1",health)
        activity=render.visual_activity(snap)
        self.assertIn("activity-analytics",activity)
        self.assertIn("hours",activity)
        self.assertIn("repo-progress",activity)
        ranking=[{"name":"example/tool","rankLabel":"#01","url":"https://github.com/example/tool","starsToday":12,"categoryZh":"开发"}]
        edits={"sections":{"trending":[{"repo":"example/tool","description":"今日热榜项目"}],"picks":[{"repo":"example/tool","description":"项目介绍","reason":"适合工具开发"}]}}
        trends=render.ranking_html(ranking,snap,edits,"trending",True)
        picks=render.ranking_html(ranking,snap,edits,"picks",True)
        self.assertIn("trend-strip",trends)
        self.assertIn("trend-meter",trends)
        self.assertIn("今日热榜项目",trends)
        self.assertIn("pick-ticket",picks)
        self.assertIn("适合工具开发",picks)
        self.assertNotIn("trend-strip",picks)

    def test_banner_title_and_workbench_are_merged_without_losing_data(self):
        snap=fixture()
        html=render.render_bundle(live=snap)["html"]
        banner=html.split('class="report-banner"',1)[1].split('class="identity"',1)[0]
        self.assertIn("GitHub 日报",banner)
        self.assertIn('class="edition banner-edition"',banner)
        self.assertIn('class="mast-art"',banner)
        self.assertNotIn('class="chapter desk"',html)
        combined=html.split('class="chapter activity" data-section="activity inbox"',1)[1].split('class="chapter health"',1)[0]
        self.assertIn("activity-workbench",combined)
        self.assertIn("收件箱与 PR",combined)
        self.assertIn("desk-token",combined)
        self.assertIn("activity-analytics",combined)
        self.assertIn("merged-activity-editorial",combined)
        self.assertEqual(combined.count("✦ Agent 解读"),1)
        self.assertIn('dataset.section.split(" ").includes(f)',html)
        self.assertIn('class="chapter radar"',html)
        self.assertIn('class="chapter trending"',html)

    def test_account_metrics_are_four_semantic_cards_in_one_grid(self):
        snap=fixture()
        snap["account"].update(owned_repos=196,public_repos=88,followers=5,following=2,starred_repos=181)
        html=render.render_bundle(live=snap)["html"]
        panel=html.split('<dl class="profile">',1)[1].split("</dl>",1)[0]
        for kind,value in (("repos",196),("followers",5),("following",2),("starred",181)):
            self.assertIn('stat-card stat-'+kind,panel)
            self.assertIn(f"<dd>{value}</dd>",panel)
        self.assertEqual(panel.count('class="stat-icon"'),4)
        self.assertIn("公开 88",panel)
        self.assertIn("grid-template-columns:repeat(4,minmax(0,1fr))",html)

    def test_invalid_live_schema(self):
        with self.assertRaises(ValueError):
            render.render_bundle(live={"schema":"unknown","synthetic":True})

    def test_avatar_requires_local_verified_raster(self):
        with tempfile.TemporaryDirectory() as tmp:
            from PIL import Image
            p=Path(tmp)/"test.png"
            Image.new("RGB",(8,8),"green").save(p)
            html=render.render_bundle(live=fixture(),avatar_file=p)["html"]
            self.assertIn("src=\"data:image/png;base64,",html)
            p.write_text("<svg/>")
            with self.assertRaises(Exception):
                render.render_bundle(live=fixture(),avatar_file=p)

    def test_editorial_is_edition_bound_and_evidence_checked(self):
        snapshot=fixture()
        editorial={"edition_date":snapshot["edition_date"],"headline":"重点 <X>","paragraphs":["按已有 CI 记录核对。"],"evidence":["https://github.com/example/tool/actions/runs/1"]}
        result=render.render_bundle(live=snapshot,editorial=editorial)
        self.assertIn("AI 晨读 · Agent 编辑",result["html"])
        self.assertIn("重点 &lt;X&gt;",result["html"])
        self.assertEqual(result["json"]["editorial"],editorial)
        self.assertNotIn("AI 晨读 · Agent 编辑",render.render_bundle(live=snapshot)["html"])
        with self.assertRaises(ValueError):
            render.render_bundle(live=snapshot,editorial={**editorial,"edition_date":"2026-12-16"})
        with self.assertRaises(ValueError):
            render.render_bundle(live=snapshot,editorial={**editorial,"evidence":["https://github.com/other/unobserved"]})
        with self.assertRaises(ValueError):
            render.render_bundle(live=snapshot,editorial={**editorial,"evidence":["javascript:alert(1)"]})

    def test_visual_card_system_and_coverage_compaction(self):
        snapshot=fixture()
        snapshot["project_health"]["workflows"] *= 7
        result=render.render_bundle(live=snapshot)
        for cls in ("account-card", "health-digest", "digest-table", "mini-badge",
                    "hourly-card", "repo-card", "activity-total", "heatbox", "coverage-grid", "coverage-details"):
            self.assertIn(cls,result["html"])
        self.assertIn("已核实 1 项", result["html"])
        self.assertIn("原始记录见 report.json",result["html"])
        self.assertIn("采集范围说明",result["html"])
        self.assertEqual(len(result["json"]["project_health"]["workflows"]),7)

    def test_complete_editorial_requires_sections_and_original_repo_evidence(self):
        snap=fixture()
        snap["inbox"]["open_prs"][0]["url"]="https://github.com/example/tool/pull/4"
        proof="https://github.com/example/tool/actions/runs/1"
        repo="https://github.com/example/tool"
        draft={"edition_date":snap["edition_date"],"headline":"核对","paragraphs":["重点"],"evidence":[proof],
               "sections":{"inbox":{"paragraphs":["需核对 PR 冲突。"],"evidence":["https://github.com/example/tool/pull/4"]},
                           "health":{"paragraphs":["当前测试需要核对。"],"evidence":[proof]},
                           "activity":{"paragraphs":["有两次可见推送。"],"evidence":[repo]},
                           "radar":{"paragraphs":[],"evidence":[]},
                           "trending":[{"repo":"example/tool","description":"Agent 自然中文介绍","evidence":[repo]}],"picks":[]}}
        out=render.render_bundle(live=snap,editorial=draft,require_editorial=True)
        self.assertIn("Agent 自然中文介绍",out["html"])
        self.assertNotIn("EXACT_OFFICIAL_DESCRIPTION_DO_NOT_RENDER",out["html"])
        self.assertIn("当前测试需要核对。",out["html"])
        broken={**draft,"sections":{**draft["sections"],"trending":[]}}
        with self.assertRaises(ValueError):
            render.render_bundle(live=snap,editorial=broken,require_editorial=True)
        with self.assertRaises(ValueError):
            render.render_bundle(live=snap,editorial={**draft,"sections":{}},require_editorial=True)
        with self.assertRaises(ValueError):
            render.render_bundle(live=snap,editorial={**draft,"sections":{**draft["sections"],"inbox":{"paragraphs":[],"evidence":[]}}},require_editorial=True)
        with self.assertRaises(ValueError):
            render.render_bundle(live=snap,editorial={**draft,"sections":{**draft["sections"],"health":{"paragraphs":["错误证据"],"evidence":[repo]}}})

    def test_external_health_and_success_do_not_render_and_radar_only_fresh_events(self):
        snap=fixture()
        snap["project_health"]["workflows"] += [
            {"repo":"external/bad","name":"foreign","branch":"main","in_edition":True,"conclusion":"failure","url":"https://github.com/external/bad/actions/runs/5"},
            {"repo":"example/success","name":"success-mark","branch":"main","in_edition":True,"conclusion":"success","url":"https://github.com/example/success/actions/runs/6"},
            {"repo":"example/old-recovered","name":"recovered-mark","branch":"main","in_edition":True,"health_state":"recovered","conclusion":"failure","url":"https://github.com/example/old-recovered/actions/runs/7"}]
        snap["radar"]=[{"repo":"upstream/fresh","url":"https://github.com/upstream/fresh","latest_sha":"DEAD_OLD_SHA","updates":[{"title":"本日新提交","period":"edition","kind":"commit","occurred_at":"2026-12-17T10:00:00+08:00","url":"https://github.com/upstream/fresh/commit/123"}],"updates_status":"ok","edition_update_count":1,"capture_day_update_count":0},
                       {"repo":"upstream/quiet","updates_status":"ok","edition_update_count":0,"capture_day_update_count":0}]
        out=render.render_bundle(live=snap)["html"]
        for absent in ("external/bad","success-mark","recovered-mark","DEAD_OLD_SHA"):
            self.assertNotIn(absent,out)
        self.assertNotIn("本日新提交",out)
        self.assertIn("https://github.com/upstream/fresh/commit/123",out)
        self.assertIn("昨日 1 · 今日 0",out)
        self.assertIn("无新动态 <strong>1",out)
        self.assertIn("冲突",out)

    def test_received_feed_primary_not_stale_repo_counts(self):
        snap=fixture()
        repo_url="https://github.com/example/recent/pull/7"
        snap["feed"]={"status":"partial","captured_at":"2026-12-18T11:20:00+08:00",
          "highlights":[{"id":"evt-7","repo":"example/recent","kind":"pr_opened","actor":"human",
                          "occurred_at":"2026-12-18T03:19:00Z","url":repo_url,"period":"capture_day"}]}
        snap["radar"]=[{"repo":"example/stale","updates":[],"latest_sha":"OLD_SHA"}]
        ed={"sections":{"radar":{"paragraphs":["测试：新事件。"],"evidence":[repo_url],
                               "items":[{"event_id":"evt-7","description":"新增一个针对测试的 PR","evidence":[repo_url]}]}}}
        html=render.visual_radar(snap,{},ed)
        self.assertIn("GitHub REST 接收事件（非首页）",html)
        self.assertIn("example/recent",html)
        self.assertIn("新增一个针对测试的 PR",html)
        self.assertNotIn("example/stale",html)
        self.assertNotIn("OLD_SHA",html)
        # A received event must be editable with evidence from its own record.
        draft={"edition_date":snap["edition_date"],"headline":"真实接收","paragraphs":["已收到新消息。"],"evidence":[repo_url],
          "sections":{"radar":{"paragraphs":["近期新动态。"],"evidence":[repo_url],"items":[{"event_id":"evt-7","description":"新增测试 PR","evidence":[repo_url]}]}}}
        checked=render.validate_editorial(draft,snap)
        self.assertEqual(checked["sections"]["radar"]["items"][0]["description"],"新增测试 PR")
        bad=dict(draft);bad["sections"]={"radar":{"paragraphs":["新消息"],"evidence":[repo_url],"items":[{"event_id":"wrong","description":"假数据","evidence":[repo_url]}]}}
        with self.assertRaises(ValueError):render.validate_editorial(bad,snap)

    def test_full_official_board_renders_all_eleven_and_requires_all_editorial_rows(self):
        snap=fixture()
        snap["inbox"]["open_prs"][0]["url"]="https://github.com/example/tool/pull/4"
        snap["trending"]=[{"repo":f"official/repo-{i:02d}","url":f"https://github.com/official/repo-{i:02d}",
                           "rank":i,"description":"NO_RAW_DESCRIPTION","stars_today":i,"stars":100+i}
                          for i in range(1,12)]
        snap["trending_top_5"]=snap["trending"][:5]
        snap["trending_board"]={"total_rows_observed":11,"returned_count":11,"truncated":False,"limit":50}
        proof="https://github.com/example/tool/actions/runs/1"
        editorial={"edition_date":snap["edition_date"],"headline":"全榜测试","paragraphs":["虚构测试"],"evidence":[proof],
                   "sections":{"inbox":{"paragraphs":["核对冲突"],"evidence":["https://github.com/example/tool/pull/4"]},
                               "health":{"paragraphs":["核对失败"],"evidence":[proof]},
                               "activity":{"paragraphs":["测试活动"],"evidence":["https://github.com/example/tool"]},
                               "radar":{"paragraphs":[],"evidence":[]},
                               "trending":[{"repo":row["repo"],"description":f"中文介绍 {row['rank']:02d}","evidence":[row["url"]]} for row in snap["trending"]],
                               "picks":[]}}
        result=render.render_bundle(live=snap,editorial=editorial,require_editorial=True)
        self.assertIn("GitHub Trending · 今日全榜 11 项",result["html"])
        self.assertIn("中文介绍 11",result["html"])
        self.assertIn("今日 ★ +11",result["html"])
        self.assertNotIn("NO_RAW_DESCRIPTION",result["html"])
        self.assertEqual(result["html"].count('class="project rank-row trend-strip"'),11)
        broken={**editorial,"sections":{**editorial["sections"],"trending":editorial["sections"]["trending"][:-1]}}
        with self.assertRaises(ValueError):
            render.render_bundle(live=snap,editorial=broken,require_editorial=True)
        snap["trending"]=[]
        html=render.render_bundle(live=snap)["html"]
        self.assertNotIn("official/repo-01",html)
        self.assertNotIn("今日全榜",html)
        demo=render.render_bundle()["html"]
        self.assertIn("GitHub Trending · 合成 Top 5",demo)
        self.assertNotIn("今日全榜",demo)

    @unittest.skipUnless(os.environ.get("GITHUB_VISUAL_CHROMIUM"),"set GITHUB_VISUAL_CHROMIUM to run browser checks")
    def test_responsive_heatmap_and_overflow(self):
        from playwright.sync_api import sync_playwright
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ["GITHUB_VISUAL_CHROMIUM"],headless=True,args=["--no-sandbox"])
            try:
                for body in (render.render_bundle(focus="auto")["html"],render.render_bundle(focus="auto",live=fixture())["html"]):
                    for width in (390,560,880):
                        page=browser.new_page(viewport={"width":width,"height":850},device_scale_factor=1)
                        errors=[]
                        page.on("pageerror",lambda e:errors.append(str(e)))
                        page.set_content(body)
                        result=page.evaluate("""()=>({overflow:document.documentElement.scrollWidth>innerWidth,
                          visibleHeat:[...document.querySelectorAll('.heat i[title]')].filter(e=>e.getBoundingClientRect().width>0).length,
                          count:[...document.querySelectorAll('.heat-block')].filter(e=>e.getBoundingClientRect().height>0).length,
                          font:parseFloat(getComputedStyle(document.querySelector('.intro')).fontSize)})""")
                        self.assertFalse(result["overflow"],(width,result))
                        self.assertEqual(result["visibleHeat"],365)
                        self.assertEqual(result["count"],2 if width<=620 else 1)
                        self.assertGreaterEqual(result["font"],14)
                        self.assertFalse(errors)
                        page.close()
            finally:
                browser.close()

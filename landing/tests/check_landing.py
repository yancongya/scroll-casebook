import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv("CASEBOOK_PREVIEW_URL", "http://127.0.0.1:4417").rstrip("/")
images = os.getenv("CASEBOOK_SCREENSHOTS")
if images:
    Path(images).mkdir(parents=True,exist_ok=True)
def check_center(stage, hub, scaffold, width):
    c, a, b = [locator.bounding_box() for locator in (stage, hub, scaffold)]
    assert abs((c['x'] + c['width']/2) - (b['x'] + b['width']/2)) < 2
    if width >= 1024:
        assert abs((c['y'] + c['height']/2) - (b['y'] + b['height']/2)) < 2
        assert b['y'] - (a['y'] + a['height']) >= 30, (c,a,b)
    else:
        assert b['y'] >= a['y'] + a['height'], (c,a,b)

def check_entrance(browser, width, slow=False):
    page = browser.new_page(viewport={"width": width, "height": 810}, reduced_motion="no-preference")
    page.clock.install()
    page.clock.pause_at(page.evaluate("Date.now()") + 15)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    page.goto(base, wait_until="domcontentloaded")
    bar = page.locator("[data-agent-bar]")
    lead = page.locator("[data-landing-lead]")
    expect(bar).to_have_attribute("data-landing-lineup-ready", "false")
    for t in (40, 120, 450):
        page.clock.run_for(t)
        coords = lead.evaluate("""e => {
            const rect = e.querySelector('[data-lead-body]').getBoundingClientRect();
            return [rect.x + rect.width/2, innerWidth/2, e.querySelector('svg').getBoundingClientRect().width];
        }""")
        assert abs(coords[0]-coords[1]) < 1.5, (width,coords)
    expect(page.locator("[data-landing-bot]").first).to_be_hidden()
    expect(page.get_by_role("heading", name=re.compile(r"闲置的云电脑怎么处理.*挂机的云服务"))).to_be_hidden()
    page.clock.run_for(760)
    expect(bar).to_have_attribute("data-landing-lineup-ready", "true")
    metrics = page.locator("[data-landing-lineup]").evaluate("""el => {
        void el.offsetWidth;
        const bots = [...el.querySelectorAll('[data-landing-bot]')];
        const wings = bots.filter(b => !b.hasAttribute('data-landing-lead'));
        const timings = wings.map(b => b.querySelector('[data-landing-bob]').getAnimations()
            .find(a => a.animationName === 'landing-bot').effect.getTiming());
        for (const a of el.getAnimations({subtree:true})) a.finish();
        return {timings, centers:bots.map(b => {
            const r=b.querySelector('svg').getBoundingClientRect();
            return [r.x+r.width/2,r.y+r.height/2,r.width];
        }), mid:innerWidth/2};
    }""")
    delays = [m["delay"] for m in metrics["timings"]]
    assert delays == [180, 40, 110, 250], metrics
    assert all(t["duration"] == 380 for t in metrics["timings"]), metrics
    centers = metrics["centers"]
    assert abs((centers[0][0]+centers[-1][0])/2-metrics["mid"]) < 1.5, metrics
    assert max(v[1] for v in centers)-min(v[1] for v in centers) <= 1, metrics
    assert coords[2] > centers[2][2]*2.2, (coords, centers)
    print(f"{width}px: middle-bot loading centered; symmetric pop-in + adaptive shrink; font fallback={slow}", flush=True)
    page.close()

def check(browser, width, height, reduced=False):
    page = browser.new_page(viewport={"width":width,"height":height},
                            reduced_motion="reduce" if reduced else "no-preference")
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base, wait_until="domcontentloaded")
    stage = page.locator("[data-landing-stage]")
    run = page.locator("[data-agent-run-btn]")
    install = page.locator("[data-agent-install-btn]")
    hub = page.locator("[data-landing-hub]")
    scaffold = page.locator("[data-landing-scaffold]")
    rows = page.locator("[data-scaffold-module]")
    expect(stage).to_have_attribute("data-landing-stage","intro")
    expect(page.locator("[data-landing-bot]")).to_have_count(5)
    expect(run).to_be_disabled()
    expect(scaffold).to_be_hidden()
    expect(page.locator("[data-agent-scenario]").nth(1)).to_be_disabled()
    if not reduced:
        page.wait_for_timeout(2450)
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    t0 = hub.bounding_box()["y"]
    if images and not reduced:
        page.screenshot(path=f"{images}/intro-{width}.png", animations="allow")
    install.evaluate("el => el.addEventListener(\'click\', () => window.demoStarted = performance.now(), {once:true})")
    install.click()
    expect(stage).to_have_attribute("data-landing-stage","workbench")
    expect(scaffold).to_be_visible()
    if not reduced:
        plan = scaffold.evaluate("""el => {
            const timing = (selector, name) => {
                const css = getComputedStyle(el.querySelector(selector));
                if (css.animationName !== name) throw new Error(selector + ': ' + css.animationName);
                return {delay: Number.parseFloat(css.animationDelay)*1000};
            };
            const t = [
                timing('[data-blueprint-outline] rect','blueprint-stroke'),
                timing('[data-blueprint-header]','blueprint-unmask'),
                timing('[data-blueprint-part="axis"]','blueprint-ink-svg'),
                timing('[data-blueprint-part="belt"]','blueprint-ink-svg'),
                timing('[data-blueprint-part="left-gear"]','blueprint-ink-svg'),
                timing('[data-blueprint-part="center-gear"]','blueprint-ink-svg'),
                timing('[data-blueprint-part="right-gear"]','blueprint-ink-svg'),
                timing('[data-blueprint-part="driver"]','blueprint-ink-svg'),
            ];
            const shell = el.querySelector('[data-blueprint-shell]');
            return { delays:t.map(row => row.delay), opacity: getComputedStyle(shell).opacity,
                wholeFade: shell.getAnimations().some(a => a.effect.getKeyframes().some(f => 'opacity' in f)) };
        }""")
        assert plan['delays'] == sorted(set(plan['delays'])),plan
        assert plan['opacity'] == '1' and not plan['wholeFade'],plan
    expect(run).to_be_disabled()
    expect(install).to_be_disabled()
    expect(page.get_by_role("status")).to_contain_text("绘制底座中")
    page.wait_for_timeout(760)
    t1 = hub.bounding_box()["y"]
    assert t1 < t0 - (4 if width == 390 else 25),(width,t0,t1)
    assert rows.count()==0
    check_center(stage, hub, scaffold, width)
    if images and not reduced:
        page.screenshot(path=f"{images}/standby-{width}.png", animations="allow")
    expect(rows.first).to_be_visible(timeout=2600)
    elapsed = page.evaluate("performance.now() - window.demoStarted")
    assert elapsed >= (0 if reduced else 1150), (width,reduced,elapsed)
    expect(rows).to_have_count(6,timeout=2900)
    expect(page.get_by_role("status")).to_contain_text("安装体检通过",timeout=2800)
    expect(run).to_be_enabled()
    check_center(stage, hub, scaffold, width)
    if images and not reduced:
        page.screenshot(path=f"{images}/ready-{width}.png", animations="allow")
    run.click()
    expect(page.get_by_role("status")).to_contain_text("任务完成",timeout=4000)
    expect(run).to_be_enabled()
    assert not errors,errors
    print(f"{width}x{height} reduced={reduced}: intro→standby→6 modules→ready→task; y={t0:.0f}→{t1:.0f}",flush=True)
    page.close()

def reset_check(browser):
    page=browser.new_page(viewport={"width":1440,"height":900}, reduced_motion="reduce")
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
    page.goto(base)
    page.locator("[data-agent-install-btn]").click()
    page.locator("header").get_by_role("button",name="重置插槽").click()
    expect(page.locator("[data-landing-stage]")).to_have_attribute("data-landing-stage","intro")
    page.wait_for_timeout(5000)
    expect(page.locator("[data-agent-run-btn]")).to_be_disabled()
    expect(page.locator("[data-scaffold-module]")).to_have_count(0)
    print("reset during standby cancels installation callbacks",flush=True)
    page.close()

if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--no-sandbox"])
        check_entrance(browser,1440)
        check_entrance(browser,390,slow=True)
        check(browser,1440,900)
        check(browser,390,844)
        check(browser,1024,640)
        check(browser,1440,900,True)
        reset_check(browser)

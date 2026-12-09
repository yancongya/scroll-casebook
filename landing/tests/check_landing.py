import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv("CASEBOOK_PREVIEW_URL", "http://127.0.0.1:4417").rstrip("/")
images = os.getenv("CASEBOOK_SCREENSHOTS")
if images:
    Path(images).mkdir(parents=True,exist_ok=True)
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
        page.wait_for_timeout(1720)
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    t0 = hub.bounding_box()["y"]
    if images and not reduced:
        page.screenshot(path=f"{images}/intro-{width}.png", animations="allow")
    install.click()
    expect(stage).to_have_attribute("data-landing-stage","workbench")
    expect(scaffold).to_be_visible()
    expect(run).to_be_disabled()
    expect(install).to_be_disabled()
    expect(page.get_by_role("status")).to_contain_text("等待启动")
    page.wait_for_timeout(760)
    t1 = hub.bounding_box()["y"]
    assert t1 < t0 - (4 if width == 390 else 25),(width,t0,t1)
    assert rows.count()==0
    if images and not reduced:
        page.screenshot(path=f"{images}/standby-{width}.png", animations="allow")
    page.wait_for_timeout(2600)
    assert rows.count()==0
    expect(page.get_by_role("status")).to_contain_text("等待启动")
    expect(rows.first).to_be_visible(timeout=2300)
    expect(rows).to_have_count(6,timeout=2900)
    expect(page.get_by_role("status")).to_contain_text("安装体检通过",timeout=2800)
    expect(run).to_be_enabled()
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
        check(browser,1440,900)
        check(browser,390,844)
        check(browser,1440,900,True)
        reset_check(browser)

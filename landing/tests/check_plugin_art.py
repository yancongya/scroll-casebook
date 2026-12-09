"""Browser check and optional capture of the two illustrated plugin panels."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("CASEBOOK_PREVIEW_URL", "http://127.0.0.1:4435").rstrip("/")
DOCS = os.getenv("CASEBOOK_ART_DOCS")

def open_workbench(browser, width, height, reduced):
    page = browser.new_page(viewport={"width": width, "height": height},
                            reduced_motion="reduce" if reduced else "no-preference")
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())
    page.goto(BASE,wait_until="domcontentloaded")
    page.locator("[data-agent-install-btn]").click()
    expect(page.locator("[data-agent-run-btn]")).to_be_enabled(timeout=11000)
    return page

def study_dialog(page):
    return page.locator('[data-plugin-dialog="video-digest"]')

def clicked_title(card, name):
    card.get_by_role("button", name=name, exact=True).click()

def check_portrait(page, dialog, expected):
    hero = dialog.locator(".plugin-feature-hero")
    art = hero.locator("img")
    expect(art).to_be_visible()
    page.wait_for_function("el => el.complete && el.naturalHeight === el.naturalWidth && el.naturalWidth > 0",arg=art.element_handle())
    assert expected in art.get_attribute("src") and art.get_attribute("src").endswith(".svg")
    src = art.evaluate("n=>n.currentSrc")
    box=hero.bounding_box()
    assert box["height"] > 0 and box["width"] > 0, box
    assert hero.evaluate("el => getComputedStyle(el).backgroundImage") == "none"
    assert hero.evaluate("el => getComputedStyle(el).backgroundColor") == "rgba(0, 0, 0, 0)"
    return src

def check_cels(browser, urls):
    page = browser.new_page()
    for url in urls:
        page.goto(url)
        assert page.locator("svg image").count() == 0
        work = page.locator("svg .work")
        pose = work.evaluate("""n=>{
          const a=n.getAnimations()[0];
          a.pause();
          const at=t=>{a.currentTime=t; return getComputedStyle(n).transform};
          return [at(480), at(900), at(1100), a.effect.getTiming().duration];
        }""")
        assert pose[0] == pose[1] and pose[1] != pose[2] and pose[3] == 3600, pose
        page.emulate_media(reduced_motion="reduce")
        assert work.evaluate("n=>getComputedStyle(n).animationName") == "none"
        page.emulate_media(reduced_motion="no-preference")
    page.close()

def desktop(browser):
    page = open_workbench(browser, 1440, 900, False)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    report = page.locator('[data-socket-plugin="casebook"]')
    study = page.locator('[data-socket-plugin="video-digest"]')
    assert report.locator('.scout-lift').evaluate("n=>new DOMMatrix(getComputedStyle(n).transform).m42") > 90
    art = report.locator(".plugin-card-preview").bounding_box()
    def track(side):
        page.mouse.move(art["x"] + art["width"]*side, art["y"] + art["height"]/2)
        page.wait_for_timeout(385)
        return report.locator(".scout-pupils").evaluate("n=>new DOMMatrix(getComputedStyle(n).transform).m41")
    assert track(.1) < -2 and track(.9) > 2
    assert report.locator('.scout-lift').evaluate("n=>new DOMMatrix(getComputedStyle(n).transform).m42") < 1
    assert report.locator('.scout-near').evaluate("n=>new DOMMatrix(getComputedStyle(n).transform).m41") > 7
    assert report.locator('.scout-far').evaluate("n=>new DOMMatrix(getComputedStyle(n).transform).m41") < -3
    clicked_title(report, "刷案簿 · 自我视奸日报")
    dialog = page.locator('[data-plugin-dialog="casebook"]')
    expect(dialog).to_be_visible()
    expect(dialog.get_by_role("button", name="关闭弹窗")).to_be_focused()
    report_svg = check_portrait(page, dialog, "report-scout")
    if DOCS:
        page.wait_for_timeout(430)
        dialog.locator(".plugin-feature-hero").screenshot(path=str(Path(DOCS)/"plugin-report-portrait-preview.png"))
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    study.hover()
    assert study.locator('.study-pixel').first.evaluate("n=>getComputedStyle(n).animationName") == "study-tile"
    assert study.locator('.study-scan-beam').evaluate("n=>getComputedStyle(n).animationName") == "study-sweep"
    page.wait_for_timeout(850)
    assert study.locator('.study-output').evaluate("n=>getComputedStyle(n).opacity") == "1"
    clicked_title(study, "视频总结 · 结构化切片")
    dialog = study_dialog(page)
    expect(dialog).to_be_visible()
    study_svg = check_portrait(page, dialog, "study-scout")
    first = dialog.locator("h3").last.inner_text()
    dialog.locator("select").select_option(index=1)
    assert dialog.locator("h3").last.inner_text() != first
    if DOCS:
        page.wait_for_timeout(910)
        dialog.locator(".plugin-feature-hero").screenshot(path=str(Path(DOCS)/"plugin-study-portrait-preview.png"))
    dialog.get_by_role("button", name="关闭弹窗").click()
    expect(dialog).to_have_count(0)
    assert not errors,errors
    page.close()
    check_cels(browser, [report_svg, study_svg])

def mobile(browser):
    page = open_workbench(browser, 390, 844, True)
    study = page.locator('[data-socket-plugin="video-digest"]')
    clicked_title(study, "视频总结 · 结构化切片")
    dialog = study_dialog(page)
    expect(dialog).to_be_visible()
    assert dialog.evaluate("el=>el.scrollWidth <= el.clientWidth+1"), dialog.evaluate("""el => {
        const right=el.getBoundingClientRect().x+el.clientWidth;
        return [...el.querySelectorAll('*')].filter(n=>n instanceof HTMLElement && n.getBoundingClientRect().right>right+1)
          .slice(0,8).map(n=>[n.tagName,n.className,n.textContent.slice(0,55),n.getBoundingClientRect().right,right]);
    }""")
    assert dialog.locator('.plugin-feature-hero').evaluate("n=>getComputedStyle(n).animationName") == "none"
    expect(dialog.locator(".plugin-feature-hero")).to_be_visible()
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    page.close()

if __name__ == "__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=["--no-sandbox"])
        desktop(browser)
        mobile(browser)
        print("Desktop gaze/depth and scan/modes; touch layout, reduced motion and dialog controls passed.")

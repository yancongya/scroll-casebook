"""Exercise the actual fourth-plugin landing view and optional captures."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = os.getenv("CASEBOOK_PREVIEW_URL", "http://127.0.0.1:4417").rstrip("/")
screens = os.getenv("CASEBOOK_SCREENSHOTS")

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH", "/usr/bin/chromium"),
        args=["--no-sandbox"]
    )
    for w, h in ((1440, 1100), (390, 844), (320, 760)):
        page = browser.new_page(viewport={"width": w, "height": h}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
        page.add_init_script("localStorage.setItem('scroll-casebook:guide-seen-v1','1')")
        page.goto(base + "/", wait_until="domcontentloaded")
        expect(page.locator('[data-landing-nav] a[href="#wechat-plugin"]')).to_have_count(0)
        page.locator('[data-agent-install-btn]').click()
        expect(page.locator('[data-agent-run-btn]')).to_be_enabled(timeout=15000)
        expect(page.locator('[data-socket-plugin]')).to_have_count(4)
        plug = page.locator('[data-socket-plugin="wechat-summary"]')
        expect(plug).to_have_attribute('data-usb-mounted', 'true')
        if w == 1440:
            expect(plug).to_have_attribute('data-usb-dock-side', 'right')
        if screens and w == 1440:
            folder = Path(screens)
            folder.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(folder / 'wechat-on-scaffold.png'))
        toggle = plug.locator('[data-usb-toggle="wechat-summary"]')
        toggle.click()
        expect(plug).to_have_attribute('data-usb-mounted', 'false')
        toggle.click()
        expect(plug).to_have_attribute('data-usb-mounted', 'true')
        plug.click(position={"x": 50, "y": 35})
        expect(plug).to_have_attribute('data-usb-expanded', 'true')
        plug.get_by_role("button", name="打开群报演示").click()
        dialog = page.get_by_role("dialog", name="微信群聊总结")
        expect(dialog).to_be_visible()
        bay = dialog.locator("#wechat-plugin")
        image = bay.locator("figure img")
        page.wait_for_function("el => el.complete && el.naturalWidth > 0", arg=image.element_handle())
        expect(bay.locator(".wechat-heatmap i")).to_have_count(168)
        expect(bay.locator(".wechat-heatmap i[data-day-selected=true]")).to_have_count(24)
        slider = bay.get_by_role("slider")
        slider.focus()
        slider.press("ArrowRight")
        expect(bay.get_by_text("第 2 天", exact=False)).to_be_visible()
        bay.get_by_role("button", name="日报", exact=True).click()
        expect(bay.locator(".wechat-bars i")).to_have_count(24)
        bay.get_by_role("button", name="月报", exact=True).click()
        expect(bay.locator(".wechat-heatmap i")).to_have_count(720)
        bay.get_by_role("button", name="全文", exact=True).click()
        expect(bay.get_by_text("阈值 0", exact=False)).to_be_visible()
        bay.get_by_role("button", name="Mac 在线", exact=False).click()
        bay.get_by_role("button", name="运行合成演示").click()
        expect(bay.get_by_text("等待 Mac 上线")).to_be_visible()
        expect(bay.locator(".wechat-heatmap")).to_have_count(0)
        bay.get_by_role("button", name="重置演示").click()
        bay.get_by_role("button", name="运行合成演示").click()
        expect(bay.get_by_role("status")).to_contain_text("演示完成")
        assert bay.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), w
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), w
        assert not errors, errors
        if screens and w != 320:
            folder = Path(screens)
            folder.mkdir(parents=True, exist_ok=True)
            bay.screenshot(path=str(folder / f"wechat-plugin-{w}.png"))
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        page.get_by_role("button", name="EN", exact=True).click()
        expect(plug).to_contain_text("WeChat")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (w, "en")
        page.close()
    browser.close()
print("WeChat showcase passes desktop and 390/320px browser checks.")

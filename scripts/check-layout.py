"""Browser regression tests for the static export. Serve loopback only, never submit."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ENGINE = environ.get("ENGINE", "chromium")
BUILD = Path(environ.get("BUILD", "out")).resolve()
WIDTHS = (1920, 1800, 1799, 1600, 1536, 1500, 1499, 1440, 1366, 1280, 1279,
          1024, 844, 768, 767, 640, 600, 420, 412, 390, 375, 361, 360, 320)
IDS = ("categories products poncho suits burger-chooser tech compare compare-products "
       "ir-compare guarantees faq about charity reviews contact").split()

PRODUCTS = "products backpacks poncho suits burger-chooser tailoring".split()


class Server(ThreadingHTTPServer):
    request_queue_size = 160


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass


def open_page(browser, url, width=1536, height=820, block=True, js=True):
    page = browser.new_page(viewport={"width": width, "height": height},
                            reduced_motion="reduce", java_script_enabled=js,
                            has_touch=width < 900, is_mobile=width < 900 and ENGINE != "firefox")
    page.set_default_timeout(10000)
    page.on("pageerror", lambda exc: errors.append(str(exc)[:200]))

    def local(route):
        if not route.request.url.startswith(origin + "/"):
            return route.abort()
        if block and route.request.url.endswith("/hero.mp4"):
            return route.abort()
        return route.continue_()

    page.route("**/*", local)
    page.goto(url, wait_until="domcontentloaded", timeout=30000)
    if js:
        page.evaluate("document.fonts.ready")
        page.wait_for_selector(".sn-banner-video", state="attached")
        page.evaluate("""() => document.querySelectorAll('button').forEach(b=>{
          if (b.innerText.trim().toLowerCase()==='отклонить') b.click()
        })""")
    return page


def sections(p):
    found = p.locator("main > section[id]").evaluate_all("nodes=>nodes.map(x=>x.id)")
    assert found == IDS, found
    assert p.locator("#products article").count() >= 14
    assert p.locator("#faq button").first.is_visible()


GEOMETRY = """()=>{
    const d=document.documentElement, nav=document.querySelector('#sn-nav');
    const box=s=>document.querySelector(s).getBoundingClientRect();
    const grid=[...document.querySelectorAll('.sn-stats > div')].map(x=>x.getBoundingClientRect());
    const [a,b,c,e]=grid;
    const rects=[box('.sn-menu'),box('.sn-actions')];
    const desktop=rects[0].width>0;
    return {
      doc:d.scrollWidth-d.clientWidth,
      nav:nav.scrollWidth-nav.clientWidth,
      end:desktop?nav.getBoundingClientRect().right-rects[1].right:999,
      gap:desktop?rects[1].left-rects[0].right:999,
      line:desktop?box('.sn-menu a[href="#about"]').height:0,
      rows:grid.length===4 && Math.abs(a.left-c.left)<1 && Math.abs(b.left-e.left)<1
           && a.bottom<=c.top && b.bottom<=e.top && a.right<=b.left && b.right<=d.clientWidth,
      heading:box('h1').width<=d.clientWidth && box('h1').top>nav.getBoundingClientRect().bottom
    }
}"""

# The start of the first in-flow child is the visible anchor. Nested aliases
# point to the catalog filter marker and to the form border, respectively.
GAP = """id=>{
    const el=document.getElementById(id), inner=el.querySelector(':scope > .sn-section')||el;
    const start=el.matches('main > section')?[...inner.children].find(c=>
      !['absolute','fixed'].includes(getComputedStyle(c).position)&&c.getBoundingClientRect().height>1):el;
    return start.getBoundingClientRect().top-document.querySelector('#sn-nav').getBoundingClientRect().bottom
}"""


def measure(p, key):
    p.wait_for_function("k=>Math.abs((" + GAP + ")(k)-12)<=2", arg=key, timeout=3500)
    p.wait_for_timeout(80)
    gap = p.evaluate(GAP, key)
    assert abs(gap - 12) <= 2, (key, gap)
    return round(gap, 1)


def menu(p, key, mobile=False):
    root = "#sn-mobile" if mobile else ".sn-menu"
    if mobile:
        p.locator('#sn-nav button[aria-label="Меню"]').click()
    if key in PRODUCTS:
        p.locator(root + (" summary" if mobile else " button")).click()
        targets = p.locator(root + (" details a" if mobile else " #sn-product-links a"))
        assert targets.evaluate_all("a=>a.map(x=>x.hash.slice(1))") == PRODUCTS
    p.locator(root + ' a[href="#' + key + '"]').click()
    assert p.locator("#sn-mobile" if mobile else "#sn-product-links").is_hidden()
    try:
        return measure(p, key)
    except Exception:
        print("Anchor error", key, p.url, p.evaluate(GAP, key), flush=True)
        raise


def desktop(b):
    p = open_page(b, origin + "/")
    sections(p)
    p.wait_for_function("document.querySelector('.sn-poster img').naturalWidth>0")
    assert p.locator(".sn-banner-video").get_attribute("data-playing") == "false"
    for width in WIDTHS:
        p.set_viewport_size({"width": width, "height": 820})
        p.wait_for_function("w=>innerWidth===w", arg=width)
        p.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
        p.evaluate("document.fonts.ready")
        result = p.evaluate(GEOMETRY)
        if not (result["doc"] <= 1 and result["nav"] <= 1 and result["gap"] >= 12
                and result["line"] <= 45 and result["end"] >= 8 and result["rows"] and result["heading"]):
            errors.append((width, result))
    print("Header / poster / stats", len(WIDTHS), "widths", errors[:3], flush=True)
    p.set_viewport_size({"width": 1536, "height": 820})
    p.locator(".sn-menu button").click()
    p.keyboard.press("Escape")
    assert p.locator("#sn-product-links").is_hidden()
    assert p.locator(".sn-menu button").evaluate("e=>e===document.activeElement")
    total = p.locator("#products article").count()
    assert p.locator("#products article").evaluate_all("""cards=>cards.every(card=>{
        const urls=[...card.querySelectorAll('img')].map(img=>img.src);
        return urls.length>0 && new Set(urls).size===urls.length;
    })""")
    p.locator('#products [aria-label*="Подробнее о Рюкзак «Фантом-50»"]').first.evaluate("b=>b.click()")
    dlg = p.locator(".sn-product-dialog[open]")
    dlg.wait_for()
    assert dlg.locator('[aria-label="Вид 2"]').count() == 0
    p.keyboard.press("Escape")
    dlg.wait_for(state="hidden")
    gaps = {}
    for key in ["categories", "backpacks", "products", "poncho", "suits", "burger-chooser",
                "tech", "compare-products", "faq", "about", "contact", "tailoring"]:
        gaps[key] = menu(p, key)
        if key == "backpacks":
            assert p.locator("#products article").count() == 3
        if key == "products":
            assert p.locator("#products article").count() == total
    assert p.locator("#contact select").input_value() == "Индивидуальный пошив"
    assert p.locator("#contact select option").count() == total+1
    p.locator('#contact input[type="text"]').fill("QA")
    p.locator('#contact select').select_option(index=1)
    menu(p, "tailoring")
    assert p.locator('#contact input[type="text"]').input_value() == "QA"
    assert p.locator("#contact select").input_value() == "Индивидуальный пошив"
    assert p.locator('#contact select option').all_text_contents().count("Полный комплект") == 1
    for key in IDS:
        p.locator('.sn-index a[href="#' + key + '"]').click()
        gaps[key] = measure(p, key)
    print("Anchor clearances", gaps, flush=True)
    menu(p, "faq")
    item = p.locator("#faq button[aria-expanded]").first
    value = item.get_attribute("aria-expanded")
    item.click()
    p.wait_for_timeout(450)
    assert item.get_attribute("aria-expanded") != value
    item.click()
    assert item.get_attribute("aria-expanded") == value
    menu(p, "about")
    p.locator(".sn-chat").click()
    assert p.locator('#sn-messengers a[href^="tel:"]').count() == 0
    assert p.locator("#sn-messengers a").count() == 3
    assert p.locator('.call-fab[href^="tel:"]').is_visible()
    p.keyboard.press("Escape")
    p.locator("#sn-messengers").wait_for(state="hidden")
    p.close()


def mobile(b):
    p = open_page(b, origin + "/#faq", 390, 844)
    print("Direct FAQ", measure(p, "faq"), flush=True)
    menu(p, "backpacks", True)
    assert p.locator("#products article").count() == 3
    menu(p, "products", True)
    p.locator('#products [aria-label^="Подробнее о Костюм"]').first.evaluate("b=>b.click()")
    dlg = p.locator(".sn-product-dialog[open]")
    dlg.wait_for()
    p.evaluate("document.fonts.ready")
    p.wait_for_timeout(400)
    for width in [390, 320, 412]:
        p.set_viewport_size({"width": width, "height": 740})
        # Wait for dynamic viewport units to settle after device rotation.
        p.wait_for_function("""()=> {
            const panel = document.querySelector('.sn-product-panel').getBoundingClientRect();
            return innerHeight===740 && panel.top>=15 && Math.abs(panel.top+panel.bottom-740)<2;
        }""")
        values = []
        for pos in [380, 399, 401, 430, 399, 401]:
            dlg.locator(".sn-product-scroll").evaluate("(e,t)=>e.scrollTop=t", pos)
            dlg.locator('[aria-label="Наверх"]').wait_for(state="visible" if pos>400 else "hidden")
            values.append(dlg.evaluate("""d=>{
                const t=d.querySelector('h2+p'), r=t.getBoundingClientRect();
                const close=d.querySelector('[aria-label="Закрыть"]').getBoundingClientRect();
                return [r.width,r.height,r.left,close.y,close.x,t.getClientRects().length]
            }"""))
        assert all(v == values[0] for v in values), (width, values)
        assert dlg.locator('.sn-product-scroll').evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        assert dlg.evaluate("""d=>[...d.querySelectorAll('.sn-product-panel > button')].every(
            b=>b.getBoundingClientRect().bottom<=d.querySelector('.sn-product-scroll').getBoundingClientRect().top
        )""")
        print("Product scroll", width, values[0][:2], flush=True)
    related = dlg.locator('button[aria-label^="Открыть "]')
    if related.count():
        old = dlg.locator("h2").inner_text()
        related.first.click()
        p.wait_for_timeout(200)
        assert dlg.locator("h2").inner_text() != old
        assert dlg.locator(".sn-product-scroll").evaluate("e=>e.scrollTop") == 0
    p.keyboard.press("Escape")
    dlg.wait_for(state="hidden")
    p.set_viewport_size({"width": 844, "height": 390})
    menu(p, "faq", True)
    menu(p, "tailoring", True)
    assert p.locator("#contact select").input_value() == "Индивидуальный пошив"
    p.close()


def media(b):
    p = open_page(b, origin + "/", block=False)
    player = p.locator(".sn-banner-video")
    p.wait_for_function("""()=>{let v=document.querySelector('.sn-banner-video');
        return v.error || (v.currentTime>0 && v.dataset.playing==='true')}""")
    if player.evaluate("e=>!!e.error"):
        print("No MP4 decoder. Poster fallback only.", flush=True)
        assert player.get_attribute("data-playing") == "false"
        assert not environ.get("REQUIRE_MP4")
    else:
        player.evaluate("e=>e.pause()")
        p.locator('.sn-banner-video[data-playing="false"]').wait_for(state="attached")
        player.evaluate("e=>e.play()")
        p.locator('.sn-banner-video[data-playing="true"]').wait_for(state="attached")
        print("Video play / pause / resume OK", flush=True)
    p.close()
    print("Static HTML without JavaScript", flush=True)
    p = open_page(b, origin + "/", js=False)
    sections(p)
    assert p.locator("#faq").evaluate("el=>getComputedStyle(el.querySelector('header')).opacity") == "1"
    p.close()


if __name__ == "__main__":
    assert (BUILD / "index.html").is_file()
    errors = []
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(BUILD))) as server:
        origin = "http://127.0.0.1:" + str(server.server_port)
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = getattr(pw, ENGINE).launch(executable_path=environ.get("BROWSER_BIN"))
            desktop(browser)
            mobile(browser)
            media(browser)
            browser.close()
        server.shutdown()
    assert not errors, errors
    print(ENGINE, "PASS")

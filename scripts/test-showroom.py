"""Exercise the real export. Only localhost is allowed. Form replies are simulated."""
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parent.parent
export = Path(os.getenv("SITE_DIR", root / "out")).resolve()
data = json.loads((root / "src/data/collection.json").read_text(encoding="utf-8"))
engine = os.getenv("ENGINE", "chromium")
axe = Path(os.environ["AXE_PATH"]).resolve()
issues, posts, checks = [], [], []
screens = [(320, 720), (360, 800), (390, 844), (412, 915), (740, 960), (741, 990),
           (768, 1024), (844, 390), (1024, 768), (1366, 768), (1440, 900), (1920, 1080)]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kw):
        super().__init__(*args, directory=export, **kw)

    def log_message(self, *args):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128


def check(value, label):
    checks.append(label)
    if not value:
        issues.append(label)
        print("FAIL", label, flush=True)


def guard(route):
    request = route.request
    if request.url.startswith((base + "/", "blob:" + base + "/")):
        return route.continue_()
    if request.url.startswith("https://formsubmit.co/ajax/") and request.method == "POST":
        posts.append(request.post_data_json)
        status, ok = [(503, False), (200, "false"), (200, "true")][min(len(posts)-1, 2)]
        return route.fulfill(status=status, json={"success": ok}, headers={"Access-Control-Allow-Origin": "*"})
    issues.append("Unexpected external request: " + request.url)
    route.abort()


@contextmanager
def window(browser, w=390, h=844, js=True):
    options = {"viewport": {"width": w, "height": h}, "has_touch": w < 1000, "java_script_enabled": js}
    if engine != "firefox":
        options["is_mobile"] = w <= 740
    p = browser.new_page(**options)
    p.static_test = not js
    p.set_default_timeout(6000)
    p.on("pageerror", lambda e: issues.append(f"{p.url} {e}"))
    p.on("response", lambda r: issues.append(f"{r.status} {r.url}") if r.url.startswith(base) and r.status >= 400 else None)
    p.route("**/*", guard)
    try:
        yield p
    finally:
        p.context.close()


def visit(p, path):
    if os.getenv("TRACE_QA"):
        print(path, flush=True)
    response = p.goto(base + path)
    check(response.ok, "GET " + path)
    if not getattr(p, "static_test", False):
        p.evaluate("document.fonts.ready")
    p.wait_for_timeout(80)


def fits(p, label):
    errors = p.evaluate("""() => {
      const problems = [];
      if(document.documentElement.scrollWidth>innerWidth+1)problems.push('page');
      for(const el of document.querySelectorAll('.tile-title,h1,.slide-foot,.dialog-scroll,.chosen,.specs,.product-actions,.qty-add,.summary-line,.bar,.compare article,.contact-box,.quick-grid,.trail,.legal')) {
        if(el.offsetWidth && el.scrollWidth>el.clientWidth+2) problems.push(el.className||el.tagName);
      }
      return problems;
    }""")
    check(not errors, f"{label} overflow {errors}")


def accessibility(p, label):
    if not p.evaluate("!!window.axe"):
        p.add_script_tag(path=str(axe))
    result = p.evaluate("""async () => (await axe.run(document,{runOnly:{
       type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']
    }})).violations.map(x=>[x.id,x.impact,x.nodes[0].target])""")
    check(not result, f"axe {label} {result}")


def path_for(row):
    return "/catalog/" + row["id"] + "/"


def matrix(b):
    for w, h in screens:
        print(f"{engine} {w}x{h}", flush=True)
        with window(b, w, h) as p:
            visit(p, "/")
            fits(p, f"{w} home")
            check(p.locator(".tile").count() == len(data), f"{w} static tiles")
            start = p.locator(".hero-media a").first.get_attribute("href")
            p.locator(".arrows button").last.click()
            expect(p.locator(".hero-media a").first).not_to_have_attribute("href", start)
            fits(p, f"{w} slide 2")
            p.locator(".arrows button").last.click()
            fits(p, f"{w} slide 3")
            if w in (390, 1440):
                accessibility(p, f"{w} home")
            button = p.locator(".tile .quick").nth(4)
            button.focus()
            button.click()
            expect(p.locator("dialog")).to_be_visible()
            fits(p, f"{w} quick")
            if w == 390:
                accessibility(p, "quick")
            p.keyboard.press("Escape")
            expect(p.locator("dialog")).to_have_count(0)
            if engine == "chromium":
                expect(button).to_be_focused()
            visit(p, path_for(data[4]))
            fits(p, f"{w} product")
            geometry = p.evaluate("""async () => {
              const points=[0,120,350,390,399,401,430,410,390,405,399,401,600,710,800,920,1150,400,0];
              const rows=[];
              for(const y of points){
               scrollTo(0,y); await new Promise(r=>requestAnimationFrame(r));
               const e=document.querySelector('.product-info>p');
               const rect=e.getBoundingClientRect();
               rows.push([rect.left,rect.width,rect.height,rect.top+scrollY]);
              }
              return rows[0].map((_,i)=>Math.max(...rows.map(r=>r[i]))-Math.min(...rows.map(r=>r[i])));
            }""")
            check(max(geometry) < 1.25, f"{w} text drift {geometry}")
            p.locator(".related a.tile-link").first.click()
            p.wait_for_load_state()
            check(p.evaluate("scrollY") < 3, f"{w} related link starts at top")
            visit(p, "/compare/")
            fits(p, f"{w} compare")
            tops = p.locator(".compare dl>div:first-child").evaluate_all("els=>els.map(x=>x.getBoundingClientRect().top)")
            check(max(tops)-min(tops) < 2, f"{w} aligned comparison")
            if w == 390:
                accessibility(p, "compare")
            visit(p, "/contact/")
            fits(p, f"{w} contact")
            if w == 390:
                accessibility(p, "contact")


def static_pages(b):
    print("No JS", flush=True)
    with window(b, js=False) as p:
        for path in ["/", "/catalog/", "/compare/", "/contact/"]:
            visit(p, path)
            fits(p, "nojs " + path)
            check(p.locator(".enhance:visible").count() == 0, "nojs controls "+path)
            if path in ("/", "/catalog/"):
                check(p.locator("a.tile-link:visible").count() == len(data), "nojs catalog "+path)
        for row in data:
            visit(p, path_for(row))
            fits(p, "nojs " + row["id"])
            check(p.locator("h1").text_content()==row["name"], "H1 "+row["id"])
            check(p.locator(".picture img").evaluate("e=>e.naturalWidth>0"), "main photo "+row["id"])
            check(p.locator(".product-actions [href^='tel:']").is_visible(), "phone "+row["id"])
            check(p.locator(".specs").is_visible(), "specs "+row["id"])


def journey(b):
    print("Interactions", flush=True)
    with window(b) as p:
        visit(p, "/catalog/")
        accessibility(p, "catalog")
        p.get_by_role("searchbox").fill("неизвестная модель")
        expect(p.locator(".tile")).to_have_count(0)
        p.get_by_text("Сбросить фильтры").click()
        p.get_by_role("button", name="Костюмы", exact=True).click()
        p.get_by_role("searchbox").fill("бугор")
        p.locator(".sort select").select_option("name")
        p.locator(".tools button").click()
        expect(p.locator(".rows .tile")).to_have_count(sum("Бугор" in row["name"] for row in data))
        link = p.locator(".rows .tile a").nth(2)
        link.scroll_into_view_if_needed()
        offset = link.bounding_box()["y"]
        link.click()
        p.wait_for_load_state()
        p.go_back()
        expect(p.get_by_role("searchbox")).to_have_value("бугор")
        expect(p.locator(".sort select")).to_have_value("name")
        expect(link).to_be_visible()
        p.wait_for_timeout(180)
        check(abs(link.bounding_box()["y"]-offset)<3, "back restores list position")
        visit(p, "/#product-"+data[2]["id"])
        p.wait_for_url("**"+path_for(data[2]))
        p.wait_for_load_state()
        accessibility(p, "product")
        p.locator(".picture").click()
        expect(p.locator(".photo-dialog")).to_be_visible()
        p.keyboard.press("ArrowRight")
        expect(p.locator(".photo-dialog h2")).to_contain_text("Фото 2")
        p.keyboard.press("Escape")
        expect(p.locator(".picture img")).to_have_attribute("alt", data[2]["alt"]["hover"])
        p.locator(".request .favorite").click()
        p.reload()
        expect(p.locator(".request .favorite")).to_have_attribute("aria-pressed", "true")
        p.get_by_role("button", name="Избранное", exact=True).click()
        expect(p.locator(".chosen")).to_have_count(1)
        p.locator("dialog .favorite").click()
        expect(p.locator(".chosen")).to_have_count(0)
        p.keyboard.press("Escape")
        for size, n in [("M", 4), ("L", 6), ("L", 1)]:
            p.locator(".sizes").get_by_text(size, exact=True).click()
            p.locator(".count input").fill(str(n))
            p.locator(".qty-add .btn").click()
            expect(p.locator("dialog")).to_be_visible()
            p.keyboard.press("Escape")
            expect(p.locator("dialog")).to_have_count(0)
        p.reload()
        p.get_by_role("button", name="Подборка", exact=True).click()
        expect(p.locator(".chosen")).to_have_count(2)
        expect(p.locator(".selection h3")).to_contain_text("11 шт.")
        p.locator(".chosen").last.get_by_role("button", name="Уменьшить").click()
        expect(p.locator(".selection h3")).to_contain_text("10 шт.")
        accessibility(p, "bag")
        p.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>window.copied=s}})")
        p.get_by_text("Скопировать подборку", exact=True).click()
        check(p.evaluate("window.copied.includes('M × 4') && window.copied.includes('L × 6')"), "copy both sizes")
        p.locator(".selection summary").click()
        form = p.locator(".selection form")
        form.locator("[name=name]").fill("Тест")
        form.locator("[name=phone]").fill("123")
        form.locator("button").click()
        check(len(posts)==0, "invalid phone")
        form.locator("[name=phone]").fill("+7 000 000-00-00")
        for expected in ["Не удалось", "Не удалось", "Сервис принял"]:
            form.locator("button").click()
            expect(form.locator("[role=status]")).to_contain_text(expected)
        check(len(posts)==3 and all("M × 4" in x["product"] and "L × 6" in x["product"] for x in posts), "mocked order data")
        p.locator(".chosen .square").first.click()
        expect(p.locator(".chosen")).to_have_count(1)
        p.keyboard.press("Escape")
        p.locator(".links a").last.click()
        selectors = p.locator(".compare select")
        expect(selectors.first).to_have_value(data[2]["id"])
        selectors.first.select_option(data[1]["id"])
        expect(selectors.nth(1)).to_have_value(data[2]["id"])
        selectors.first.select_option("komplekt-polno")
        expect(p.locator(".compare h2").first).to_have_text("Полный комплект")
        p.locator(".hamburger").click()
        p.locator(".menu-list a").first.click()
        p.wait_for_url("**/#products")
        expect(p.locator("dialog")).to_have_count(0)
        p.locator(".faq summary").first.click()
        expect(p.locator(".faq details").first.locator("p")).to_be_visible()
        p.locator(".legal summary").click()
        p.locator(".legal button").click()
        expect(p.locator(".controls b")).to_have_count(0)
    with window(b, 320, 650) as p:
        p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('disabled')}})")
        visit(p, "/")
        p.locator(".tile .favorite").first.click()
        p.get_by_role("button", name="Избранное", exact=True).click()
        expect(p.locator(".chosen")).to_have_count(1)
        fits(p, "blocked storage")
    with window(b) as p:
        visit(p, "/")
        p.evaluate("""() => {
          localStorage.setItem('sn36-cart', JSON.stringify([null,{id:'gone',qty:5},{id:'poncho-ik',qty:3,name:'old'}]));
          localStorage.setItem('sn36-favorites','bad json');
        }""")
        p.reload()
        p.get_by_role("button", name="Подборка", exact=True).click()
        expect(p.locator(".chosen")).to_have_count(1)
        expect(p.locator(".selection h3")).to_contain_text("3 шт.")


if __name__ == "__main__":
    with Server(("127.0.0.1", 0), Handler) as server, sync_playwright() as pw:
        base = "http://127.0.0.1:" + str(server.server_port)
        Thread(target=server.serve_forever, daemon=True).start()
        browser = getattr(pw, engine).launch(executable_path=os.getenv("BROWSER_BIN"))
        try:
            static_pages(browser)
            journey(browser)
            matrix(browser)
        finally:
            browser.close()
            server.shutdown()
    print(len(checks), "explicit checks plus Playwright assertions,", len(issues), "issues")
    for issue in issues:
        print(issue)
    raise SystemExit(1 if issues else 0)

#!/usr/bin/env python3
"""Bounded, GET/HEAD-only technical SEO audit. Python 3.11+, no dependencies."""
import argparse
import collections
import concurrent.futures
import datetime as dt
import gzip
import hashlib
import html
from html.parser import HTMLParser
import json
import mimetypes
from pathlib import Path
import re
import time
import urllib.error
import urllib.parse as up
import urllib.request as ur
import urllib.robotparser
import xml.etree.ElementTree as ET


def normalized(url):
    p = up.urlsplit(url)
    host = (p.hostname or '').encode('idna').decode().lower()
    authority = host + (f':{p.port}' if p.port else '')
    return up.urlunsplit((p.scheme.lower(), authority, p.path or '/', p.query, ''))


class Document(HTMLParser):
    def __init__(self, content):
        super().__init__(convert_charrefs=True)
        self.title = ''; self.lang = ''; self.meta = {}; self.canonicals = []
        self.links = []; self.assets = set(); self.images = []; self.inputs = []
        self.ids = []; self.headings = []; self.structured = []; self.json_errors = []
        self.text = []; self._tag = None; self._buffer = []; self._script = None
        self._hidden = 0; self.script_sources = set(); self.stylesheets = set()
        self.feed(content)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get('id'): self.ids.append(a['id'])
        if tag == 'html': self.lang = a.get('lang', '')
        if tag == 'meta':
            key = (a.get('name') or a.get('property') or '').lower()
            self.meta.setdefault(key, []).append(a.get('content', ''))
        if tag == 'link':
            rel = a.get('rel', '').lower().split()
            if 'canonical' in rel: self.canonicals.append(a.get('href', ''))
            if 'stylesheet' in rel: self.stylesheets.add(a.get('href', ''))
            if any(r in rel for r in ('stylesheet','icon','apple-touch-icon','preload')):
                if a.get('href'): self.assets.add(a['href'])
        if tag == 'a': self.links.append(a.get('href', ''))
        if tag in ('img', 'source', 'video', 'audio', 'script'):
            for key in ('src', 'poster'):
                if a.get(key): self.assets.add(a[key])
        if tag == 'img': self.images.append(a)
        if tag in ('input', 'select', 'textarea'): self.inputs.append(a)
        if tag == 'script':
            self._script = [] if a.get('type') == 'application/ld+json' else None
            if a.get('src'): self.script_sources.add(a['src'])
            self._hidden += 1
        if tag in ('style', 'template'): self._hidden += 1
        if tag == 'title' or re.fullmatch('h[1-6]', tag):
            self._tag = tag; self._buffer = []

    def handle_endtag(self, tag):
        if tag == 'script':
            if self._script is not None:
                try: self.structured.append(json.loads(''.join(self._script)))
                except ValueError as e: self.json_errors.append(str(e))
            self._script = None
        if tag in ('script','style','template'): self._hidden = max(0, self._hidden - 1)
        if tag == self._tag:
            value = ' '.join(''.join(self._buffer).split())
            if tag == 'title': self.title = value
            else: self.headings.append((int(tag[1]), value))
            self._tag = None; self._buffer = []

    def handle_data(self, data):
        if self._script is not None: self._script.append(data)
        if not self._hidden:
            self.text.append(data)
            if self._tag: self._buffer.append(data)


def schema_nodes(value):
    if isinstance(value, list):
        for item in value: yield from schema_nodes(item)
    elif isinstance(value, dict):
        if '@type' in value: yield value
        for child in value.values():
            if isinstance(child, (dict,list)): yield from schema_nodes(child)


class Audit:
    def __init__(self, config, static_dir=None, url=None):
        self.config = config; self.base = normalized(url or config['siteUrl']).rstrip('/')
        self.static = Path(static_dir).resolve() if static_dir else None
        self.expected = normalized(config['siteUrl']).rstrip('/')
        self.cache = {}; self.findings = []; self.pages = []; self.assets = {}
        self.scope = 'static' if self.static else 'live'
        self.robot = None

    def add(self, code, severity, title, url, evidence, fix):
        self.findings.append(dict(id=code, severity=severity, title=title, url=url, evidence=evidence, fix=fix))

    def fetch(self, url, head=False):
        url = normalized(url); key = (url, head)
        if key in self.cache: return self.cache[key]
        result = dict(url=url, finalUrl=url, status=0, headers={}, bytes=0, body=b'', elapsedMs=0, redirects=False)
        if self.static:
            path = (self.static / up.unquote(up.urlsplit(url).path).lstrip('/')).resolve()
            if not path.is_relative_to(self.static): result['status'] = 400
            else:
                if path.is_dir(): path /= 'index.html'
                if path.is_file():
                    result.update(status=200, bytes=path.stat().st_size, body=b'' if head else path.read_bytes(), headers={'content-type':mimetypes.guess_type(path)[0] or 'application/octet-stream'})
                else: result['status'] = 404
        else:
            started = time.monotonic()
            try:
                req = ur.Request(url, method='HEAD' if head else 'GET', headers={'User-Agent':'SnaryagaSiteAudit/1.0 (+read-only)', 'Accept-Encoding':'gzip'})
                with ur.urlopen(req, timeout=self.config['timeoutSeconds']) as r:
                    data = b'' if head else r.read(4_000_001)
                    if len(data) > 4_000_000: raise ValueError('Response exceeds 4 MB audit limit')
                    if r.headers.get('Content-Encoding') == 'gzip': data = gzip.decompress(data)
                    result.update(status=r.status, finalUrl=normalized(r.url), headers={k.lower():v for k,v in r.headers.items()}, body=data, bytes=len(data) if not head else int(r.headers.get('Content-Length', 0)), redirects=normalized(r.url)!=url)
            except urllib.error.HTTPError as e:
                result.update(status=e.code, error=str(e))
                if head and e.code in (405,501): return self.fetch(url, head=False)
            except (OSError, ValueError) as e: result['error'] = str(e)
            result['elapsedMs'] = round((time.monotonic() - started)*1000)
        self.cache[key] = result
        return result

    def same_origin(self, url):
        return up.urlsplit(normalized(url)).netloc == up.urlsplit(self.base).netloc

    def sitemap(self):
        robots_url = self.base + '/robots.txt'; robots = self.fetch(robots_url)
        if robots['status'] != 200:
            self.add('robots.status', 'error', 'robots.txt недоступен', robots_url, robots['status'], 'Вернуть 200 с правилами для роботов.')
        else:
            text = robots['body'].decode('utf-8', 'replace')
            self.robot = urllib.robotparser.RobotFileParser(); self.robot.parse(text.splitlines())
            if 'Sitemap:' not in text: self.add('robots.sitemap', 'warning', 'В robots.txt нет Sitemap', robots_url, '', 'Добавить абсолютный URL sitemap.xml.')
        queue = [self.base + '/sitemap.xml']; seen = set(); urls = []
        while queue and len(seen) < 10:
            url = queue.pop(0)
            if url in seen or not self.same_origin(url): continue
            seen.add(url); res = self.fetch(url)
            if res['status'] != 200:
                self.add('sitemap.status', 'error', 'Карта сайта недоступна', url, res['status'], 'Восстановить sitemap с реальными индексируемыми URL.'); continue
            try: root = ET.fromstring(res['body'])
            except ET.ParseError as e:
                self.add('sitemap.xml', 'error', 'Невалидный XML sitemap', url, str(e), 'Исправить XML.'); continue
            locs = [el.text.strip() for el in root.iter() if el.tag.split('}')[-1]=='loc' and el.text]
            if root.tag.split('}')[-1] == 'sitemapindex': queue.extend(locs)
            elif root.tag.split('}')[-1] == 'urlset': urls.extend(locs)
            else: self.add('sitemap.root', 'error', 'Неверный корень sitemap', url, root.tag, 'Использовать urlset или sitemapindex.')
            for el in root.iter():
                if el.tag.split('}')[-1]=='lastmod' and el.text:
                    try:
                        date = dt.datetime.fromisoformat(el.text.replace('Z','+00:00')).date()
                        if date > dt.datetime.now(dt.timezone.utc).date(): self.add('sitemap.future-date', 'warning', 'Будущий lastmod', url, el.text, 'Указать дату содержательного изменения страницы.')
                    except ValueError: self.add('sitemap.date', 'warning', 'Неверный lastmod', url, el.text, 'Использовать ISO 8601.')
        for url in urls:
            if not self.same_origin(url) or up.urlsplit(url).fragment:
                self.add('sitemap.url', 'error', 'Неверный URL в sitemap', url, '', 'Оставить канонические URL страниц без фрагментов.')
        if len(urls)!=len(set(urls)): self.add('sitemap.duplicate', 'warning', 'Повтор URL в sitemap', self.base, '', 'Удалить дубли.')
        return [normalized(u) for u in urls if self.same_origin(u)]

    def page(self, url):
        response = self.fetch(url)
        if response['status'] != 200:
            self.add('page.status', 'error', 'Страница недоступна', url, response['status'], 'Исправить статус или удалить внутреннюю ссылку.'); return None
        if 'html' not in response['headers'].get('content-type',''):
            self.add('page.mime', 'error', 'Страница возвращает не HTML', url, response['headers'], 'Исправить Content-Type.'); return None
        d = Document(response['body'].decode('utf-8','replace'))
        description = d.meta.get('description', [''])[0]; h1 = [v for level,v in d.headings if level==1]
        self.pages.append(dict(url=url, finalUrl=response['finalUrl'], title=d.title, description=description, h1=h1, canonical=d.canonicals, bytes=response['bytes'], sha256=hashlib.sha256(response['body']).hexdigest(), responseMs=response['elapsedMs'], wordCount=len(' '.join(d.text).split()), images=len(d.images)))
        for code, ok, evidence, fix in [
            ('title', bool(d.title.strip()), d.title, 'Добавить уникальный title.'),
            ('description', bool(description.strip()), description, 'Добавить описание страницы.'),
            ('h1',len(h1)==1, h1,'Оставить один содержательный H1.'),
            ('lang',d.lang.lower().startswith('ru'),d.lang,'Указать lang="ru".'),
            ('viewport',bool(d.meta.get('viewport')),d.meta.get('viewport'),'Добавить meta viewport.'),
            ('canonical',len(d.canonicals)==1,d.canonicals,'Указать один канонический URL.'),
            ('jsonld',not d.json_errors,d.json_errors,'Исправить синтаксис JSON-LD.'),
        ]:
            if not ok: self.add('page.'+code,'error',f'Ошибка {code}',url,evidence,fix)
        robots = ','.join(d.meta.get('robots',[])+d.meta.get('googlebot',[])+d.meta.get('yandex',[])) + ',' + response['headers'].get('x-robots-tag','')
        if re.search(r'\bnoindex\b|\bnone\b',robots,re.I): self.add('page.noindex','error','Страница закрыта от индексирования',url,robots,'Проверить назначение noindex.')
        for bot in ('Googlebot','YandexBot'):
            if self.robot and not self.robot.can_fetch(bot,url): self.add('page.robots-block','error',f'{bot} закрыт в robots.txt',url,'','Разрешить индексируемую страницу.')
        for canonical in d.canonicals:
            expected = self.expected + up.urlsplit(url).path
            if not up.urlsplit(canonical).scheme or normalized(canonical)!=normalized(expected):
                self.add('page.canonical-target','error','Canonical расходится с ожидаемым URL',url,dict(actual=canonical,expected=expected),'Проверить основную версию страницы и домен.')
        for name, value, minimum, maximum in [('title',d.title,25,70),('description',description,70,180)]:
            if value and not minimum <= len(value) <= maximum: self.add('page.'+name+'-length','warning',f'Длина {name} требует редакторской проверки',url,dict(characters=len(value),value=value),'Оценить смысл и отображение сниппета; длина сама по себе не запрет индексирования.')
        if not d.meta.get('og:title') or not d.meta.get('og:image') or not d.meta.get('twitter:card'):
            self.add('page.social','warning','Неполные метатеги для соцсетей',url,'','Проверить OG и Twitter Card.')
        for image in d.meta.get('og:image',[]):
            d.assets.add(image)
            if not up.urlsplit(image).scheme: self.add('page.og-relative','warning','Относительный og:image',url,image,'Использовать абсолютный URL.')
        missing_alt = [i.get('src','') for i in d.images if 'alt' not in i]
        if missing_alt: self.add('page.alt','error','У изображений отсутствует alt',url,missing_alt,'Добавить осмысленный alt либо пустой alt для декора.')
        repeats = [key for key,n in collections.Counter(d.ids).items() if n>1]
        if repeats: self.add('page.duplicate-id','error','Дублирующиеся HTML ID',url,repeats,'Назначить уникальные идентификаторы.')
        blank = sum(link in ('','#') for link in d.links)
        if blank: self.add('page.placeholder-links','warning','Ссылки-заглушки',url,dict(count=blank),'Проверить навигацию, политику и оферту; логотип с # оценивать отдельно.')
        broken = []
        for link in d.links:
            absolute = up.urljoin(url,link); p = up.urlsplit(absolute)
            if link.startswith('#') and p.fragment and not p.fragment.startswith('product-') and p.fragment not in d.ids: broken.append(link)
        if broken: self.add('page.anchor','error','Якорь не найден в HTML',url,sorted(set(broken)),'Исправить href или идентификатор секции.')
        nodes = [n for value in d.structured for n in schema_nodes(value)]
        products = [n for n in nodes if n.get('@type')=='Product']
        if products:
            no_page = [p.get('sku',p.get('name')) for p in products if not p.get('url') or up.urlsplit(p.get('url','')).fragment]
            if no_page: self.add('seo.product-pages','warning','Товары не имеют отдельных URL в JSON-LD',url,no_page,'Создать страницы товаров с уникальным контентом, ссылками, canonical и sitemap; хеш не отдельная страница Google.')
            no_rich = [p.get('sku',p.get('name')) for p in products if not any(p.get(k) for k in ('offers','review','aggregateRating'))]
            if no_rich: self.add('seo.product-rich-result','warning','Не выполнены условия Product rich results',url,no_rich,'Для цены по запросу не выдумывать offers/цену 0/отзывы. Зафиксировать ограничение; валидный JSON не гарантирует расширенный результат.')
        if response['bytes'] > self.config['budgets']['htmlBytes']: self.add('budget.html','warning','HTML превышает бюджет',url,response['bytes'],'Сократить повторяющиеся данные и разметку после измерения.')
        for asset in d.assets:
            a = up.urljoin(url,asset)
            if up.urlsplit(a).scheme in ('https','http') and self.same_origin(a): self.assets[normalized(a)] = None
        js_total = sum(self.fetch(up.urljoin(url,u),head=True)['bytes'] for u in d.script_sources if self.same_origin(up.urljoin(url,u)))
        if js_total > self.config['budgets']['initialJsBytes']: self.add('budget.js','warning','JS в исходном HTML превышает бюджет',url,js_total,'Проверить загрузку и main-thread работу в Lighthouse; это не измерение фактического трафика браузера.')
        return d

    def run(self):
        sm = self.sitemap(); queue = list(dict.fromkeys([self.base+p for p in self.config['seeds']] + sm)); seen=set()
        while queue and len(seen)<self.config['maxPages']:
            url = normalized(queue.pop(0))
            if url in seen or not self.same_origin(url): continue
            seen.add(url); d = self.page(url)
            if d:
                for link in d.links:
                    absolute = up.urljoin(url,link); p=up.urlsplit(absolute)
                    if p.scheme not in ('http','https') or not self.same_origin(absolute): continue
                    if p.query or p.fragment or re.search(r'\.(?!html?$)[a-z0-9]{1,6}$',p.path,re.I): continue
                    queue.append(normalized(absolute))
        if queue: self.add('crawl.page-limit','warning','Обход остановлен лимитом страниц',self.base,self.config['maxPages'],'Расширить лимит после проверки области обхода.')
        for key in ('title','description'):
            grouped=collections.defaultdict(list)
            for p in self.pages:
                if p[key]: grouped[p[key]].append(p['url'])
            for value,urls in grouped.items():
                if len(urls)>1:self.add('page.duplicate-'+key,'warning',f'Повторяющийся {key}',self.base,dict(value=value,urls=urls),'Написать уникальный метатег для каждой страницы.')
        if len(self.assets)>self.config['maxAssets']: self.add('crawl.asset-limit','warning','Проверена только часть ассетов',self.base,len(self.assets),'Увеличить maxAssets для полного охвата.')
        asset_urls=list(self.assets)[:self.config['maxAssets']]
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
            responses=list(executor.map(lambda u:self.fetch(u,head=True),asset_urls))
        for response in responses:
            url=response['url']; self.assets[url]={k:v for k,v in response.items() if k!='body'}
            if response['status']!=200:self.add('asset.status','error','Недоступный ассет',url,response['status'],'Исправить ссылку или публикацию файла.')
            elif 'text/html' in response['headers'].get('content-type','') and not url.endswith('.html'): self.add('asset.soft404','error','Вместо ассета возвращается HTML',url,response['headers'],'Исправить маршрутизацию/файл; 200 не доказывает наличие картинки.')
            elif re.search(r'\.(webp|png|jpe?g)$',url,re.I) and response['bytes']>self.config['budgets']['imageBytes']: self.add('budget.image','warning','Изображение превышает бюджет',url,response['bytes'],'Подготовить подходящие размеры и srcset.')
        missing=self.fetch(self.base+'/audit-nonexistent-963c0cd3145d/')
        if missing['status'] not in (404,410): self.add('http.soft404','error','Несуществующая страница не возвращает 404/410',missing['url'],missing['status'],'Настроить настоящий статус 404 вместо SPA fallback 200.')
        return dict(scope=self.scope,generatedAt=dt.datetime.now(dt.timezone.utc).isoformat(),baseUrl=self.base,pages=self.pages,assets=self.assets,findings=self.findings,limits=dict(maxPages=self.config['maxPages'],maxAssets=self.config['maxAssets']),coverage=dict(browser=False,formsSubmitted=False,externalLinksChecked=False,fieldVitals=False),manualReview=self.config['manualReview'])


def main():
    p=argparse.ArgumentParser(); p.add_argument('--static-dir'); p.add_argument('--url'); p.add_argument('--output',default='reports/site-audit'); p.add_argument('--config',default='audit.config.json'); args=p.parse_args()
    audit=Audit(json.loads(Path(args.config).read_text()),args.static_dir,args.url); report=audit.run()
    out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    (out/f'{audit.scope}.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    counts=collections.Counter(f['severity'] for f in report['findings'])
    print(f"{audit.scope}: {len(report['pages'])} pages, {len(report['assets'])} assets; {counts['error']} errors, {counts['warning']} warnings → {out}")
    return 1 if counts['error'] else 0


if __name__=='__main__': raise SystemExit(main())

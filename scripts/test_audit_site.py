import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location('audit_site',Path(__file__).with_name('audit-site.py'))
module=importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
BASE='https://xn--36-6kcao2dwaf3k.xn--p1ai'

class AuditTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(); self.root=Path(self.temp.name)
        self.config=dict(siteUrl=BASE,seeds=['/','/contact/'],maxPages=10,maxAssets=10,timeoutSeconds=2,budgets=dict(htmlBytes=450000,initialJsBytes=950000,imageBytes=500000),manualReview=[])
        (self.root/'robots.txt').write_text(f'User-agent: *\nAllow: /\nSitemap: {BASE}/sitemap.xml')
        (self.root/'sitemap.xml').write_text(f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{BASE}/</loc></url><url><loc>{BASE}/contact/</loc></url></urlset>')
        (self.root/'contact').mkdir()
        self.write('/', 'Главная страница тестового магазина')
        self.write('/contact/','Контакты и способы связи с магазином')

    def tearDown(self): self.temp.cleanup()

    def write(self,path,title,extra=''):
        target=self.root/'index.html' if path=='/' else self.root/path.strip('/')/'index.html'
        target.write_text(f'<!doctype html><html lang="ru"><title>{title}</title><meta name="description" content="Уникальное описание {title}"><meta name="viewport" content="width=device-width"><link rel="canonical" href="{BASE}{path}"><h1>Магазин <span>Снаряга36</span></h1><a href="/contact/">Контакты</a>{extra}</html>')

    def run_audit(self):return module.Audit(self.config,static_dir=self.root).run()
    def ids(self):return [f['id'] for f in self.run_audit()['findings']]

    def test_nested_heading_text_and_excluded_scripts(self):
        d=module.Document('<h1>Один <span>два</span></h1><script>secret text</script><p>видимый</p>')
        self.assertEqual(d.headings,[(1,'Один два')]);self.assertNotIn('secret text',' '.join(d.text))

    def test_idn_and_fragments_normalize(self):
        self.assertEqual(module.normalized('https://снаряга36.рф/#catalog'),BASE+'/')

    def test_valid_pages_are_not_errors_and_404_is_accepted(self):
        result=self.run_audit();self.assertEqual(len(result['pages']),2)
        self.assertFalse([f for f in result['findings'] if f['severity']=='error'])
        self.assertFalse(result['coverage']['fieldVitals'])

    def test_missing_asset_is_not_silently_skipped(self):
        self.write('/','Главная страница тестового магазина','<img src="/missing.webp" alt="Фото">')
        self.assertIn('asset.status',self.ids())

    def test_invalid_jsonld_is_reported(self):
        self.write('/','Главная страница тестового магазина','<script type="application/ld+json">{invalid}</script>')
        self.assertIn('page.jsonld',self.ids())

    def test_noindex_header_equivalent_meta_is_reported(self):
        self.write('/','Главная страница тестового магазина','<meta name="robots" content="noindex,nofollow">')
        self.assertIn('page.noindex',self.ids())

    def test_robots_disallow_blocks_indexable_page(self):
        (self.root/'robots.txt').write_text('User-agent: *\nDisallow: /contact/')
        self.assertIn('page.robots-block',self.ids())

    def test_mismatched_canonical_is_an_error(self):
        file=self.root/'contact/index.html';file.write_text(file.read_text().replace(BASE+'/contact/',BASE+'/'))
        self.assertIn('page.canonical-target',self.ids())

    def test_duplicate_titles_and_missing_anchors(self):
        self.write('/contact/','Главная страница тестового магазина','<a href="#absent">Переход</a>')
        self.assertIn('page.duplicate-title',self.ids());self.assertIn('page.anchor',self.ids())

    def test_hidden_content_is_not_required_for_optional_product_rich_results(self):
        product={'@type':'Product','name':'Товар','sku':'product1','image':[BASE+'/photo.webp']}
        self.write('/','Главная страница тестового магазина',f'<script type="application/ld+json">{json.dumps(product)}</script>')
        result=self.run_audit();warning=next(f for f in result['findings'] if f['id']=='seo.product-rich-result')
        self.assertEqual(warning['severity'],'warning')

if __name__=='__main__': unittest.main()

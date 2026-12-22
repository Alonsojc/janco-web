"""Protect navigation and the real lead form while the homepage design evolves."""
from collections import Counter
from html.parser import HTMLParser
import json
from pathlib import Path
import unittest
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.anchors = []
        self.forms = []
        self.current_form = None
        self.tabs = []
        self.references = []
        self.links = []

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if attrs.get('id'):
            self.ids.append(attrs['id'])
        if tag == 'a' and attrs.get('href', '').startswith('#'):
            self.anchors.append(attrs['href'][1:])
        if tag == 'a' and 'href' in attrs:
            self.links.append(attrs['href'])
        if tag == 'form':
            self.current_form = {'attrs': attrs, 'fields': []}
            self.forms.append(self.current_form)
        if self.current_form is not None and tag in ('input', 'select', 'textarea'):
            self.current_form['fields'].append(attrs)
        if attrs.get('role') == 'tab':
            self.tabs.append(attrs)
        for name in ('src', 'href'):
            ref = attrs.get(name, '')
            if ref.startswith('/assets/'):
                self.references.append(ref.split('?', 1)[0])

    def handle_endtag(self, tag):
        if tag == 'form':
            self.current_form = None

class HomePageContract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.page = Page()
        cls.page.feed((ROOT / 'index.html').read_text(encoding='utf-8'))

    def test_anchors_remain_unique_and_reachable(self):
        duplicates = [value for value, count in Counter(self.page.ids).items() if count > 1]
        self.assertEqual(duplicates, [])
        self.assertTrue({'inicio', 'producto', 'beneficios', 'demo', 'implementacion', 'contacto', 'recursos'}.issubset(self.page.ids))
        self.assertEqual(set(self.page.anchors) - set(self.page.ids) - {''}, set())

    def test_single_live_lead_form_keeps_contact_and_consent_fields(self):
        forms = [form for form in self.page.forms if 'data-demo-form' in form['attrs']]
        self.assertEqual(len(forms), 1)
        fields = {field['name']: field for field in forms[0]['fields'] if 'name' in field}
        self.assertTrue({'website', 'sistema', 'nombre', 'empresa', 'email', 'telefono', 'mensaje', 'privacidad'}.issubset(fields))
        self.assertEqual(fields['sistema'].get('value'), 'Arrendamiento puro')
        self.assertEqual(fields['privacidad'].get('value'), 'acepto')
        self.assertIn('required', fields['privacidad'])
        self.assertIn('required', fields['nombre'])
        for optional in ('email', 'telefono', 'empresa', 'mensaje'):
            self.assertNotIn('required', fields[optional])
        self.assertEqual(forms[0]['attrs']['method'], 'post')
        self.assertEqual(forms[0]['attrs']['action'], '/api/leads')
        self.assertEqual(fields['website'].get('tabindex'), '-1')

    def test_journey_tabs_have_a_valid_single_initial_selection(self):
        self.assertEqual(len(self.page.tabs), 4)
        self.assertEqual(sum(t.get('aria-selected') == 'true' for t in self.page.tabs), 1)
        self.assertTrue(all(t.get('aria-controls') == 'journey-panel' for t in self.page.tabs))
        self.assertTrue(all(t.get('type') == 'button' for t in self.page.tabs))

    def test_local_assets_are_present(self):
        for reference in self.page.references:
            with self.subTest(asset=reference):
                self.assertTrue((ROOT / reference.lstrip('/')).is_file(), reference)

    def test_private_demo_is_proxied_only_on_its_two_routes(self):
        routes = json.loads((ROOT / 'vercel.json').read_text())['rewrites']
        external = {route['source']: route['destination'] for route in routes
                    if urlsplit(route['destination']).netloc}
        self.assertEqual(external, {
            '/demo': 'https://janco-demo.vercel.app/api/demo?resource=demo',
            '/demo/:resource': 'https://janco-demo.vercel.app/api/demo?resource=:resource',
        })
        self.assertFalse((ROOT / 'demo.html').exists())
        self.assertFalse((ROOT / 'assets/demo').exists())

    def test_private_demo_does_not_inherit_marketing_tracker_permissions(self):
        rules = json.loads((ROOT / 'vercel.json').read_text())['headers']
        effective = {}
        for rule in rules:
            if rule['source'] in ('/(.*)', '/demo/:path*'):
                effective.update({h['key']: h['value'] for h in rule['headers']})
        csp = effective['Content-Security-Policy'].split('; ')
        for directive in ("default-src 'none'", "script-src 'self'", "connect-src 'self'",
                          "form-action 'none'", "frame-ancestors 'none'", "base-uri 'none'"):
            self.assertIn(directive, csp)
        self.assertNotIn('https:', effective['Content-Security-Policy'])
        self.assertEqual(effective['Referrer-Policy'], 'no-referrer')

    def test_demo_and_example_links_across_published_pages(self):
        pages = {'/': self.page}
        routes = json.loads((ROOT / 'vercel.json').read_text())['rewrites']
        for route in routes:
            if route['source'] in ('/demo', '/demo/:resource'):
                continue  # The private demo is handled by its own project.
            page = Page()
            page.feed((ROOT / route['destination'].lstrip('/')).read_text(encoding='utf-8'))
            pages[route['source']] = page
            self.assertIn('/#solicitar-demo', page.links, route['source'])

        self.assertIn('solicitar-demo', self.page.ids)
        self.assertIn('simulador', pages['/recursos/software-cobranza-arrendadoras-mexico'].ids)
        for route, page in pages.items():
            with self.subTest(route=route):
                for link in page.links:
                    url = urlsplit(urljoin('https://janco.tech' + route, link))
                    if url.hostname != 'janco.tech' or not url.fragment:
                        continue
                    self.assertIn(url.path, pages, link)
                    self.assertIn(url.fragment, pages[url.path].ids, link)

if __name__ == '__main__':
    unittest.main()

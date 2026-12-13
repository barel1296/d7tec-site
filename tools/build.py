#!/usr/bin/env python3
"""D7Tec · language build.

English is the source language: index.html, privacy.html, cookies.html and accessibility.html in the
repository root are edited by hand. This script reads them, looks every piece of text up in
i18n/<lang>.json and writes the translated pages to /<lang>/, plus:

  assets/js/lang/<lang>.js   strings used by the scripts (cookie banner, form messages, ...)
  sitemap.xml                every page in every language, with hreflang alternates
  i18n/source.json           the list of English strings to translate (for translators)

It then runs tools/build_lp.py, which builds the campaign landing pages in /lp/ (English only).

It also refreshes two generated blocks inside the English pages (between the <!--i18n:head--> and
<!--i18n:switch--> markers): canonical / hreflang tags and the language switcher.

Usage:
    python3 tools/build.py            build everything, list missing translations
    python3 tools/build.py --strict   same, but exit with an error if anything is missing

No dependencies beyond the Python standard library.
"""
import datetime
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://www.d7tec.com'
PAGES = ['index.html', 'privacy.html', 'cookies.html', 'accessibility.html']
SOURCE = 'en'
LANGS = {            # code: (name shown in the switcher, og:locale)
    'en': ('English', 'en_US'),
    'ru': ('Русский', 'ru_RU'),
    'fr': ('Français', 'fr_FR'),
    'de': ('Deutsch', 'de_DE'),
    'es': ('Español', 'es_ES'),
}
JS_FILES = ['main.js', 'lead.js', 'consent.js', 'a11y.js', 'site.js']

VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
BLOCK = {'address', 'article', 'aside', 'blockquote', 'details', 'div', 'dl', 'dd', 'dt', 'fieldset', 'figure',
         'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'li', 'main', 'nav', 'ol', 'p', 'section',
         'table', 'tbody', 'thead', 'tr', 'td', 'th', 'ul', 'select', 'option', 'label', 'button'}
ATTRS = ('aria-label', 'placeholder', 'title', 'alt')
META = {'description', 'og:title', 'og:description', 'og:image:alt', 'twitter:title', 'twitter:description'}
# Brand names, product names and metric acronyms that are the same in every language.
KEEP = {'d7tec', 'meta', 'google', 'ads', 'tiktok', 'apple', 'unity', 'snapchat', 'applovin', 'moloco', 'mintegral',
        'ironsource', 'liftoff', 'roas', 'cpi', 'ipm', 'ua', 'aso', 'smm', 'mmp', 'loop', 'lagoon', 'iron', 'fjord',
        'saltcrown', 'appsflyer', 'adjust'}

TOKEN = re.compile(r'<!--.*?-->|<script\b.*?</script>|<style\b.*?</style>|<svg\b.*?</svg>|<[^>]+>', re.S | re.I)
WS = re.compile(r'\s+')
WORD = re.compile(r'[^\W\d_]{2,}')
TAG = re.compile(r'</?([a-zA-Z0-9]+)')


def norm(s):
    return WS.sub(' ', s).strip()


def translatable(s):
    """True when the string holds words that are not just brand names or metric acronyms."""
    words = WORD.findall(re.sub(r'<[^>]+>', ' ', html.unescape(s)))
    return any(w.lower() not in KEEP for w in words)


class Node:
    __slots__ = ('tag', 'start', 'end', 'kids', 'text')

    def __init__(self, tag, start):
        self.tag, self.start, self.end, self.kids, self.text = tag, start, start, [], False


def tokenize(src):
    out, pos = [], 0
    for m in TOKEN.finditer(src):
        if m.start() > pos:
            out.append(('text', src[pos:m.start()]))
        raw = m.group(0)
        low = raw[:8].lower()
        if low.startswith('<!--') or low.startswith('<script') or low.startswith('<style') or low.startswith('<svg'):
            out.append(('raw', raw))
        elif raw.startswith('</'):
            out.append(('close', raw))
        elif raw.startswith('<!'):
            out.append(('raw', raw))
        else:
            name = TAG.match(raw).group(1).lower()
            out.append(('void' if name in VOID or raw.endswith('/>') else 'open', raw))
        pos = m.end()
    if pos < len(src):
        out.append(('text', src[pos:]))
    return out


def tree(tokens):
    root = Node('#root', 0)
    stack = [root]
    for i, (kind, raw) in enumerate(tokens):
        if kind == 'open':
            n = Node(TAG.match(raw).group(1).lower(), i)
            stack[-1].kids.append(n)
            stack.append(n)
        elif kind == 'close':
            name = TAG.match(raw).group(1).lower()
            for depth in range(len(stack) - 1, 0, -1):
                if stack[depth].tag == name:
                    stack[depth].end = i
                    del stack[depth:]
                    break
        else:
            n = Node('#' + kind, i)
            n.text = kind == 'text' and bool(raw.strip())
            stack[-1].kids.append(n)
    root.end = len(tokens) - 1
    return root


def has_text(n):
    return n.text or any(has_text(k) for k in n.kids)


def units(n, out):
    """Collect (first_token, last_token) ranges. A unit is the text of the smallest element that holds
    text directly, inline tags included, so a sentence with a link in it stays one string."""
    direct = [k for k in n.kids if k.text]
    if n.tag in ('#root', 'html', 'head', 'body') or not direct:
        for k in n.kids:
            if k.tag == '#text' and k.text:
                out.append((k.start, k.start))
            elif not k.tag.startswith('#'):
                units(k, out)
        return
    if any(k.tag in BLOCK for k in n.kids):
        for k in n.kids:
            if k.text:
                out.append((k.start, k.start))
            elif not k.tag.startswith('#'):
                units(k, out)
        return
    live = [k for k in n.kids if has_text(k)]
    out.append((live[0].start, live[-1].end))


class Page:
    def __init__(self, name):
        self.name = name
        self.src = (ROOT / name).read_text(encoding='utf-8')
        for marker in ('head', 'switch'):          # generated blocks are rebuilt below, never translated
            self.src = re.sub(r'(<!--i18n:%s-->).*?(<!--/i18n:%s-->)' % (marker, marker), r'\1\2', self.src, flags=re.S)
        self.tokens = tokenize(self.src)
        ranges = []
        units(tree(self.tokens), ranges)
        self.ranges = ranges

    def strings(self):
        seen = []
        for a, b in self.ranges:
            s = norm(''.join(raw for _, raw in self.tokens[a:b + 1]))
            if translatable(s):
                seen.append(s)
        for kind, raw in self.tokens:
            if kind in ('open', 'void'):
                for _, val in attr_values(raw):
                    if translatable(val):
                        seen.append(norm(val))
        return seen

    def render(self, look):
        toks = [raw for _, raw in self.tokens]
        for i, (kind, raw) in enumerate(self.tokens):
            if kind in ('open', 'void'):
                for name, val in attr_values(raw):
                    if translatable(val):
                        raw = raw.replace('%s="%s"' % (name, val), '%s="%s"' % (name, look(norm(val))), 1)
                toks[i] = raw
        for a, b in self.ranges:
            chunk = ''.join(raw for _, raw in self.tokens[a:b + 1])
            key = norm(chunk)
            if not translatable(key):
                continue
            lead = chunk[:len(chunk) - len(chunk.lstrip())]
            tail = chunk[len(chunk.rstrip()):]
            toks[a] = lead + look(key) + tail
            for j in range(a + 1, b + 1):
                toks[j] = ''
        return ''.join(toks)


def attr_values(tag):
    found = [(m.group(1), m.group(2)) for m in re.finditer(r'\s(%s)="([^"]*)"' % '|'.join(ATTRS), tag)]
    if tag.lower().startswith('<meta'):
        key = re.search(r'\s(?:name|property)="([^"]*)"', tag)
        val = re.search(r'\scontent="([^"]*)"', tag)
        if key and val and key.group(1) in META:
            found.append(('content', val.group(1)))
    return [(n, v) for n, v in found if v.strip()]


def js_strings():
    out = []
    for f in JS_FILES:
        code = (ROOT / 'assets/js' / f).read_text(encoding='utf-8')
        for m in re.finditer(r"\bth?\('((?:[^'\\]|\\.)*)'\)", code):
            out.append(m.group(1).replace("\\'", "'"))
    return list(dict.fromkeys(out))


def url(lang, name):
    path = '' if name == 'index.html' else name
    return '/' + path if lang == SOURCE else '/%s/%s' % (lang, path)


def head_block(lang, name):
    lines = ['<link rel="canonical" href="%s%s">' % (SITE, url(lang, name))]
    for code in LANGS:
        lines.append('<link rel="alternate" hreflang="%s" href="%s%s">' % (code, SITE, url(code, name)))
    lines.append('<link rel="alternate" hreflang="x-default" href="%s%s">' % (SITE, url(SOURCE, name)))
    if name == 'index.html':
        lines.append('<meta property="og:url" content="%s%s">' % (SITE, url(lang, name)))
        lines.append('<meta property="og:locale" content="%s">' % LANGS[lang][1])
        lines += ['<meta property="og:locale:alternate" content="%s">' % LANGS[c][1] for c in LANGS if c != lang]
    if lang != SOURCE:
        lines.append('<script src="/assets/js/lang/%s.js"></script>' % lang)
    return '\n'.join(lines)


GLOBE = ('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" fill="none" '
         'stroke="currentColor" stroke-width="1.8"/><path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7'
         '-3.9-5.7-3.9-9S9.4 5.7 12 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>')


def switch_block(lang, name, label):
    items = ''.join(
        '<li><a href="%s" lang="%s" hreflang="%s"%s>%s</a></li>' % (
            url(code, name), code, code, ' aria-current="true"' if code == lang else '', LANGS[code][0])
        for code in LANGS)
    return ('<details class="lang"><summary aria-label="%s">%s<span>%s</span></summary><ul>%s</ul></details>'
            % (html.escape(label, quote=True), GLOBE, lang.upper(), items))


def fill(src, marker, content):
    pat = re.compile(r'(<!--i18n:%s-->).*?(<!--/i18n:%s-->)' % (marker, marker), re.S)
    if not pat.search(src):
        raise SystemExit('marker <!--i18n:%s--> is missing' % marker)
    sep = '\n' if marker == 'head' else ''
    return pat.sub(lambda m: m.group(1) + sep + content + sep + m.group(2), src, count=1)


def localise_links(src, lang):
    src = re.sub(r'href="/(#[^"]*)?"', lambda m: 'href="/%s/%s"' % (lang, m.group(1) or ''), src)
    return re.sub(r'href="/(privacy|cookies|accessibility)\.html', lambda m: 'href="/%s/%s.html' % (lang, m.group(1)), src)


def localise_jsonld(src, lang, look, title, description):
    m = re.search(r'(<script type="application/ld\+json">)(.*?)(</script>)', src, re.S)
    if not m:
        return src
    data = json.loads(m.group(2))

    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == 'description' and isinstance(v, str):
                    o[k] = html.unescape(look(html.escape(v, quote=False), quiet=True))
                else:
                    walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(data)
    for node in data.get('@graph', []):
        if node.get('@type') == 'WebPage':
            node['url'] = SITE + url(lang, 'index.html')
            node['@id'] = node['url'] + '#page'
            node['inLanguage'] = lang
            node['name'], node['description'] = html.unescape(title), html.unescape(description)
    body = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    return src[:m.start(2)] + body + src[m.end(2):]


def tags_of(s):
    return sorted(re.findall(r'<[^>]+>', s))


def main():
    strict = '--strict' in sys.argv
    pages = [Page(p) for p in PAGES]
    catalog = {p.name: list(dict.fromkeys(p.strings())) for p in pages}
    catalog['index.html'].append('Language')      # label of the language switcher
    catalog['scripts'] = js_strings()
    seen, source = set(), {}
    for group, strings in catalog.items():      # each string once, in the first group that uses it
        source[group] = [s for s in strings if not (s in seen or seen.add(s))]
    (ROOT / 'i18n').mkdir(exist_ok=True)
    (ROOT / 'i18n/source.json').write_text(json.dumps(source, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    total = sum(len(v) for v in source.values())

    problems = 0
    for lang in LANGS:
        table = {}
        if lang != SOURCE:
            f = ROOT / 'i18n' / (lang + '.json')
            if not f.exists():
                print('%s: i18n/%s.json not found, skipped' % (lang, lang))
                continue
            table = json.loads(f.read_text(encoding='utf-8'))
        missing, broken = [], []

        def look(key, quiet=False, _t=table, _m=missing, _b=broken):
            if lang == SOURCE:
                return key
            val = _t.get(key)
            if not val:
                if not quiet:
                    _m.append(key)
                return key
            if tags_of(val) != tags_of(key):
                _b.append(key)
                return key
            return val

        for p in pages:
            out = p.render(look)
            if lang != SOURCE:                     # before the switcher is filled in: its links stay as they are
                out = out.replace('<html lang="%s">' % SOURCE, '<html lang="%s">' % lang, 1)
                out = localise_links(out, lang)
            out = fill(out, 'head', head_block(lang, p.name))
            out = fill(out, 'switch', switch_block(lang, p.name, look('Language')))
            if lang == SOURCE:
                (ROOT / p.name).write_text(out, encoding='utf-8')
                continue
            if p.name == 'index.html':
                title = re.search(r'<title>(.*?)</title>', out, re.S).group(1)
                desc = re.search(r'<meta name="description" content="([^"]*)"', out).group(1)
                out = localise_jsonld(out, lang, look, title, desc)
            dest = ROOT / lang / p.name
            dest.parent.mkdir(exist_ok=True)
            dest.write_text(out, encoding='utf-8')

        if lang != SOURCE:
            strings = {s: look(s) for s in catalog['scripts']}
            strings = {k: v for k, v in strings.items() if v != k}
            js = ('/* generated by tools/build.py from i18n/%s.json: do not edit */\n'
                  'window.D7_BASE=%s;window.D7_STR=%s;\n'
                  % (lang, json.dumps('/%s/' % lang), json.dumps(strings, ensure_ascii=False, separators=(',', ':'))))
            dest = ROOT / 'assets/js/lang' / (lang + '.js')
            dest.parent.mkdir(exist_ok=True)
            dest.write_text(js, encoding='utf-8')
            missing, broken = list(dict.fromkeys(missing)), list(dict.fromkeys(broken))
            problems += len(missing) + len(broken)
            print('%s: %d strings, %d missing, %d with changed HTML tags' % (lang, total, len(missing), len(broken)))
            for s in missing[:40]:
                print('   missing: ' + s[:110])
            for s in broken[:40]:
                print('   tags differ: ' + s[:110])

    today = datetime.date.today().isoformat()
    rows = ['<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    built = [c for c in LANGS if c == SOURCE or (ROOT / c / 'index.html').exists()]
    for name in PAGES:
        for lang in built:
            rows.append('  <url><loc>%s%s</loc><lastmod>%s</lastmod>' % (SITE, url(lang, name), today))
            for alt in built:
                rows.append('    <xhtml:link rel="alternate" hreflang="%s" href="%s%s"/>' % (alt, SITE, url(alt, name)))
            rows.append('    <xhtml:link rel="alternate" hreflang="x-default" href="%s%s"/></url>' % (SITE, url(SOURCE, name)))
    rows.append('</urlset>')
    (ROOT / 'sitemap.xml').write_text('\n'.join(rows) + '\n', encoding='utf-8')
    print('source: %d strings in i18n/source.json · sitemap: %d urls' % (total, len(PAGES) * len(built)))
    import build_lp          # campaign landing pages (/lp/) reuse blocks of the English home page written above
    build_lp.main()
    if strict and problems:
        raise SystemExit(1)


if __name__ == '__main__':
    main()

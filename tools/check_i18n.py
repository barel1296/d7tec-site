#!/usr/bin/env python3
"""Check a translation file against i18n/source.json without writing anything.
Usage: python3 tools/check_i18n.py de"""
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
lang = sys.argv[1]
source = [s for group in json.loads((root / 'i18n/source.json').read_text(encoding='utf-8')).values() for s in group]
table = json.loads((root / 'i18n' / (lang + '.json')).read_text(encoding='utf-8'))
tags = lambda s: sorted(re.findall(r'<[^>]+>', s))
missing = [s for s in source if not table.get(s)]
broken = [s for s in source if table.get(s) and tags(table[s]) != tags(s)]
entities = [s for s in source if table.get(s) and ('&amp;' in s) != ('&amp;' in table[s]) and '&' in table[s].replace('&amp;', '')]
extra = [k for k in table if k not in set(source)]
for label, rows in (('missing', missing), ('HTML tags differ', broken), ('bare & (must be &amp;)', entities), ('unknown key', extra)):
    for s in rows:
        print('%s: %s' % (label, s[:120]))
print('%s: %d of %d translated, %d problems' % (lang, len(source) - len(missing), len(source), len(missing) + len(broken) + len(entities) + len(extra)))
sys.exit(1 if missing or broken or entities or extra else 0)

#!/usr/bin/env python3
"""Render assets/og.jpg (1200x630 share image) from the live hero markup.

Usage: python3 tools/og.py
Needs Google Chrome (headless) and ImageMagick. Run it after the hero design
changes, then commit assets/og.jpg. Link previews are cached by the apps that
show them, so bump the ?v= on the og:image URLs in index.html when the image
changes, then rebuild with tools/build.py.
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

PAGE = '''<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<link rel="stylesheet" href="{root}/assets/css/site.css">
<link rel="stylesheet" href="{root}/assets/css/home.css">
<style>
*,*::before,*::after{{animation:none!important;transition:none!important}}
html,body{{width:1200px;height:630px;margin:0;overflow:hidden;background:#fff}}
.og{{position:relative;width:1200px;height:630px;overflow:hidden;text-align:center}}
.og-logo{{display:block;width:150px;margin:44px auto 0;color:var(--ink,#1d1d1f)}}
.og h1{{margin:30px 0 0;font-size:92px;line-height:1.04;letter-spacing:-.035em;font-weight:600}}
.og .og-sub{{margin:16px 0 0;font-size:31px;line-height:1.2;font-weight:500;letter-spacing:-.01em}}
.og .hero-stage{{--dw:300px;margin:40px auto 0;width:1040px;max-width:none}}
.og .note-v{{font-size:60px}}
.og .note-k{{font-size:20px}}
.og .note-d{{font-size:19px}}
.og .note sup{{display:none}}
.og .notes--l .note:nth-child(1),.og .notes--r .note:nth-child(1){{top:36px}}
.og .notes .note:nth-child(2){{display:none}}
</style></head><body>
{defs}
<div class="og">
  <svg class="og-logo" viewBox="14 13 756 162"><use href="#d7-wordmark"/></svg>
  <h1>We scale mobile games.</h1>
  <p class="og-sub">Strategy. Creative. User Acquisition. Analytics.</p>
  {stage}
</div>
</body></html>
'''


def main():
    html = (ROOT / 'index.html').read_text(encoding='utf-8')
    defs = re.search(r'<svg width="0" height="0".*?</svg>', html, re.S).group(0)
    stage = re.search(r'<div class="hero-stage">.*?</figure>.*?</div>\s*</div>\s*</div>', html, re.S)
    if not stage:
        sys.exit('hero-stage block not found in index.html')
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / 'og.html'
        shot = Path(tmp) / 'og.png'
        page.write_text(PAGE.format(root=ROOT.as_uri(), defs=defs, stage=stage.group(0)), encoding='utf-8')
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                        '--force-device-scale-factor=1', '--window-size=1200,630',
                        '--allow-file-access-from-files', '--virtual-time-budget=4000',
                        f'--screenshot={shot}', page.as_uri()],
                       check=True, capture_output=True)
        subprocess.run(['magick', str(shot), '-crop', '1200x630+0+0', '+repage', '-strip',
                        '-interlace', 'none', '-sampling-factor', '4:2:0', '-quality', '88',
                        str(ROOT / 'assets' / 'og.jpg')], check=True)
    print('wrote assets/og.jpg')


if __name__ == '__main__':
    main()

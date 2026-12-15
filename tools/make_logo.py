#!/usr/bin/env python3
"""Erzeugt die Logo-Dateien aus dem Hubble-Bild des Pferdekopfnebels (src/logo/horsehead.jpg, quadratisch beschnitten).

Bild: NASA, ESA, and The Hubble Heritage Team (STScI/AURA) – Nennung steht klein unten links im App-Symbol,
im Startbanner und im Dialog „Über Sidera“.

Ausgabe:
  src/logo/banner.jpg      rechte Bildfläche des Startbanners (420×360 CSS-Pixel, doppelt aufgelöst)
  src/logo/mark.png        kleines Symbol für Kopfzeile und Favicon (64×64, abgerundet)
  desktop/build/icon.png   App-Symbol 1024×1024 mit Schriftzug „Sidera“ und Bildnachweis
Aufruf: python3 tools/make_logo.py   (braucht Pillow und Playwright/Chromium)
"""
import asyncio, base64, io, os, sys
from PIL import Image, ImageDraw, ImageEnhance

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src', 'logo', 'horsehead.jpg')
CREDIT = 'NASA, ESA, and The Hubble Heritage Team (STScI/AURA)'


def banner(im):
    # Kopf samt Stern über der Stirn; Seitenverhältnis der Bildfläche 420:360
    w = im.width; h = round(w * 360 / 420); y0 = 30
    im.crop((0, y0, w, y0 + h)).resize((840, 720), Image.LANCZOS).save(
        os.path.join(ROOT, 'src', 'logo', 'banner.jpg'), quality=80, optimize=True, progressive=True)


def mark(im):
    # enger Ausschnitt um den Kopf; für die kleine Darstellung etwas mehr Kontrast
    m = im.crop((140, 110, 1110, 1080)).resize((64, 64), Image.LANCZOS)
    m = ImageEnhance.Contrast(m).enhance(1.15)
    m = ImageEnhance.Brightness(m).enhance(1.12).convert('RGBA')
    mask = Image.new('L', (256, 256), 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, 255, 255), 56, fill=255)
    m.putalpha(mask.resize((64, 64), Image.LANCZOS))
    m.save(os.path.join(ROOT, 'src', 'logo', 'mark.png'), optimize=True)


async def icon(im):
    sys.path.insert(0, os.path.join(ROOT, 'test'))
    from pwlaunch import launch
    from playwright.async_api import async_playwright
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=94)
    img = base64.b64encode(buf.getvalue()).decode()
    font = base64.b64encode(open(os.path.join(ROOT, 'src', 'fonts', 'inter-latin-600-normal.woff2'), 'rb').read()).decode()
    font4 = base64.b64encode(open(os.path.join(ROOT, 'src', 'fonts', 'inter-latin-400-normal.woff2'), 'rb').read()).decode()
    html = f'''<!DOCTYPE html><html><head><style>
@font-face{{font-family:I;font-weight:600;src:url(data:font/woff2;base64,{font}) format('woff2')}}
@font-face{{font-family:I;font-weight:400;src:url(data:font/woff2;base64,{font4}) format('woff2')}}
html,body{{margin:0;background:transparent}}
.t{{position:absolute;left:64px;top:64px;width:896px;height:896px;border-radius:200px;overflow:hidden;background:#000 url(data:image/jpeg;base64,{img}) center/cover}}
.s{{position:absolute;inset:0;background:linear-gradient(to bottom,rgba(0,0,0,0) 52%,rgba(8,6,6,.62) 100%)}}
.n{{position:absolute;left:0;right:0;bottom:112px;text-align:center;font:600 168px/1 I;letter-spacing:-2px;color:#fff;text-shadow:0 4px 24px rgba(0,0,0,.55)}}
.c{{position:absolute;left:112px;bottom:38px;font:400 13px/1 I;color:rgba(255,255,255,.38);white-space:nowrap}}
</style></head><body><div class="t"><div class="s"></div><div class="n">Sidera</div><div class="c">{CREDIT}</div></div></body></html>'''
    async with async_playwright() as p:
        b = await launch(p); pg = await b.new_page(viewport={'width': 1024, 'height': 1024})
        await pg.set_content(html); await pg.evaluate('document.fonts.ready')
        await pg.screenshot(path=os.path.join(ROOT, 'desktop', 'build', 'icon.png'), omit_background=True)
        await b.close()


if __name__ == '__main__':
    im = Image.open(SRC).convert('RGB')
    banner(im); mark(im); asyncio.run(icon(im))
    for f in ('src/logo/banner.jpg', 'src/logo/mark.png', 'desktop/build/icon.png'):
        print(f, os.path.getsize(os.path.join(ROOT, f)) // 1024, 'KB')

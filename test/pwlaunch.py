"""Chromium für die Browser-Tests starten – auch wenn die installierte Playwright-Version nicht zu den
mitgelieferten Browsern passt (dann wird ein vorhandenes Chrome/Chromium benutzt)."""
import os

CANDIDATES = ['/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']


async def launch(p, **kw):
    try:
        return await p.chromium.launch(**kw)
    except Exception as e:  # Executable doesn't exist …
        for exe in CANDIDATES:
            if os.path.exists(exe):
                return await p.chromium.launch(executable_path=exe, args=list(kw.pop('args', [])) + ['--no-sandbox'], **kw)
        raise e

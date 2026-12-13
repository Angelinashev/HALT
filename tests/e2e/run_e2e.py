"""
Наскрізний (e2e) тест: справжній Chrome із завантаженим розширенням із dist/,
підставний LLM-сервер і тестова сторінка у розмітці ChatGPT.
Запуск: npm run e2e  (потрібні: pip install playwright; встановлений Chrome або `playwright install chromium`)
"""
import asyncio, os, shutil, subprocess, sys, tempfile, time
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
DIST = ROOT / "dist"
OUT = Path(__file__).parent / "out"
CHROME = os.environ.get("CHROME_PATH") or shutil.which("google-chrome") or shutil.which("chromium")


def check(cond, msg):
    print(("✅ " if cond else "❌ ") + msg)
    if not cond:
        raise SystemExit(1)


async def main():
    OUT.mkdir(exist_ok=True)
    server = subprocess.Popen([sys.executable, str(Path(__file__).parent / "mock_llm_server.py")])
    time.sleep(1)
    profile = tempfile.mkdtemp()
    try:
        async with async_playwright() as p:
            ctx = await p.chromium.launch_persistent_context(
                profile, headless=True, executable_path=CHROME,
                args=["--headless=new", f"--disable-extensions-except={DIST}", f"--load-extension={DIST}", "--no-sandbox"],
                viewport={"width": 900, "height": 900},
            )
            sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker", timeout=15000)
            ext_id = sw.url.split("/")[2]

            # UC-1: налаштування
            opt = await ctx.new_page()
            await opt.goto(f"chrome-extension://{ext_id}/options.html")
            await opt.select_option("#provider", "custom")
            await opt.fill("#baseUrl", "http://127.0.0.1:8765/v1")
            await opt.click("#load")
            await opt.wait_for_timeout(800)
            check("Знайдено моделей: 2" in await opt.inner_text("#status"), "каталог моделей завантажується")
            await opt.fill("#model", "mock-a")
            await opt.click("#test")
            await opt.wait_for_timeout(800)
            check("все готово" in await opt.inner_text("#status"), "тест з'єднання проходить")
            await opt.select_option("#samples", "3")
            await opt.fill("#baseUrl", "не адреса")
            await opt.click("#save")
            await opt.wait_for_timeout(300)
            check("URL" in await opt.inner_text("#status"), "домен відхиляє некоректну адресу")
            await opt.fill("#baseUrl", "http://127.0.0.1:8765/v1")
            await opt.click("#save")

            # UC-2: перевірка відповіді в чаті
            pg = await ctx.new_page()
            await pg.goto("http://127.0.0.1:8765/chat.html")
            btn = pg.locator(".halt-host >> text=Перевірити на галюцинації")
            await btn.wait_for(timeout=5000)
            await btn.click()
            await pg.locator(".halt-host >> .sum").wait_for(timeout=15000)
            check(await pg.locator("mark.halt-mark").count() == 3, "у відповіді підсвічено 3 факти")
            card = await pg.locator(".halt-host >> .card").first.inner_text()
            check("Гагарін" in card and "схоже на помилку" in card, "вигадка позначена як помилка")
            await pg.screenshot(path=str(OUT / "chat.png"), full_page=True)

            # UC-3: перевірка виділеного тексту
            await pg.evaluate("""() => {
              const t = document.getElementById('other').firstChild, r = document.createRange();
              r.setStart(t, 0); r.setEnd(t, t.length);
              getSelection().removeAllRanges(); getSelection().addRange(r);
              document.getElementById('other').dispatchEvent(new MouseEvent('mouseup', {bubbles: true, composed: true}));
            }""")
            fab = pg.locator(".halt-host >> text=Перевірити факти")
            await fab.wait_for(timeout=3000)
            await fab.click()
            await pg.locator(".halt-host .panel >> .sum").wait_for(timeout=15000)
            check(True, "панель для виділеного тексту показує результат")
            await pg.screenshot(path=str(OUT / "selection.png"))

            # UC-5: історія (read model)
            await opt.reload()
            await opt.wait_for_timeout(800)
            check(await opt.locator(".hist").count() >= 2, "історія показує виконані перевірки")
            await opt.screenshot(path=str(OUT / "options.png"), full_page=True)
            await ctx.close()
    finally:
        server.terminate()
        shutil.rmtree(profile, ignore_errors=True)
    print("Усі e2e-сценарії пройдено. Скріншоти: tests/e2e/out/")


asyncio.run(main())

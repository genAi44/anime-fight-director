#!/usr/bin/env python3
"""QA: render N evenly spaced frames (or --frames 10,20,...) into one contact sheet PNG so the director can LOOK at the fight.
usage: python3 contact_sheet.py PROJECT_DIR [--n 12] [--frames a,b,c] [--cols 4] [--out out/sheet.png]"""
import argparse, base64, io, pathlib
from PIL import Image
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument("project"); ap.add_argument("--n", type=int, default=12)
ap.add_argument("--frames", default=""); ap.add_argument("--cols", type=int, default=4); ap.add_argument("--out", default="out/sheet.png"); ap.add_argument("--page", default="index.html")
ap.add_argument("--w", type=int, default=480)
a = ap.parse_args(); proj = pathlib.Path(a.project).resolve()
with sync_playwright() as p:
    b = p.chromium.launch(args=["--allow-file-access-from-files"]); pg = b.new_page(viewport={"width": 1280, "height": 720}); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.goto((proj / a.page).as_uri() + "?render=1"); pg.wait_for_function("window.__ready===true", timeout=15000)
    man = pg.evaluate("manifest()"); n = man["frames"]
    idx = [int(x) for x in a.frames.split(",")] if a.frames else [int(i * (n - 1) / (a.n - 1)) for i in range(a.n)]
    ims = []
    for i in idx:
        pg.evaluate(f"renderFrame({i})"); d = pg.evaluate("document.querySelector('canvas').toDataURL('image/png')").split(",", 1)[1]
        im = Image.open(io.BytesIO(base64.b64decode(d))).convert("RGB"); h = int(im.height * a.w / im.width); ims.append((i, im.resize((a.w, h))))
    b.close()
cols = a.cols; rows = (len(ims) + cols - 1) // cols; w, h = ims[0][1].size; sheet = Image.new("RGB", (cols * w, rows * h), "#000")
from PIL import ImageDraw
for k, (i, im) in enumerate(ims):
    sheet.paste(im, ((k % cols) * w, (k // cols) * h)); ImageDraw.Draw(sheet).text(((k % cols) * w + 6, (k // cols) * h + 4), f"f{i} {i/man['fps']:.2f}s", fill="#ff0")
out = proj / a.out; out.parent.mkdir(parents=True, exist_ok=True); sheet.save(out); print("sheet ->", out, "| frames:", man["frames"], "| seconds:", round(man["seconds"], 2))
if errs: print("PAGE ERRORS:", *errs, sep="\n  ")

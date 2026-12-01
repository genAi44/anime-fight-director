#!/usr/bin/env python3
"""Render an AFD fight page to MP4 (frame-exact, deterministic).

usage: python3 render_video.py PROJECT_DIR [--out out/fight.mp4] [--fps N] [--sfx] [--scale 1.0]
Steps: Playwright loads index.html -> calls renderFrame(i) -> PNG bytes piped to ffmpeg.
If --sfx is given, make_sfx.py builds audio from manifest events and it is muxed in.
"""
import argparse, base64, json, subprocess, sys, os, pathlib
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("project"); ap.add_argument("--out", default="out/fight.mp4")
ap.add_argument("--page", default="index.html"); ap.add_argument("--sfx", action="store_true")
ap.add_argument("--music", default=None, help="optional music file to mix under SFX")
ap.add_argument("--crf", default="16"); ap.add_argument("--start", type=int, default=0); ap.add_argument("--end", type=int, default=-1)
a = ap.parse_args()

proj = pathlib.Path(a.project).resolve(); out = proj / a.out; out.parent.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--allow-file-access-from-files"])
    pg = b.new_page(viewport={"width": 1280, "height": 720})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    pg.goto((proj / a.page).as_uri() + "?render=1"); pg.wait_for_function("window.__ready===true", timeout=15000)
    man = pg.evaluate("manifest()"); (proj / "out").mkdir(exist_ok=True)
    (proj / "out" / "manifest.json").write_text(json.dumps(man, indent=1))
    fps, n = man["fps"], man["frames"]; end = n if a.end < 0 else min(a.end, n)
    print(f"{man['width']}x{man['height']} @ {fps}fps, {n} frames, {man['seconds']:.2f}s")
    silent = out.with_suffix(".silent.mp4")
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "png", "-i", "-",
                           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", a.crf, "-preset", "medium", str(silent)], stdin=subprocess.PIPE)
    for i in range(a.start, end):
        pg.evaluate(f"renderFrame({i})")
        data = pg.evaluate("document.querySelector('canvas').toDataURL('image/png')").split(",", 1)[1]
        ff.stdin.write(base64.b64decode(data))
        if i % 24 == 0: print(f"  frame {i}/{end}", flush=True)
    ff.stdin.close(); ff.wait(); b.close()
    if errs: print("PAGE ERRORS:", *errs[:5], sep="\n  ")

if a.sfx:
    here = pathlib.Path(__file__).parent
    wav = proj / "out" / "sfx.wav"
    subprocess.check_call([sys.executable, str(here / "make_sfx.py"), str(proj / "out" / "manifest.json"), str(wav)])
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(silent), "-i", str(wav)]
    if a.music: cmd += ["-i", a.music, "-filter_complex", "[2:a]volume=0.35[m];[1:a][m]amix=inputs=2:duration=first[aa]", "-map", "0:v", "-map", "[aa]"]
    else: cmd += ["-map", "0:v", "-map", "1:a"]
    cmd += ["-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", str(out)]
    subprocess.check_call(cmd); silent.unlink()
else:
    silent.rename(out)
print("DONE ->", out)

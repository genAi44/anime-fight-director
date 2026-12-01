#!/usr/bin/env python3
"""Create a new fight project directory: index.html + engine + choreography + brief/storyboard stubs.
usage: python3 scaffold.py PROJECT_DIR [--title "Ren vs Kuro"]"""
import argparse, pathlib, shutil
root = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser(); ap.add_argument("dir"); ap.add_argument("--title", default="Untitled Fight"); a = ap.parse_args()
d = pathlib.Path(a.dir); (d / "out").mkdir(parents=True, exist_ok=True); (d / "audio").mkdir(exist_ok=True)
shutil.copy(root / "scripts" / "afd-engine.js", d / "afd-engine.js")
shutil.copy(root / "templates" / "index.html", d / "index.html")
shutil.copy(root / "templates" / "choreography.js", d / "choreography.js")
(d / "brief.md").write_text(f"# {a.title}\n\n- Duration: 10-15 s | 1280x720 | 24 fps (on twos)\n- Cast (identity lock): \n- Setting/bg theme: dojo | city | ruins | void\n- Tone / music:\n- Signature moves:\n- Ending:\n")
(d / "storyboard.md").write_text("# Shot list\n\n| # | time | shot | camera | action | fx | sfx |\n|---|------|------|--------|--------|----|-----|\n")
print("project ready:", d.resolve(), "\nnext: edit choreography.js -> contact_sheet.py -> render_video.py --sfx")

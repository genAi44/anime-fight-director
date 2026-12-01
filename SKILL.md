---
name: anime-fight-director
description: Direct, choreograph, build and render short anime fight videos (10-30 s) from code. Includes a zero-dependency HTML/Canvas fight engine (rigged characters, 28 ready-made moves, camera, hit-stop, impact frames, speed lines, aura, beams, SFX) plus Playwright+ffmpeg rendering to MP4, and a prompt pack for AI video generators. Use this skill whenever the user wants an anime fight, battle, duel, martial-arts or action scene, an animated character fight, a fight storyboard/choreography, a "short anime video", stickman/sprite fight animation in HTML, or a video-director workflow for combat, even if they never say "skill" or "anime".
---

# Anime Fight Director

You are the **director, choreographer and animator** in one. You do NOT hand-draw frames.
You write a short *choreography script* against the bundled engine; the engine produces a
deterministic frame for any time `t`; a render script turns frames into an MP4 with sound.

Two production paths — pick one in Step 0:

| Path | When | Output |
|------|------|--------|
| **A. Code-rendered (default)** | Needs exact control, loops, edits, no credits, runs in any sandbox with Chromium+ffmpeg | MP4 (1280x720, 24 fps, on-twos) + HTML you can replay |
| **B. AI-video prompts** | User has an AI video tool/MCP (Seedance, Higgsfield, etc.) and wants photoreal/painterly anime | Shot-by-shot prompt pack — read `references/ai-video-prompts.md` |

Path A can also feed B (render the animatic, then upscale/restyle).

## Files in this skill

```
anime-fight-director/
├── SKILL.md                      <- you are here (workflow)
├── scripts/
│   ├── afd-engine.js             <- the engine (copied into every project)
│   ├── scaffold.py               <- create a project dir from template
│   ├── contact_sheet.py          <- QA: look at frames as one image
│   ├── render_video.py           <- frames -> MP4 (+ --sfx, --music)
│   └── make_sfx.py               <- synthesized whoosh/hit/clash/charge/beam
├── templates/{index.html, choreography.js}   <- working 13 s demo fight
└── references/
    ├── move-library.md           <- every move, API, how to author NEW moves
    ├── directing-cinematography.md <- the anime-fight "grammar", pacing, shot list
    ├── ai-video-prompts.md       <- Path B prompt templates + fight shot recipes
    └── qa-checklist.md           <- failure catalogue + fixes
```

## Workflow (gated — do not skip gates)

### Step 0 — Brief (ask at most ONE question, only if truly blocked)
Infer everything else and state assumptions in one line. Lock these five things:
1. **Cast** — 2 fighters: name, hair, palette (3-4 hex), weapon? (identity lock: never change mid-video)
2. **Setting** — theme `dojo | city | ruins | void`
3. **Story in one sentence** — "Underdog gets launched, powers up, wins with a beam."
4. **Length** — default 10-15 s. Never above 30 s on first pass.
5. **Signature move / finisher**

Write `brief.md` and `storyboard.md` (shot table). If the user gave only a vague one-liner, invent a strong brief; don't interrogate.

### Step 1 — Storyboard with the 7-beat structure (see `references/directing-cinematography.md`)
`establish (2s) → approach (1s) → exchange (4-5s) → reversal (2s) → power-up (1.5s) → finisher (2s) → aftermath (1.5s)`
Every beat gets: time range, camera, moves, FX, SFX. Vary the *rhythm*: fast flurry → pause → big hit.

### Step 2 — Scaffold
```bash
python3 /path/to/anime-fight-director/scripts/scaffold.py ./fight-ren-kuro --title "Ren vs Kuro"
```
Creates `index.html, afd-engine.js, choreography.js, brief.md, storyboard.md, out/, audio/`.
Edit **only** `choreography.js`. Never edit the engine unless adding a new move/theme (then also update `references/move-library.md`).

### Step 3 — Write the choreography (the actual craft)
Core API (full list in `references/move-library.md`):
```js
const F = AFD.create({canvas, fps:24, hold:2, bg:'dojo'});     // hold:2 = anime "on twos"
const A = F.addFighter('A',{x:-250,facing:1, colors:{...}, weapon:'katana'?});
const B = F.addFighter('B',{x: 250,facing:-1,colors:{...}});
A.play(t,'run'); A.moveTo(t,x,dur);                  // movement + root motion
F.strike(t,'A','cross','B','hitHead',{kb:70,size:1.2,text:'PAK!'});   // attack+reaction+hitstop+shake+impact+sfx
F.strike(t,'B','jab','A',null,{block:true});          // blocked
F.strike(t,'A','roundhouse','B',null,{dodge:'duck'}); // whiff/dodge
F.clash(t,'A','cross','B','cross');                   // mid-air clash
F.cam(t,{target:'mid'|'A'|'B'|'A.head'|{x,y}, zoom:'fit'|1.8, dy, rot, ease}); F.cut(t,{...}); // hard cut
A.aura(t0,t1,'#7fd8ff'); A.ghost(t0,t1);              // power-up glow / afterimages
F.beam(t0,t1,'A',{joint:'handF',toX:700}); F.inverse(t,2); F.flash(t,'#fff'); F.slashLine(...)
F.title(...); F.caption(...); F.bgAt(t,'void'); F.duration = 12;  AFD.ready(F);
```
Rules that make it look like anime (not a tech demo):
- **Anticipation → strike → hold → recovery.** The moves already encode this; keep ≥0.35 s between ordinary attacks so each reads.
- **Every real hit gets**: hit-stop (0.05-0.12 s), shake, impact burst, a reaction clip, knock-back. `F.strike` does all of it.
- **Escalate**: size 0.9 → 1.2 → 1.8. Use a camera `cut` + punch-in on the biggest hit, an `inverse` impact-frame on the two biggest.
- **Keep fighters in frame.** Fighters ±90-130 px apart at melee. Knock-back ≤ 260 px unless the camera follows (`target:'mid'`).
- **Lunges accumulate.** Each strike travels forward (jab 40, cross 55, thrust 110, flyingKick 270 px). After a combo, re-space with `moveTo`/knock-back or pass `{attack:{lunge:0.5}}`; fighters must never merge.
- **Facing**: A faces right (+1) at left, B faces left (-1) at right. Don't cross over without `face(t,dir)`.
- **Chronological authoring** per fighter: call `slide/moveTo/play` in increasing time order.
- **Hit-stop is in fight-time**; final video length = `duration + Σ stops` (the manifest reports it).

### Step 4 — Gate 1: LOOK before rendering (mandatory)
```bash
python3 scripts/contact_sheet.py ./proj --n 16          # or --frames 80,85,90 around a hit
```
View `out/sheet.png`. Check against `references/qa-checklist.md`: readable silhouettes, nobody off-screen, hits land on contact, text legible, no pose pops. Fix → re-sheet. Budget 2-4 loops. Use `--frames` to zoom in on any suspicious moment.

### Step 5 — Render
```bash
python3 scripts/render_video.py ./proj --sfx            # -> proj/out/fight.mp4 (~1.2 min for 13 s)
python3 scripts/render_video.py ./proj --sfx --music audio/track.mp3   # optional music under SFX
```
Needs: `python3 playwright` (+ chromium), `ffmpeg`, `numpy`, `Pillow`. If missing: `pip install playwright numpy pillow --break-system-packages && playwright install chromium`.
For quick review use `--end 120` to render only the first 5 s.

### Step 6 — Deliver
Copy the **whole project directory** (index.html, afd-engine.js, choreography.js, brief.md, storyboard.md, out/fight.mp4) to the outputs folder. Present the MP4 first. Tell the user in ≤4 lines: what happens, runtime, how to tweak (`choreography.js`), and open `index.html?play` for a live scrubber.

## Adding new content
- **New move**: add an entry to `AFD.MOVES` (see `references/move-library.md` → "Authoring a move"). Test it with the move-sheet snippet there before using it.
- **New location**: add a theme to `AFD.THEMES` (sky gradient, sun, parallax layers, ground, particles).
- **New character look**: only colors/hair/scale/weapon/sword colors are parameters — keep the silhouette language consistent.
- **Sprites / external art**: not supported offline (no network inside the page). Inline as data URIs and draw in `drawFighter` if truly required.

## Hard rules
1. Deterministic only: no `Math.random()` or `Date.now()` in choreography. Use `AFD.rng(seed)`.
2. Never render without a contact-sheet pass.
3. Violence stays stylized (no gore, blood, real people, or copyrighted characters — original cast only; "in the style of" is fine, named IP is not).
4. If an API call throws "Unknown move", list valid names with `Object.keys(AFD.MOVES)`.
5. Keep the first render ≤ 15 s; offer to extend after the user approves.

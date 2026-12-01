# Anime Fight Director

**Choreograph and render original anime-style fight scenes with code.** Anime Fight Director is a Claude skill and a small, deterministic HTML/Canvas animation toolkit. Describe a duel, author its choreography in JavaScript, preview the key frames, and render a shareable MP4.

[▶ Watch the demo](media/demo_fight.mp4)

## What you can make

- Short, original two-fighter scenes with 28 built-in moves, including punches, kicks, sword attacks, dodges, reactions, power-ups, and energy blasts.
- Four illustrated settings: dojo, city, ruins, and void.
- Cinematic camera framing and cuts, hit-stop, impact frames, screen shake, speed lines, auras, beams, and afterimages.
- Synthesized sound effects, with optional music.
- A deterministic HTML animatic you can replay, or a shot-by-shot prompt pack for supported AI-video tools.

## Quick start

### Use as a Claude skill

Clone the skill into Claude's skills directory:

```bash
git clone https://github.com/genAi44/anime-fight-director.git ~/.claude/skills/anime-fight-director
```

Then ask Claude for a scene, for example: “Make a 15-second anime sword duel in a city at night.” In Claude apps, you can also zip the repository folder and upload it as a custom skill.

### Run the renderer yourself

Requirements: Python 3, FFmpeg, Playwright with Chromium, NumPy, and Pillow.

```bash
pip install playwright numpy pillow
playwright install chromium

python3 scripts/scaffold.py ./my-fight --title "Ren vs Kuro"
# Edit ./my-fight/choreography.js
python3 scripts/contact_sheet.py ./my-fight
python3 scripts/render_video.py ./my-fight --sfx
```

The MP4 is written to `my-fight/out/fight.mp4`. Add `--music audio/track.mp3` to mix in optional music. Review the contact sheet and adjust the choreography before rendering the final video.

## How it works

1. `scripts/scaffold.py` creates a project from the starter template.
2. You edit `choreography.js` to set the cast, moves, timing, camera, and effects.
3. `scripts/contact_sheet.py` renders sampled frames into a visual QA sheet.
4. `scripts/render_video.py` uses Playwright to capture frames and FFmpeg to encode the MP4; `--sfx` adds synthesized sound from the event manifest.

The engine is a single, zero-dependency JavaScript file. A frame is derived from the choreography and time, making renders reproducible. For more painterly or photoreal results, the skill also includes an optional prompt-based workflow; see [`references/ai-video-prompts.md`](references/ai-video-prompts.md).

## Project guide

- [`SKILL.md`](SKILL.md) — end-to-end directing and rendering workflow
- [`references/move-library.md`](references/move-library.md) — move API and guidance for adding moves
- [`references/directing-cinematography.md`](references/directing-cinematography.md) — pacing and shot construction
- [`references/qa-checklist.md`](references/qa-checklist.md) — visual review checks and fixes
- [`templates/choreography.js`](templates/choreography.js) — editable example fight
- [`media/demo_fight.mp4`](media/demo_fight.mp4) — rendered demo

## License

MIT. See [`LICENSE`](LICENSE).

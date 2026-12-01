# anime-fight-director

A Claude skill that **directs, choreographs and renders short anime fight videos from code**.
An HTML/Canvas engine draws the fighters, a render script turns frames into an MP4 with sound.

- 28 ready-made moves: punches, kicks, sword slashes, dodges, power-up, energy blast, hit reactions
- Camera auto-framing and cuts, hit-stop, screen shake, impact frames, speed lines, aura, beams, afterimages
- 4 backgrounds: dojo, city, ruins, void
- Synthesized sound effects, optional music
- Optional prompt pack for AI video tools (Seedance / Higgsfield)

## Demo
See the demo video in the Releases section (`demo_fight.mp4`).

## Install
```bash
git clone https://github.com/genAi44/anime-fight-director.git ~/.claude/skills/anime-fight-director
```
In the Claude apps, zip the folder and upload it as a custom skill.

## Requirements
Python 3, `playwright` (with Chromium), `ffmpeg`, `numpy`, `Pillow`:
```bash
pip install playwright numpy pillow && playwright install chromium
```

## Use
Ask Claude: *"Make a 15 s anime sword duel in the city at night."*
Or by hand:
```bash
python3 scripts/scaffold.py ./my-fight --title "Ren vs Kuro"
# edit my-fight/choreography.js
python3 scripts/contact_sheet.py ./my-fight
python3 scripts/render_video.py ./my-fight --sfx
```
See `SKILL.md` and `references/` for the full guide.

## License
MIT

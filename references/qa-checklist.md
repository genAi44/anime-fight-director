# QA checklist & failure catalogue
Run `contact_sheet.py` (16 frames) and, around each hit, `--frames hitFrame-2,hitFrame,hitFrame+2,hitFrame+6`.
Frame number = `round((toReal(t)) * fps)`; the `out/manifest.json` lists each event with its real time (`real`).

| Check | Pass condition | Fix |
|-------|----------------|-----|
| Framing | both fighters fully visible in every wide shot | lower knock-back, ensure `target:'mid'`, raise `zoom` floor with explicit `zoom` |
| Contact | at hit frame the limb tip overlaps the defender | adjust fighter spacing (jab ≈ 120-150 px apart, kicks ≈ 160-190, uppercut ≈ 110-140) or `lunge` |
| Pop/jitter | no sudden pose jumps between clips | increase `blend` (`A.play(t,'idle',{blend:0.2})`), make sure clips start from stance |
| Floating feet | feet within ~5 px of floor in guard | tune lf/lb angles so `cos` sums match |
| Overlap | fighters never merge into one blob | spacing ≥ 90 px at idle |
| Facing | A looks right, B left | `face(t,dir)` only when intentionally crossing |
| Readability | text/captions legible, not covered by bars | raise caption `y` or lower `bars` |
| Pacing | big hit ≥ 40 % in; finisher in last 25 % | re-time beats, insert silence |
| Flash safety | no more than 3 full-screen flashes/second | space `flash/inverse` ≥0.4 s apart |
| Audio | every hit has an event; swing whooshes 0.1 s before | add `F.event` |
| Determinism | two renders identical | remove Math.random/Date.now |
| Page errors | `render_video.py` prints none | read message; usually typo in move name |
| Length | video ≈ `duration + Σ hitstops` | check manifest.seconds |

## Common errors
- `Unknown move: x` → `Object.keys(AFD.MOVES)`.
- Blank video → page error before `AFD.ready(F)`; run contact_sheet and read printed PAGE ERRORS.
- Character vanishes → camera `target` object missing `x`/`y`, or zoom `NaN`.
- Playwright launch fails → `playwright install chromium`.
- Slow render → lower fps to 12-18 or render preview with `--end`.

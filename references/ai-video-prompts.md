# Path B — AI video generator prompt pack
Use when the user has Seedance / Higgsfield / Kling-style tools (or an MCP such as `higgsfild`) and wants richer rendering.
Generate **per-shot clips of 3-6 s**, then assemble; one long prompt rarely holds choreography.

## Prompt skeleton (fill every slot)
```
[STYLE] 2D anime, cel-shaded, bold ink outlines, limited animation on twos, high-contrast color, Studio-quality key art
[SUBJECT LOCK] <Name A>: <hair>, <outfit colors>, <weapon>. <Name B>: <hair>, <outfit colors>. Same designs in every shot.
[SETTING] <location, time of day, particles (petals/embers/rain)>
[ACTION — one beat only] <wind-up> then <strike> then <reaction>, <duration 4s>
[CAMERA] <shot size + move: wide static / fast push-in / low-angle tracking / whip-pan / orbit>
[FX] speed lines, impact frame flash, shockwave ring, debris, afterimage trails
[RHYTHM] slow anticipation, explosive strike, 2-frame hold on impact
[NEGATIVE] no gore, no text, no extra limbs, no style drift, no logos
```

## Shot recipes (copy/modify)
1. **Establishing stare-down** — "Wide static shot, two fighters 10 m apart in a cherry-blossom courtyard at sunset, wind blowing scarves, tension, slow push-in, 4 s."
2. **Dash-in** — "Both rush forward, ghost afterimages and horizontal speed lines, low-angle tracking, ends at fist-to-fist distance, 3 s."
3. **Blocked flurry** — "Handheld medium shot, A throws fast jab-cross-kick combo, B blocks each with sparks, camera shakes harder each hit, 4 s."
4. **Launcher** — "Cut to close-up on fist, rising uppercut, white impact frame for 2 frames, B launched skyward, camera tilts up and follows, 4 s."
5. **Power-up** — "Low-angle close-up, A clenches fists, blue aura flames erupt upward, ground cracks, debris floats, screen rumble, 4 s."
6. **Beam finisher** — "Wide shot, A thrusts both palms, huge cyan energy beam crosses frame, B braces then is engulfed, white flash, shockwave ring, 5 s."
7. **Aftermath** — "Slow push-in on A breathing hard, embers drifting, B lying in crater far behind, quiet, 3 s."
8. **Sword clash** — "Two katana collide in a spark burst, freeze for 3 frames, push apart, circle, cut to whip-pan slash that leaves white arc trail, 4 s."

## Consistency tricks
- Re-state the SUBJECT LOCK verbatim in every prompt; generate character reference sheets first, then reuse as image refs.
- Use the code-rendered animatic (Path A) as the *motion reference video* (video-to-video) to keep exact choreography.
- Keep each clip to one verb-chain; "A punches, B falls, A walks away" in one prompt causes drift.
- Always end shots on a held pose so cuts are clean.

## Assembly (ffmpeg)
```bash
printf "file 'shot1.mp4'\nfile 'shot2.mp4'\n" > list.txt && ffmpeg -f concat -safe 0 -i list.txt -c copy fight_all.mp4
ffmpeg -i fight_all.mp4 -i sfx.wav -filter_complex "[0:a][1:a]amix=inputs=2[a]" -map 0:v -map "[a]" -c:v copy out.mp4   # add SFX
```
If an MCP exposes `generate_video`, estimate cost first (`estimate_video_cost`) and confirm with the user before spending credits.

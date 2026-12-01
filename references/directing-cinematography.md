# The grammar of an anime fight

## 1. Twelve principles (what separates "anime" from "two sprites hitting")
1. **Anticipation** — wind-up before every strike (slow-in, 0.06-0.12 s). The viewer must see the punch *coming*.
2. **Snap** — the strike itself is 1-2 frames (`'snap'` ease). Contrast slow vs. instant = power.
3. **Hit-stop** — freeze the *characters* 0.05-0.12 s on contact; effects/shake keep moving.
4. **Impact language** — star burst, ring, sparks, speed lines, onomatopoeia text, screen shake, in that order of size.
5. **Impact frame** — 2 frames of high-contrast inverted silhouette on the biggest 1-2 hits per video (`F.inverse(t,2)`).
6. **On twos** — characters update every 2nd frame (`hold:2`) while camera/FX run at full rate: the classic limited-animation look.
7. **Smear/trails** — fast limbs auto-leave white swoosh trails; swords get thicker ones. Ghost afterimages (`A.ghost`) for dashes/teleports.
8. **Camera is a weapon** — wide for geography, punch-in to hits, low angle (`dy` + zoom) for power-ups, cut on impacts, pull back for the finisher.
9. **Rhythm** — fast-fast-fast / PAUSE / BIG. Never evenly spaced hits. Silence before the finisher.
10. **Reversal** — the loser takes a huge hit, hits the floor, rises; this is the emotional hinge.
11. **Escalation** — punches → kicks → aerial → energy. Each exchange bigger than the last (size 0.9 → 1.2 → 1.8 → 2.5).
12. **Readable silhouettes** — contrasting palettes (light vs dark outfit), different hair, fighters never overlap > 40 %.

## 2. Seven-beat structure for 10-15 s (≈ 12.6 s fight-time)
| Beat | Time | Content | Camera | Notes |
|------|------|---------|--------|-------|
| 1 Establish | 0-2.2 | stances, title card | wide `fit` | wind/petals, held tension |
| 2 Approach | 2.2-3 | both run in, speed lines | `mid` | dust optional |
| 3 Exchange | 3-5.5 | jab, block, kick/duck, counter | `mid`, slight punch-ins | alternate attacker; one block, one whiff |
| 4 Big hit | 5.5-7 | uppercut → launch → fall (hit-stop 0.12, inverse frame, dust) | **cut** to 1.5x then pull back | biggest shake |
| 5 Power-up | 7-9.5 | getUp → charge, aura, rumble text | low push-in on hero, zoom 1.9 | flash on start; rival reacts (block/step back) |
| 6 Finisher | 9.5-11 | blast + beam, flash, inverse, rival launched | wide, shaking | `beam` + `hitBig` sfx |
| 7 Aftermath | 11-12.6 | hero idle, rival down, caption | slow push-in | let it breathe |

Shorter (6-8 s): drop beats 2 and 5. Longer (20-30 s): repeat beats 3-4 with a second reversal, add a sword/aerial segment (`leap`, `clash`) and a bg change (`F.bgAt(t,'void')` for the finisher).

## 3. Shot cheat-sheet
| Intent | Camera call |
|--------|-------------|
| Establishing | `F.cam(0,{target:'mid',zoom:'fit'})` |
| Follow action | leave `target:'mid'` — auto-frames both fighters |
| Punch-in on hit | `F.cut(t,{target:'mid',zoom:1.5,dy:-20})` then `F.cam(t+0.25,{zoom:'fit',ease:'out'})` |
| Hero power-up | `F.cam(t,{target:'A',zoom:1.9,dy:-25})` |
| Villain reveal | `F.cam(t,{target:'B.head',zoom:2.4})` |
| Dutch angle drama | add `rot:-6` |
| Slow push-in ending | `F.cam(t,{target:'A',zoom:1.5,dy:-30,ease:'io'})` |

## 4. Fight types (pick one flavour)
- **Martial-arts duel** — jab, cross, roundhouse, axeKick, spinKick, block, duck; dojo theme; no beam.
- **Swordfight** — give both `weapon:'katana'`; use `slash, slashUp, thrust`, `clash`, `slashLine`, `ghost` dashes; ruins/dojo theme.
- **Shonen super-battle** — add `leap`, `flyingKick`, `charge+aura`, `blast+beam`, `ring`, `bgAt(...'void')`, rumble text.
- **Street brawl** — city theme, hurtIdle fatigue, fewer FX, more hit reactions and stagger.

## 5. Choreography tricks
- *Whiff then punish*: A attacks with `dodge:'duck'`, B counters 0.3 s later — instant narrative.
- *Block chain*: three blocked hits, shake grows, then guard break (`launch`).
- *Teleport*: `A.ghost(t,t+0.4)`, `A.moveTo(t,x,0.12,'snap')`, `F.speed(t,0.3)`.
- *Slow-mo*: make the move `speed:0.5` via `A.play(t,'uppercut',{speed:0.5})` — pair with larger hit-stop.
- *Sound drives picture*: add `F.event(t,'whoosh')` 0.1 s before each swing (`strike` does this) and a silent beat before the finisher.
- *Onomatopoeia*: PAK! (jab), BAKI! (kick), DOOON! (launcher), ガキン! (clash), ゴゴゴ (aura). Size scales with hit size.

## 6. Shot-list template (storyboard.md)
| # | time | shot | camera | action | fx | sfx |
|---|------|------|--------|--------|----|-----|
| 1 | 0-2.2 | wide establish | fit | both idle | title, petals | wind |
| 2 | 2.2-3 | approach | mid | run | speed lines | footsteps/whoosh |
| … | | | | | | |

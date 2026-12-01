# Move library & engine reference

## Move catalogue (`AFD.MOVES`)
| Move | Type | hit (s) | Contact joint | Notes |
|------|------|---------|---------------|-------|
| idle | loop | – | – | breathing stance |
| hurtIdle | loop | – | – | slumped, panting (after taking damage) |
| run | loop | – | – | 0.5 s cycle, pair with `moveTo` |
| jab | strike | .12 | handF | fast, small lunge |
| cross | strike | .16 | handB | back hand, hip drive |
| uppercut | strike | .20 | handB | small hop; great launcher |
| frontKick | strike | .20 | footF | push kick to gut |
| roundhouse | strike | .24 | footB | high kick, leans back |
| axeKick | strike | .30 | footB | leg up → slam down |
| spinKick | strike | .34 | footB | turn-around (sx flip trick) |
| flyingKick | strike | .34 | footF | 270 px lunge + jump; set `lunge:` option to shorten |
| slash / slashUp / thrust | sword | .22/.20/.16 | tip | need `weapon:'katana'` on the fighter |
| blast | ranged | .35 | handF | pair with `F.beam` |
| charge | loop | – | – | power-up; pair with `aura` + shake + `charge` sfx |
| block / guardHit | defence | – | – | `strike(...,{block:true})` plays both |
| dodgeBack / duck / backflip / leap | evasion | – | – | `strike(...,{dodge:'duck'})` |
| hitHead / hitGut / stagger | reactions | – | – | pass as `react` arg |
| launch → fallDown → getUp | big-hit chain | – | – | schedule `fallDown` at hit+0.7, `getUp` ≥0.8 s later |

## API cheat-sheet
```
Fighter: play(t,move,{speed,blend,noLunge,lunge}) slide(t,dx,dur,ease) moveTo(t,x,dur,ease)
         face(t,±1) ghost(t0,t1,color) aura(t0,t1,color,power) xAt(t) joint(t,'handF')
Fight:   strike clash cam cut bgAt hitstop shake punchZoom flash inverse slashLine speed text
         ring dust beam caption title event fx(raw)
Ease:    lin in out io snap back hold
Joints:  hip sh neck head elF handF elB handB kneeF footF kneeB footB tip
Themes:  dojo city ruins void
Events (for SFX): whoosh hit hitBig block clash charge beam land miss
```
`strike` options: `kb` knock-back px, `kbDur`, `size` (impact scale, ≥1.5 = hitBig), `stop` hit-stop s, `shake` px,
`text` onomatopoeia, `color`, `zoom` punch-zoom, `block`, `dodge`+`dodgeDist`, `whiff`, `attack:{speed,lunge}`.

## Pose model
Angles are **absolute degrees from straight-down; positive = toward the facing direction**.
`90` = horizontal forward, `180` = straight up, negative = backward. Props:
`lean` torso lean · `head` · `rot` whole-body rotation (negative = backflip/back-fall) · `air` px above ground ·
`sx` horizontal flip (1 → -1 makes a turn-around; used by spinKick) · `af1/af2` front upper/lower arm ·
`ab1/ab2` back arm · `lf1/lf2` front thigh/shin · `lb1/lb2` back leg · `sw` sword angle · `grip2` two-hand grip ·
`jit` shake px · `expr` 0 calm 1 fierce 2 hurt 3 guard 4 KO.
Straight limb: lower == upper. Knee bend: shin = thigh − bend (e.g. thigh 30, shin 0).
Auto-ground: the lowest joint touches the floor, so just author angles (+ `air`).

## Authoring a move
```js
AFD.MOVES.elbowSmash = { dur:0.45, hit:0.15, contact:'handF', atk:1, lunge:[0.05,0.15,50], keys:[
  [0,    AFD.S()],                                                   // start at stance
  [0.08, AFD.S({af1:40, af2:170, lean:6})],                          // ANTICIPATION (slow-in: default 'io')
  [0.15, AFD.S({af1:88, af2:40, lean:22, lf1:44, lf2:6, expr:1}), 'snap'], // STRIKE (explosive ease)
  [0.25, AFD.S({af1:88, af2:40, lean:22, lf1:44, lf2:6})],           // HOLD (sells the impact)
  [0.45, AFD.S(), 'io']                                              // RECOVERY
]};
```
Rules: keys `[time, pose, ease?]`; unspecified props carry from the previous key. Always begin at `S()` and end at `S()`
(unless it ends in a lying/held pose). Anticipation 0.06-0.12 s, strike ≤0.08 s with `'snap'`, hold 0.06-0.1 s, recovery 0.15-0.25 s.
Feet should stay within ~5 px of the floor in guard poses (tune thigh+shin so `38cos(a1)+38cos(a2)` match on both legs).

### Test a new move quickly
Build a one-off page that plays every move in sequence on fighter A and sheet them (see how the skill author did it:
`F.cam(0,{target:{x:0,y:-110},zoom:1.15})`, `hold:1`, `bars:0`, then `renderFrame(int(hitTime*24))` per move).

## Adding a theme
```js
AFD.THEMES.temple = { top:'#101a3a', bot:'#6a4c93', sun:{x:.7,y:.3,r:110,c:'#fff3d6'}, ground:['#3b2f3a','#1a141a'],
  layers:[['mountain','#3c3a63',.12,200],['pillars','#241f3d',.5,240]], parts:'petals' };  // kinds: mountain|city|pillars; parts: petals|embers|none
```

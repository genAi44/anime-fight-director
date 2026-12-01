/* ============================================================================
 * CHOREOGRAPHY — edit THIS file only. All times are fight-seconds.
 * Beat order: establish -> approach -> exchange -> reversal -> power-up -> finisher -> aftermath
 * ========================================================================== */
const F = AFD.create({ canvas: document.querySelector('canvas'), W: 1280, H: 720, fps: 24, hold: 2, bg: 'dojo', bars: 0.085 });

// ---- 1. CAST (identity lock: never change colors/hair/scale mid-video) -----
const REN  = F.addFighter('A', { x: -250, facing: 1,  scale: 1.3, hair: 'spiky',
  colors: { top: '#f1f1f8', pants: '#2b3a67', accent: '#e63946', hair: '#14101e', aura: '#7fd8ff' } });
const KURO = F.addFighter('B', { x: 250,  facing: -1, scale: 1.3, hair: 'spiky',
  colors: { top: '#b3262d', pants: '#1d1d28', accent: '#ffd166', hair: '#c9cbe0', aura: '#ff7a5c' } });

// ---- 2. ESTABLISH ----------------------------------------------------------
REN.play(0, 'idle'); KURO.play(0, 'idle');
F.cam(0, { target: 'mid', zoom: 'fit' });
F.title(0.3, 'REN  vs  KURO', 'The Final Duel', 2.0);

// ---- 3. APPROACH (run in, speed lines) -------------------------------------
REN.play(2.2, 'run');  REN.moveTo(2.2, -95, 0.7, 'io');
KURO.play(2.2, 'run'); KURO.moveTo(2.2, 95, 0.7, 'io');
F.speed(2.3, 0.6, { color: '#ffffff' });
REN.play(2.95, 'idle'); KURO.play(2.95, 'idle');

// ---- 4. EXCHANGE: jab -> block -> whiff/duck -> uppercut launch ------------
F.strike(3.4, 'A', 'jab', 'B', 'hitHead', { kb: 55, size: 0.9, text: 'PAK!' });
F.strike(4.1, 'B', 'cross', 'A', 'hitGut', { kb: 40, block: true });
F.strike(4.9, 'A', 'roundhouse', 'B', null, { dodge: 'duck', dodgeDist: 0 });
F.cut(5.5, { target: 'mid', zoom: 1.5, dy: -20 });                       // cut-in on the big hit
F.strike(5.55, 'B', 'uppercut', 'A', 'launch', { kb: 260, kbDur: 0.7, size: 1.8, stop: 0.12, shake: 22, text: 'DOOON!', zoom: 0.12 });
F.inverse(5.75, 2);                                                       // impact frame at the contact
F.cam(5.8, { target: 'mid', zoom: 'fit', ease: 'out' });
REN.play(6.25, 'fallDown'); F.dust(6.25, REN.xAt(6.25), 9, 1.4); F.shake(6.25, 10, 0.3); F.event(6.25, 'land');
KURO.play(6.1, 'idle');

// ---- 5. REVERSAL: down -> get up -> power-up --------------------------------
REN.play(7.1, 'getUp');
REN.play(8.0, 'charge'); REN.aura(8.0, 9.6, '#7fd8ff', 1.2);
F.cam(8.0, { target: 'A', zoom: 1.9, dy: -25, ease: 'io' });
F.flash(8.0, '#bfeaff', 0.15, 0.7); F.shake(8.0, 5, 1.6); F.event(8.0, 'charge', { dur: 1.4 });
F.text(8.3, REN.xAt(8.3) + 60, -230, 'ゴゴゴ', { size: 60, dur: 1.2 });
KURO.play(8.2, 'block');

// ---- 6. FINISHER: energy beam ------------------------------------------------
F.cam(9.6, { target: 'mid', zoom: 'fit', ease: 'out' });
REN.play(9.6, 'blast');
F.beam(9.95, 10.9, 'A', { color: '#6fe0ff', core: '#ffffff', width: 80, joint: 'handF', toX: 700 });
F.event(9.95, 'beam', { dur: 1.0 }); F.inverse(9.97, 2); F.flash(9.95, '#ffffff', 0.18, 0.85); F.shake(9.95, 14, 1.0);
KURO.play(9.95, 'launch'); KURO.slide(9.95, 230, 0.8, 'out'); F.ring(9.95, KURO.xAt(9.95), -110, 380, '#9fe8ff', 0.5);
F.hitstop(9.95, 0.1); F.event(9.95, 'hitBig', { size: 2 });
REN.play(10.9, 'idle', { blend: 0.25 });

// ---- 7. AFTERMATH ------------------------------------------------------------
F.cam(10.9, { target: 'A', zoom: 1.5, dy: -30, ease: 'io' });
KURO.play(10.75, 'fallDown');
F.caption(11.2, 12.4, 'Ren wins.');
F.duration = 12.6;

AFD.ready(F);

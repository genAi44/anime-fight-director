/* ============================================================================
 * AFD — Anime Fight Director engine (single file, zero dependencies)
 * Deterministic: every frame is a PURE FUNCTION of time -> renderFrame(i) is
 * reproducible, so Playwright can capture frames and ffmpeg can encode them.
 *
 * Conventions
 *  - Times are in SECONDS of "fight time". Hit-stop freezes fight time, so the
 *    final video is longer than fight time by the sum of all hit-stops.
 *  - World: x right, y DOWN, ground at y=0 (things above ground have y<0).
 *  - Pose angles are ABSOLUTE degrees from "straight down", positive = toward
 *    the way the fighter faces. 90 = horizontal forward, 180 = straight up.
 *    Straight leg: shin == thigh. Knee bend: shin = thigh - bend.
 *  - Fighters auto-ground: the lowest body point touches the floor, so you
 *    only author angles (plus `air` for jumps).
 * ========================================================================== */
(function (global) {
  'use strict';
  const RAD = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const EASE = {
    lin: u => u,
    in: u => u * u * u,
    out: u => 1 - Math.pow(1 - u, 3),
    io: u => (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
    snap: u => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * u)),           // explosive strike
    back: u => { const c = 1.70158; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); },
    hold: u => (u >= 1 ? 1 : 0),
  };
  const ease = (n, u) => (EASE[n] || EASE.io)(clamp(u, 0, 1));
  function rng(seed) { // mulberry32 — deterministic randomness
    let a = seed >>> 0;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ------------------------------------------------------------------ POSES */
  const STANCE = {
    lean: 8, head: -5, rot: 0, air: 0, sx: 1,
    af1: 55, af2: 120, ab1: 35, ab2: 130,            // arms: front / back (upper, lower)
    lf1: 30, lf2: 0, lb1: -22, lb2: -28,             // legs: front / back (thigh, shin)
    sw: 120, grip2: 0, jit: 0, expr: 0,              // sword angle, two-hand grip, jitter px, expression
  };
  const S = o => Object.assign({}, STANCE, o || {});
  const POSE_KEYS = Object.keys(STANCE);

  /* ------------------------------------------------------------- MOVE LIBRARY
   * keys: [time, poseOverrides|S(...), ease?]   (unspecified props CARRY from the
   * previous key; first key carries from STANCE). `hit` = contact time (s),
   * `contact` = joint that touches, `lunge` = [fromT,toT,px] forward travel,
   * `atk` = drawn on top. loop:true repeats.                                    */
  const MOVES = {
    idle: { dur: 1.1, loop: true, keys: [
      [0, S()], [0.55, S({ lean: 10, head: -3, af1: 52, ab1: 32 }), 'io'], [1.1, S(), 'io']] },
    hurtIdle: { dur: 1, loop: true, keys: [
      [0, S({ lean: 26, head: 14, af1: 15, af2: 40, ab1: 5, ab2: 30, lf1: 28, lf2: -12, lb1: -20, lb2: -45, expr: 2 })],
      [0.5, S({ lean: 30, head: 18, af1: 12, af2: 35, ab1: 2, ab2: 28, lf1: 30, lf2: -12, lb1: -22, lb2: -48, expr: 2 }), 'io'],
      [1, S({ lean: 26, head: 14, af1: 15, af2: 40, ab1: 5, ab2: 30, lf1: 28, lf2: -12, lb1: -20, lb2: -45, expr: 2 }), 'io']] },
    run: { dur: 0.5, loop: true, keys: [
      [0.0, S({ lean: 20, head: -8, lf1: 48, lf2: 25, lb1: -38, lb2: -100, af1: -50, af2: 65, ab1: 60, ab2: 125, expr: 1 })],
      [0.125, S({ lean: 20, head: -8, lf1: 5, lf2: -10, lb1: 25, lb2: -65, af1: 0, af2: 80, ab1: 10, ab2: 90, expr: 1 }), 'lin'],
      [0.25, S({ lean: 20, head: -8, lf1: -38, lf2: -100, lb1: 48, lb2: 25, af1: 60, af2: 125, ab1: -50, ab2: 65, expr: 1 }), 'lin'],
      [0.375, S({ lean: 20, head: -8, lf1: 25, lf2: -65, lb1: 5, lb2: -10, af1: 10, af2: 90, ab1: 0, ab2: 80, expr: 1 }), 'lin'],
      [0.5, S({ lean: 20, head: -8, lf1: 48, lf2: 25, lb1: -38, lb2: -100, af1: -50, af2: 65, ab1: 60, ab2: 125, expr: 1 }), 'lin']] },
    jab: { dur: 0.36, hit: 0.12, contact: 'handF', atk: 1, lunge: [0.04, 0.12, 40], keys: [
      [0, S()], [0.06, S({ af1: 40, af2: 135, lean: 4 }), 'io'],
      [0.12, S({ af1: 88, af2: 90, lean: 16, lf1: 40, lf2: 5, expr: 1 }), 'snap'],
      [0.2, S({ af1: 88, af2: 90, lean: 16, lf1: 40, lf2: 5, expr: 1 })], [0.36, S(), 'io']] },
    cross: { dur: 0.48, hit: 0.16, contact: 'handB', atk: 1, lunge: [0.06, 0.16, 55], keys: [
      [0, S()], [0.09, S({ ab1: 15, ab2: 150, lean: 0, lb1: -28, lb2: -55, af1: 70, af2: 130 }), 'io'],
      [0.16, S({ ab1: 85, ab2: 88, lean: 22, lf1: 38, lf2: 5, lb1: -38, lb2: -40, af1: 40, af2: 140, expr: 1 }), 'snap'],
      [0.26, S({ ab1: 85, ab2: 88, lean: 22, lf1: 38, lf2: 5, lb1: -38, lb2: -40, af1: 40, af2: 140, expr: 1 })], [0.48, S(), 'io']] },
    uppercut: { dur: 0.52, hit: 0.2, contact: 'handB', atk: 1, lunge: [0.08, 0.2, 40], keys: [
      [0, S()], [0.11, S({ lean: 20, head: 5, ab1: -15, ab2: 15, af1: 70, af2: 140, lf1: 48, lf2: -22, lb1: -12, lb2: -70 }), 'io'],
      [0.2, S({ lean: -6, head: -15, ab1: 150, ab2: 172, af1: 30, af2: 100, lf1: 20, lf2: 20, lb1: -10, lb2: -10, air: 10, expr: 1 }), 'snap'],
      [0.3, S({ lean: -6, head: -15, ab1: 150, ab2: 172, af1: 30, af2: 100, lf1: 20, lf2: 20, lb1: -10, lb2: -10, air: 10 })],
      [0.52, S(), 'io']] },
    frontKick: { dur: 0.5, hit: 0.2, contact: 'footF', atk: 1, lunge: [0.08, 0.2, 45], keys: [
      [0, S()], [0.1, S({ lf1: 85, lf2: 0, lean: 2, af1: 70, af2: 120, ab1: 40 }), 'io'],
      [0.2, S({ lf1: 88, lf2: 88, lean: -8, lb1: -4, lb2: -4, af1: 60, af2: 130, expr: 1 }), 'snap'],
      [0.3, S({ lf1: 88, lf2: 88, lean: -8, lb1: -4, lb2: -4 })], [0.5, S(), 'io']] },
    roundhouse: { dur: 0.62, hit: 0.24, contact: 'footB', atk: 1, lunge: [0.1, 0.24, 50], keys: [
      [0, S()], [0.12, S({ lb1: 75, lb2: -5, lf1: 4, lf2: 4, lean: -10, af1: 85, af2: 40, ab1: -40, ab2: -10 }), 'io'],
      [0.24, S({ lb1: 112, lb2: 112, lf1: 0, lf2: 0, lean: -32, head: 5, af1: 100, af2: 30, ab1: -55, ab2: -40, expr: 1 }), 'snap'],
      [0.34, S({ lb1: 112, lb2: 112, lf1: 0, lf2: 0, lean: -32, head: 5 })],
      [0.44, S({ lb1: 70, lb2: -10, lean: -8 }), 'io'], [0.62, S(), 'io']] },
    axeKick: { dur: 0.64, hit: 0.3, contact: 'footB', atk: 1, lunge: [0.1, 0.3, 40], keys: [
      [0, S()], [0.18, S({ lb1: 165, lb2: 165, lf1: 0, lf2: 0, lean: -16, af1: 80, af2: 30, ab1: -40, ab2: -30, head: -10 }), 'io'],
      [0.3, S({ lb1: 28, lb2: 28, lf1: 25, lf2: -15, lean: 22, head: 8, af1: 60, af2: 70, ab1: 20, ab2: 40, expr: 1 }), 'snap'],
      [0.4, S({ lb1: 28, lb2: 28, lf1: 25, lf2: -15, lean: 22 })], [0.64, S(), 'io']] },
    spinKick: { dur: 0.7, hit: 0.34, contact: 'footB', atk: 1, lunge: [0.12, 0.34, 70], keys: [
      [0, S()], [0.12, S({ lean: 24, lf1: 40, lf2: -25, lb1: -15, lb2: -60, sx: 0.9, af1: 70, af2: 110 }), 'io'],
      [0.22, S({ sx: -1, lean: 22, lf1: 40, lf2: -25, lb1: -15, lb2: -60 }), 'in'],
      [0.34, S({ sx: -1, lean: 30, lf1: 6, lf2: 6, lb1: -92, lb2: -92, af1: -20, af2: -20, ab1: -50, ab2: -40, expr: 1 }), 'snap'],
      [0.44, S({ sx: -1, lean: 30, lf1: 6, lf2: 6, lb1: -92, lb2: -92 })],
      [0.58, S({ sx: 0.2, lean: 12 }), 'io'], [0.7, S(), 'io']] },
    flyingKick: { dur: 0.9, hit: 0.34, contact: 'footF', atk: 1, lunge: [0.1, 0.36, 270], keys: [
      [0, S()], [0.1, S({ lean: 22, lf1: 60, lf2: -35, lb1: -15, lb2: -70, af1: 60, af2: 100 }), 'io'],
      [0.22, S({ air: 70, lean: 8, lf1: 70, lf2: -25, lb1: -20, lb2: -60, af1: 30, af2: 70, ab1: -10, ab2: 40 }), 'out'],
      [0.34, S({ air: 95, lean: -38, head: -5, lf1: 100, lf2: 100, lb1: 30, lb2: -45, af1: -60, af2: -40, ab1: -50, ab2: -30, expr: 1 }), 'snap'],
      [0.5, S({ air: 60, lean: -30, lf1: 100, lf2: 100, lb1: 30, lb2: -45 }), 'in'],
      [0.62, S({ air: 0, lean: 24, lf1: 50, lf2: -30, lb1: -20, lb2: -75, af1: 50, af2: 100 }), 'in'], [0.9, S(), 'io']] },
    slash: { dur: 0.6, hit: 0.22, contact: 'tip', atk: 1, lunge: [0.1, 0.22, 90], keys: [
      [0, S({ grip2: 1, af1: 60, af2: 100, sw: 125 })],
      [0.12, S({ grip2: 1, af1: 150, af2: 170, sw: 215, lean: -4, lb1: -30, lb2: -45 }), 'io'],
      [0.22, S({ grip2: 1, af1: 100, af2: 95, sw: 95, lean: 20, lf1: 46, lf2: 6, lb1: -35, lb2: -40, expr: 1 }), 'snap'],
      [0.3, S({ grip2: 1, af1: 62, af2: 58, sw: 25, lean: 26, lf1: 46, lf2: 6 }), 'out'],
      [0.6, S({ grip2: 0, sw: 120 }), 'io']] },
    slashUp: { dur: 0.6, hit: 0.2, contact: 'tip', atk: 1, lunge: [0.08, 0.2, 70], keys: [
      [0, S({ grip2: 1, af1: 60, af2: 100, sw: 125 })],
      [0.1, S({ grip2: 1, af1: 25, af2: 20, sw: 10, lean: 20, lf1: 52, lf2: -10, lb1: -18, lb2: -62 }), 'io'],
      [0.2, S({ grip2: 1, af1: 110, af2: 130, sw: 150, lean: -8, lf1: 26, lf2: 10, expr: 1 }), 'snap'],
      [0.3, S({ grip2: 1, af1: 150, af2: 170, sw: 200, lean: -14 }), 'out'], [0.6, S({ grip2: 0, sw: 120 }), 'io']] },
    thrust: { dur: 0.5, hit: 0.16, contact: 'tip', atk: 1, lunge: [0.04, 0.16, 110], keys: [
      [0, S({ grip2: 1, af1: 60, af2: 100, sw: 125 })],
      [0.08, S({ grip2: 1, af1: 30, af2: 100, sw: 90, lean: 4, lf1: 34, lf2: -15, lb1: -28, lb2: -60 }), 'io'],
      [0.16, S({ grip2: 1, af1: 88, af2: 88, sw: 90, lean: 24, lf1: 54, lf2: 8, lb1: -40, lb2: -40, expr: 1 }), 'snap'],
      [0.26, S({ grip2: 1, af1: 88, af2: 88, sw: 90, lean: 24 })], [0.5, S({ grip2: 0, sw: 120 }), 'io']] },
    block: { dur: 0.5, keys: [
      [0, S()], [0.06, S({ af1: 70, af2: 165, ab1: 60, ab2: 170, lean: 0, head: -10, lf1: 38, lf2: 8, lb1: -20, lb2: -40, expr: 3 }), 'out'],
      [0.5, S({ af1: 70, af2: 165, ab1: 60, ab2: 170, lean: 2, head: -10, lf1: 38, lf2: 8, lb1: -20, lb2: -40, expr: 3 }), 'io']] },
    dodgeBack: { dur: 0.45, keys: [
      [0, S()], [0.14, S({ lean: -24, air: 36, lf1: 30, lf2: -10, lb1: 12, lb2: -35, af1: 75, af2: 100, ab1: 50, ab2: 90, expr: 1 }), 'out'],
      [0.32, S({ lean: 4, air: 0, lf1: 36, lf2: -15, lb1: -20, lb2: -55 }), 'in'], [0.45, S(), 'io']] },
    duck: { dur: 0.5, keys: [
      [0, S()], [0.08, S({ lean: 34, head: -28, lf1: 78, lf2: -22, lb1: -38, lb2: -130, af1: 80, af2: 140, ab1: 60, ab2: 150, expr: 1 }), 'out'],
      [0.32, S({ lean: 34, head: -28, lf1: 78, lf2: -22, lb1: -38, lb2: -130 })], [0.5, S(), 'io']] },
    backflip: { dur: 0.7, keys: [
      [0, S()], [0.1, S({ lean: 12, lf1: 55, lf2: -30, lb1: -10, lb2: -70, af1: 20, af2: 60 }), 'io'],
      [0.3, S({ air: 140, rot: -190, lean: 0, head: 0, lf1: 80, lf2: -40, lb1: 70, lb2: -40, af1: 150, af2: 150, ab1: 150, ab2: 150 }), 'out'],
      [0.5, S({ air: 70, rot: -340, lean: 0, lf1: 60, lf2: -30, lb1: 50, lb2: -30 }), 'in'],
      [0.58, S({ air: 0, rot: -360, lean: 8, lf1: 46, lf2: -30, lb1: -10, lb2: -70 }), 'in'], [0.7, S({ rot: -360 }), 'io']] },
    leap: { dur: 0.8, keys: [
      [0, S()], [0.1, S({ lean: 18, lf1: 60, lf2: -35, lb1: -12, lb2: -75 }), 'io'],
      [0.3, S({ air: 190, lean: 6, lf1: 70, lf2: -20, lb1: 30, lb2: -50, af1: 140, af2: 160, ab1: 130, ab2: 150 }), 'out'],
      [0.6, S({ air: 60, lean: 14, lf1: 50, lf2: -10, lb1: 10, lb2: -30, af1: 70, af2: 110 }), 'in'],
      [0.7, S({ air: 0, lean: 26, lf1: 60, lf2: -35, lb1: -10, lb2: -70 }), 'in'], [0.8, S(), 'io']] },
    charge: { dur: 1, loop: true, keys: [
      [0, S({ lean: 0, head: -18, af1: 20, af2: 20, ab1: -18, ab2: -18, lf1: 34, lf2: 34, lb1: -34, lb2: -34, jit: 2.5, expr: 1 })],
      [0.5, S({ lean: 2, head: -22, af1: 26, af2: 30, ab1: -24, ab2: -26, lf1: 36, lf2: 36, lb1: -36, lb2: -36, jit: 3.5, expr: 1 }), 'io'],
      [1, S({ lean: 0, head: -18, af1: 20, af2: 20, ab1: -18, ab2: -18, lf1: 34, lf2: 34, lb1: -34, lb2: -34, jit: 2.5, expr: 1 }), 'io']] },
    blast: { dur: 0.9, hit: 0.35, contact: 'handF', atk: 1, keys: [
      [0, S()], [0.18, S({ af1: -15, af2: 70, ab1: -8, ab2: 78, lean: -12, head: -10, lf1: 36, lf2: 8, lb1: -34, lb2: -40, expr: 1 }), 'io'],
      [0.35, S({ af1: 88, af2: 88, ab1: 86, ab2: 86, lean: 12, head: -6, lf1: 42, lf2: 6, lb1: -38, lb2: -38, expr: 1 }), 'snap'],
      [0.9, S({ af1: 88, af2: 88, ab1: 86, ab2: 86, lean: 12, jit: 1.5 }), 'io']] },
    // ----------------------------------------------------------- reactions
    hitHead: { dur: 0.5, keys: [
      [0, S()], [0.05, S({ lean: -22, head: -28, af1: 80, af2: 40, ab1: 10, ab2: -20, lf1: 26, lb1: -26, expr: 2 }), 'snap'],
      [0.22, S({ lean: -16, head: -18, expr: 2 }), 'out'], [0.5, S(), 'io']] },
    hitGut: { dur: 0.55, keys: [
      [0, S()], [0.05, S({ lean: 42, head: 22, af1: 95, af2: 150, ab1: 100, ab2: 140, lf1: 40, lf2: -20, lb1: -18, lb2: -60, expr: 2 }), 'snap'],
      [0.3, S({ lean: 38, head: 18, expr: 2 }), 'out'], [0.55, S(), 'io']] },
    stagger: { dur: 0.6, keys: [
      [0, S()], [0.08, S({ lean: -18, head: -12, af1: 70, af2: 50, ab1: 20, ab2: -10, lf1: 20, lb1: -30, lb2: -30, expr: 2 }), 'out'],
      [0.3, S({ lean: 14, head: 6, lf1: 36, lf2: -10, lb1: -10, lb2: -50, af1: 30, af2: 70, expr: 2 }), 'io'], [0.6, S(), 'io']] },
    guardHit: { dur: 0.35, keys: [
      [0, S({ af1: 70, af2: 165, ab1: 60, ab2: 170, head: -10, lf1: 38, lf2: 8, lb1: -20, lb2: -40, expr: 3 })],
      [0.05, S({ af1: 60, af2: 160, ab1: 55, ab2: 165, lean: -6, head: -14, lf1: 30, lf2: 10, lb1: -30, lb2: -30, expr: 3 }), 'snap'],
      [0.35, S({ af1: 70, af2: 165, ab1: 60, ab2: 170, head: -10, lf1: 38, lf2: 8, lb1: -20, lb2: -40, expr: 3 }), 'out']] },
    launch: { dur: 0.7, keys: [
      [0, S()], [0.06, S({ lean: -25, air: 20, rot: -25, af1: -60, af2: -40, ab1: -50, ab2: -50, lf1: 30, lf2: 40, lb1: 20, lb2: 60, expr: 2 }), 'snap'],
      [0.28, S({ air: 150, rot: -75, lean: -10, head: -20, af1: -80, af2: -70, ab1: -70, ab2: -80, lf1: 40, lf2: 60, lb1: 30, lb2: 70, expr: 2 }), 'out'],
      [0.7, S({ air: 0, rot: -95, lean: -10, head: -15, af1: -80, af2: -90, ab1: -70, ab2: -85, lf1: 20, lf2: 30, lb1: 10, lb2: 40, expr: 2 }), 'in']] },
    fallDown: { dur: 0.6, keys: [
      [0, S({ rot: -90, air: 0, lean: -10, head: -15, af1: -80, af2: -90, ab1: -70, ab2: -85, lf1: 20, lf2: 30, lb1: 10, lb2: 40, expr: 2 })],
      [0.12, S({ rot: -88, air: 22, lean: -10, head: -15, af1: -60, af2: -70, ab1: -60, ab2: -70, lf1: 20, lf2: 30, lb1: 10, lb2: 40, expr: 2 }), 'out'],
      [0.26, S({ rot: -92, air: 0, lean: -8, head: -12, af1: -70, af2: -80, ab1: -60, ab2: -75, lf1: 25, lf2: 20, lb1: 15, lb2: 20, expr: 4 }), 'in'],
      [0.6, S({ rot: -92, air: 0, lean: -8, head: -12, af1: -70, af2: -80, ab1: -60, ab2: -75, lf1: 25, lf2: 20, lb1: 15, lb2: 20, expr: 4 })]] },
    getUp: { dur: 0.9, keys: [
      [0, S({ rot: -92, lean: -8, head: -12, af1: -70, af2: -80, ab1: -60, ab2: -75, lf1: 25, lf2: 20, lb1: 15, lb2: 20, expr: 2 })],
      [0.3, S({ rot: -50, lean: 20, head: 10, af1: 60, af2: 90, ab1: 40, ab2: 70, lf1: 70, lf2: -20, lb1: 30, lb2: -90, expr: 2 }), 'out'],
      [0.6, S({ rot: -4, lean: 28, head: 15, af1: 20, af2: 50, ab1: 8, ab2: 40, lf1: 36, lf2: -14, lb1: -18, lb2: -55, expr: 2 }), 'io'],
      [0.9, S({ lean: 14, head: 0, expr: 1 }), 'io']] },
    pose: { dur: 1, keys: [[0, S()]] },
  };

  /* ---------------------------------------------------------------- SKELETON */
  const SIZE = { torso: 46, upper: 30, lower: 29, thigh: 38, shin: 38, head: 15 };
  const vec = (a, l) => [Math.sin(a * RAD) * l, Math.cos(a * RAD) * l];
  function ik2(o, t, l1, l2, dir) { // 2-bone IK -> elbow position
    let dx = t[0] - o[0], dy = t[1] - o[1], d = clamp(Math.hypot(dx, dy), 0.001, l1 + l2 - 0.5);
    const a = Math.atan2(dy, dx), c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const b = Math.acos(c) * dir;
    return [o[0] + Math.cos(a + b) * l1, o[1] + Math.sin(a + b) * l1];
  }
  /** pose -> local joints (x forward, y down, origin on ground below ... ) */
  function solve(p, sc) {
    const Z = k => SIZE[k] * sc;
    const hip = [0, 0];
    const torso = vec(180 - p.lean, Z('torso'));
    const sh = [hip[0] + torso[0], hip[1] + torso[1]];
    const neck = [sh[0] + vec(180 - p.lean - p.head * 0.5, 4 * sc)[0], sh[1] + vec(180 - p.lean - p.head * 0.5, 4 * sc)[1]];
    const hv = vec(180 - p.lean - p.head, Z('head') * 1.15);
    const headC = [neck[0] + hv[0], neck[1] + hv[1]];
    const arm = (a1, a2) => { const e = vec(a1, Z('upper')), eb = [sh[0] + e[0], sh[1] + e[1]];
      const h = vec(a2, Z('lower')); return [eb, [eb[0] + h[0], eb[1] + h[1]]]; };
    const leg = (a1, a2) => { const k = vec(a1, Z('thigh')), kn = [hip[0] + k[0], hip[1] + k[1]];
      const f = vec(a2, Z('shin')); return [kn, [kn[0] + f[0], kn[1] + f[1]]]; };
    let [elF, haF] = arm(p.af1, p.af2), [elB, haB] = arm(p.ab1, p.ab2);
    if (p.grip2 > 0.5) { elB = ik2(sh, haF, Z('upper'), Z('lower'), -1); haB = haF.slice(); }
    const [knF, ftF] = leg(p.lf1, p.lf2), [knB, ftB] = leg(p.lb1, p.lb2);
    const bl = vec(p.sw, 100 * sc), tip = [haF[0] + bl[0], haF[1] + bl[1]];
    let J = { hip, sh, neck, head: headC, elF, handF: haF, elB, handB: haB, kneeF: knF, footF: ftF, kneeB: knB, footB: ftB, tip };
    const r = p.rot * RAD, cs = Math.cos(r), sn = Math.sin(r);
    for (const k in J) { const [x, y] = J[k]; J[k] = [x * cs - y * sn, x * sn + y * cs]; }
    let low = -1e9;
    for (const k of ['hip', 'sh', 'head', 'elF', 'handF', 'elB', 'handB', 'kneeF', 'footF', 'kneeB', 'footB'])
      low = Math.max(low, J[k][1] + (k === 'head' ? Z('head') : k.startsWith('foot') ? 3 : 6) );
    const lift = -low - p.air;
    for (const k in J) { J[k] = [J[k][0] * p.sx, J[k][1] + lift]; }
    return J;
  }

  /* ----------------------------------------------------------------- FIGHTER */
  class Fighter {
    constructor(F, id, o) {
      this.F = F; this.id = id;
      this.colors = Object.assign({ skin: '#f3c9a5', top: '#e8e8f0', pants: '#2b3a67', hair: '#1a1423', accent: '#e63946', shoes: '#222', outline: '#0d0b14', aura: '#7fd8ff' }, o.colors);
      this.hair = o.hair || 'spiky'; this.scale = o.scale || 1.3; this.weapon = o.weapon || null;
      this.sword = Object.assign({ blade: '#e8f3ff', guard: '#d4af37' }, o.sword);
      this.x0 = o.x || 0; this.face0 = o.facing || 1;
      this.xk = [[-1e9, this.x0, 'lin']]; this.fk = [[-1e9, this.face0]];
      this.clips = []; this.ghosts = []; this.auras = []; this.cache = new Map();
    }
    xAt(t) { const k = this.xk; if (t <= k[0][0]) return k[0][1];
      for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const a = k[i - 1], b = k[i];
        return lerp(a[1], b[1], ease(b[2], (t - a[0]) / Math.max(1e-6, b[0] - a[0]))); }
      return k[k.length - 1][1]; }
    faceAt(t) { let f = this.fk[0][1]; for (const [tt, v] of this.fk) if (tt <= t) f = v; return f; }
    /** slide dx pixels over dur (positive = world right). Author chronologically. */
    slide(t, dx, dur = 0.3, e = 'out') { const x = this.xAt(t); this.xk.push([t, x, 'lin']); this.xk.push([t + dur, x + dx, e]);
      this.xk.sort((a, b) => a[0] - b[0]); return this; }
    moveTo(t, x, dur = 0.3, e = 'io') { return this.slide(t, x - this.xAt(t), dur, e); }
    face(t, dir) { this.fk.push([t, dir]); this.fk.sort((a, b) => a[0] - b[0]); return this; }
    /** schedule a move. opts: {speed, blend, loop} */
    play(t, name, opts = {}) {
      const m = MOVES[name]; if (!m) throw new Error('Unknown move: ' + name);
      const c = { t0: t, name, m, speed: opts.speed || 1, blend: opts.blend == null ? 0.07 : opts.blend, loop: opts.loop != null ? opts.loop : !!m.loop };
      this.clips.push(c); this.clips.sort((a, b) => a.t0 - b.t0); this.cache.clear();
      if (m.lunge && !opts.noLunge) { const f = this.faceAt(t), [a, b, px] = m.lunge;
        this.slide(t + a / c.speed, f * px * (opts.lunge == null ? 1 : opts.lunge), (b - a) / c.speed, 'out'); }
      return this; }
    ghost(t0, t1, color) { this.ghosts.push({ t0, t1, color }); return this; }
    aura(t0, t1, color, power = 1) { this.auras.push({ t0, t1, color: color || this.colors.aura, power }); return this; }
    sampleMove(c, tl) {
      const m = c.m, keys = m.keys; let L = tl * c.speed;
      if (c.loop) L = L % m.dur; 
      let carry = Object.assign({}, STANCE), prevT = 0, prev = Object.assign({}, STANCE), prevE = 'io';
      const full = k => { const o = Object.assign({}, carry, k[1]); carry = o; return o; };
      let a = full(keys[0]), at = keys[0][0];
      if (L <= at) return Object.assign({}, a);
      for (let i = 1; i < keys.length; i++) {
        const b = full(keys[i]), bt = keys[i][0], e = keys[i][2] || 'io';
        if (L <= bt) { const u = ease(e, (L - at) / Math.max(1e-6, bt - at)), o = {};
          for (const k of POSE_KEYS) o[k] = lerp(a[k], b[k], u); return o; }
        a = b; at = bt; }
      return Object.assign({}, a);
    }
    poseAt(t) {
      const ck = Math.round(t * 1e4); if (this.cache.has(ck)) return this.cache.get(ck);
      let idx = -1; for (let i = 0; i < this.clips.length; i++) if (this.clips[i].t0 <= t + 1e-9) idx = i;
      let out;
      if (idx < 0) out = Object.assign({}, STANCE);
      else { const c = this.clips[idx], tl = t - c.t0; out = this.sampleMove(c, tl);
        if (c.blend > 0 && tl < c.blend) { const prev = idx > 0 ? this.poseAt(c.t0 - 1e-4) : Object.assign({}, STANCE);
          const u = ease('io', tl / c.blend); for (const k of POSE_KEYS) out[k] = lerp(prev[k], out[k], u); } }
      this.cache.set(ck, out); return out;
    }
    clipAt(t) { let c = null; for (const x of this.clips) if (x.t0 <= t) c = x; return c; }
    /** full state: joints in WORLD coords */
    stateAt(t) {
      const p = this.poseAt(t), J = solve(p, this.scale), fx = this.xAt(t), f = this.faceAt(t), W = {};
      let jx = 0, jy = 0;
      if (p.jit > 0) { const r = rng(Math.floor(t * this.F.fps / 2) * 7919 + this.id.charCodeAt(0)); jx = (r() - .5) * 2 * p.jit; jy = (r() - .5) * p.jit; }
      for (const k in J) W[k] = [fx + f * J[k][0] + jx, J[k][1] + jy];
      return { p, J, W, x: fx, f, jx, jy };
    }
    joint(t, name) { return this.stateAt(t).W[name]; }
  }

  /* ------------------------------------------------------------------- FIGHT */
  class Fight {
    constructor(o) {
      this.canvas = o.canvas; this.ctx = this.canvas.getContext('2d');
      this.W = o.W || 1280; this.H = o.H || 720; this.fps = o.fps || 24; this.hold = o.hold == null ? 2 : o.hold;
      this.canvas.width = this.W; this.canvas.height = this.H;
      this.bg = o.bg || 'dojo'; this.bars = o.bars == null ? 0.085 : o.bars; this.vignette = o.vignette == null ? 0.55 : o.vignette;
      this.fighters = {}; this.order = []; this.duration = o.duration || 10; this.stops = []; this.vfx = []; this.camKeys = [];
      this.events = []; this.captions = []; this.bgSwitch = [[0, this.bg]]; this.seed = o.seed || 1;
    }
    addFighter(id, o) { const f = new Fighter(this, id, o); this.fighters[id] = f; this.order.push(id); return f; }
    get A() { return this.fighters[this.order[0]]; } get B() { return this.fighters[this.order[1]]; }

    /* ---- time warp (hit-stop) ---- */
    hitstop(t, dur) { this.stops.push({ at: t, dur }); this.stops.sort((a, b) => a.at - b.at); }
    animT(T) { let shift = 0;
      for (const s of this.stops) { const rs = s.at + shift; if (T >= rs + s.dur) shift += s.dur; else if (T > rs) return s.at; else break; }
      return T - shift; }
    toReal(t) { let r = t; for (const s of this.stops) if (s.at < t - 1e-9) r += s.dur; return r; }
    get totalSeconds() { return this.duration + this.stops.reduce((a, s) => a + s.dur, 0); }
    get totalFrames() { return Math.ceil(this.totalSeconds * this.fps); }

    /* ---- camera ---- */
    cam(t, o) { this.camKeys.push(Object.assign({ t, target: 'mid', zoom: 'fit', dy: 0, dx: 0, rot: 0, ease: 'io', cut: false }, o)); this.camKeys.sort((a, b) => a.t - b.t); return this; }
    cut(t, o) { return this.cam(t, Object.assign({ cut: true }, o)); }
    bgAt(t, name) { this.bgSwitch.push([t, name]); this.bgSwitch.sort((a, b) => a[0] - b[0]); }
    resolveCam(k, t) {
      const A = this.A.stateAt(t), B = this.B.stateAt(t);
      const get = tg => { if (tg === 'mid') return [(A.x + B.x) / 2, -105];
        if (tg === 'A') return [A.x, -105]; if (tg === 'B') return [B.x, -105];
        if (typeof tg === 'string' && tg.includes('.')) { const [id, j] = tg.split('.'); return this.fighters[id].stateAt(t).W[j]; }
        if (tg && tg.id) return [tg.xAt(t), -105]; return [tg.x, tg.y]; };
      let [cx, cy] = get(k.target);
      const dist = Math.abs(A.x - B.x);
      const fit = clamp((this.W * 0.62) / (dist + 330), 0.7, 1.35);
      const z = k.zoom === 'fit' ? fit : k.zoom;
      return { x: cx + k.dx, y: cy + k.dy, z, rot: k.rot };
    }
    camAt(t) {
      const ks = this.camKeys; if (!ks.length) return this.resolveCam({ target: 'mid', zoom: 'fit', dy: 0, dx: 0, rot: 0 }, t);
      if (t <= ks[0].t) return this.resolveCam(ks[0], t);
      for (let i = 1; i < ks.length; i++) if (t <= ks[i].t) { const a = ks[i - 1], b = ks[i];
        if (b.cut) return this.resolveCam(a, t);
        const u = ease(b.ease, (t - a.t) / Math.max(1e-6, b.t - a.t)), ca = this.resolveCam(a, t), cb = this.resolveCam(b, t);
        return { x: lerp(ca.x, cb.x, u), y: lerp(ca.y, cb.y, u), z: lerp(ca.z, cb.z, u), rot: lerp(ca.rot, cb.rot, u) }; }
      return this.resolveCam(ks[ks.length - 1], t);
    }

    /* ---- effects (anim-time start `t`, play out in REAL time) ---- */
    fx(o) { this.vfx.push(Object.assign({ seed: this.vfx.length + 1 }, o)); return this; }
    impact(t, x, y, o = {}) { const size = o.size || 1;
      this.fx({ type: 'impact', t, x, y, size, color: o.color || '#fff7c2' });
      this.fx({ type: 'ring', t, x, y, r: 150 * size, dur: 0.32, color: o.color || '#ffffff' });
      this.fx({ type: 'sparks', t, x, y, n: Math.round(10 * size), size });
      if (o.speed !== false) this.fx({ type: 'speed', t, dur: 0.22 * Math.min(size, 1.6), x, y, color: '#ffffff' });
      if (o.text) this.text(t, x, y - 60 * size, o.text, { size: 54 * size });
      return this; }
    dust(t, x, n = 7, size = 1) { return this.fx({ type: 'dust', t, x, n, size }); }
    ring(t, x, y, r = 240, color = '#fff', dur = 0.4) { return this.fx({ type: 'ring', t, x, y, r, dur, color }); }
    shake(t, amp = 12, dur = 0.3) { return this.fx({ type: 'shake', t, amp, dur }); }
    punchZoom(t, amt = 0.12, dur = 0.25) { return this.fx({ type: 'zoom', t, amt, dur }); }
    flash(t, color = '#fff', dur = 0.12, alpha = 0.9) { return this.fx({ type: 'flash', t, color, dur, alpha }); }
    inverse(t, frames = 2) { return this.fx({ type: 'invert', t, dur: frames / this.fps }); }
    slashLine(t, x, y, angle = -30, len = 700, color = '#ffffff') { return this.fx({ type: 'slashLine', t, x, y, angle, len, color, dur: 0.28 }); }
    speed(t, dur = 0.6, o = {}) { return this.fx(Object.assign({ type: 'speed', t, dur, color: '#fff' }, o)); }
    text(t, x, y, str, o = {}) { return this.fx({ type: 'text', t, x, y, str, size: o.size || 56, color: o.color || '#ffe14a', dur: o.dur || 0.5, rot: o.rot == null ? -8 : o.rot }); }
    beam(t0, t1, fighter, o = {}) { return this.fx({ type: 'beam', t: t0, t1, fighter, color: o.color || '#6fe0ff', core: o.core || '#ffffff', width: o.width || 70, joint: o.joint || 'handF', toX: o.toX, dur: t1 - t0 }); }
    caption(t0, t1, str) { this.captions.push({ t0, t1, str }); return this; }
    title(t, str, sub, dur = 2.2) { return this.fx({ type: 'title', t, str, sub, dur }); }
    event(t, type, o) { this.events.push(Object.assign({ t, type }, o)); return this; }

    /** One-call attack. opts: kb, stop, shake, size, text, color, whiff, block, dodge, zoom */
    strike(t, aId, move, bId, react, o = {}) {
      const A = this.fighters[aId], B = this.fighters[bId], m = MOVES[move];
      A.play(t, move, o.attack); const hitT = t + m.hit;
      this.event(Math.max(0, hitT - 0.12), 'whoosh');
      const dir = Math.sign(B.xAt(hitT) - A.xAt(hitT)) || A.faceAt(t);
      if (o.dodge) { B.play(hitT - 0.2, o.dodge); B.slide(hitT - 0.2, dir * (o.dodgeDist || 130), 0.3, 'out');
        this.fx({ type: 'speed', t: hitT - 0.05, dur: 0.25, color: '#fff', x: A.xAt(hitT), y: -110 }); this.event(hitT, 'miss'); return this; }
      if (o.whiff) return this;
      const P = A.joint(hitT, m.contact), size = o.size || 1;
      if (o.block) { B.play(hitT - 0.12, 'block'); B.play(hitT, 'guardHit'); B.slide(hitT, dir * (o.kb || 40), 0.2, 'out');
        this.impact(hitT, P[0], P[1], { size: 0.7 * size, color: '#9fe8ff', text: o.text }); this.hitstop(hitT, o.stop || 0.05);
        this.shake(hitT, 6, 0.15); this.event(hitT, 'block'); return this; }
      B.play(hitT, react || 'hitHead'); B.slide(hitT, dir * (o.kb == null ? 60 : o.kb), o.kbDur || 0.3, 'out');
      this.impact(hitT, P[0], P[1], { size, color: o.color, text: o.text });
      this.hitstop(hitT, o.stop == null ? 0.07 : o.stop); this.shake(hitT, o.shake == null ? 10 * size : o.shake, 0.28);
      if (o.zoom) this.punchZoom(hitT, o.zoom);
      this.event(hitT, size >= 1.5 ? 'hitBig' : 'hit', { size });
      return this; }
    /** both attack at once and collide mid-air */
    clash(t, aId, ma, bId, mb, o = {}) {
      const A = this.fighters[aId], B = this.fighters[bId], hitT = t + Math.max(MOVES[ma].hit, MOVES[mb].hit);
      A.play(t, ma); B.play(t, mb); this.event(hitT - 0.12, 'whoosh');
      const mx = (A.joint(hitT, MOVES[ma].contact)[0] + B.joint(hitT, MOVES[mb].contact)[0]) / 2, my = (A.joint(hitT, MOVES[ma].contact)[1] + B.joint(hitT, MOVES[mb].contact)[1]) / 2;
      const d = Math.sign(B.xAt(hitT) - A.xAt(hitT)) || 1; A.slide(hitT, -d * (o.kb || 90), 0.28, 'out'); B.slide(hitT, d * (o.kb || 90), 0.28, 'out');
      this.impact(hitT, mx, my, { size: o.size || 1.5, color: '#ffe9a8', text: o.text || 'ガキン!' });
      this.ring(hitT, mx, my, 420, '#ffd166', 0.5); this.hitstop(hitT, o.stop || 0.12); this.shake(hitT, 16, 0.35); this.event(hitT, 'clash'); return this; }

    /* ---------------------------------------------------------- RENDER LOOP */
    render(i) {
      const ctx = this.ctx, W = this.W, H = this.H, T = i / this.fps, At = this.animT(T);
      const Aq = this.hold > 1 ? Math.floor(At * this.fps / this.hold + 1e-6) * this.hold / this.fps : At;
      const cam = this.camAt(At);
      let sx = 0, sy = 0, zk = 0, flash = null, inv = false;
      for (const v of this.vfx) { const u = T - this.toReal(v.t);
        if (v.type === 'shake' && u >= 0 && u < v.dur) { const r = rng(i * 31 + v.seed), d = 1 - u / v.dur; sx += (r() - .5) * 2 * v.amp * d; sy += (r() - .5) * 2 * v.amp * d; }
        if (v.type === 'zoom' && u >= 0 && u < v.dur) zk += v.amt * Math.pow(1 - u / v.dur, 2);
        if (v.type === 'flash' && u >= 0 && u < v.dur) flash = { c: v.color, a: v.alpha * (1 - u / v.dur) };
        if (v.type === 'invert' && u >= 0 && u < v.dur) inv = true; }
      ctx.save(); ctx.clearRect(0, 0, W, H);
      const z = cam.z * (1 + zk);
      ctx.translate(W / 2 + sx, H * 0.56 + sy); ctx.scale(z, z); ctx.rotate(cam.rot * RAD); ctx.translate(-cam.x, -cam.y);
      // background (screen-ish, parallax by cam.x)
      let bgName = this.bgSwitch[0][1]; for (const [bt, bn] of this.bgSwitch) if (At >= bt) bgName = bn;
      drawBackground(ctx, bgName, cam, z, W, H, T);
      // ghosts + fighters
      const list = this.order.map(id => this.fighters[id]).sort((a, b) => ((b.clipAt(Aq) || {}).m?.atk ? 1 : 0) - ((a.clipAt(Aq) || {}).m?.atk ? 1 : 0) || 0);
      list.sort((a, b) => ((a.clipAt(Aq)?.m?.atk) ? 1 : 0) - ((b.clipAt(Aq)?.m?.atk) ? 1 : 0));
      for (const f of list) for (const g of f.ghosts) if (At >= g.t0 && At <= g.t1)
        for (let k = 4; k >= 1; k--) drawFighter(ctx, f, Aq - k * 0.05, { alpha: 0.16 * (5 - k) / 4, tint: g.color || f.colors.aura });
      for (const f of list) { for (const a of f.auras) if (At >= a.t0 && At <= a.t1) drawAura(ctx, f, a, Aq, T, i); }
      for (const f of list) drawFighter(ctx, f, Aq, {});
      for (const f of list) drawTrails(ctx, f, Aq);
      for (const f of list) drawScarf(ctx, f, Aq, T);
      // world-space vfx
      for (const v of this.vfx) { const u = T - this.toReal(v.t); if (u < 0) continue; drawWorldFx(ctx, this, v, u, At, Aq, T, i); }
      ctx.restore();
      // screen-space vfx
      for (const v of this.vfx) { const u = T - this.toReal(v.t); if (u < 0) continue; drawScreenFx(ctx, this, v, u, cam, z, sx, sy, T, i, W, H); }
      if (flash) { ctx.fillStyle = flash.c; ctx.globalAlpha = clamp(flash.a, 0, 1); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      if (inv) impactFrame(ctx, W, H);
      if (this.vignette) { const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${this.vignette})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      for (const c of this.captions) if (At >= c.t0 && At <= c.t1) drawCaption(ctx, c.str, W, H, this.bars);
      if (this.bars > 0) { ctx.fillStyle = '#000'; const bh = H * this.bars; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh); }
    }
    manifest() { return { fps: this.fps, width: this.W, height: this.H, frames: this.totalFrames, seconds: this.totalSeconds,
      events: this.events.map(e => Object.assign({}, e, { real: this.toReal(e.t) })) }; }
  }

  /* ---------------------------------------------------------------- DRAWING */
  function limb(ctx, pts, w, col, ol) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = ol; ctx.lineWidth = w + 5; ctx.beginPath(); ctx.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) ctx.lineTo(...pts[i]); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) ctx.lineTo(...pts[i]); ctx.stroke();
  }
  function shade(hex, f) { const n = parseInt(hex.slice(1), 16), c = k => clamp(Math.round(((n >> k) & 255) * f), 0, 255); return `rgb(${c(16)},${c(8)},${c(0)})`; }
  function drawFighter(ctx, f, t, o) {
    const st = f.stateAt(t), J = st.J, C = f.colors, s = f.scale, p = st.p;
    ctx.save(); ctx.translate(st.x + st.jx, st.jy); ctx.scale(st.f, 1); if (o.alpha != null) ctx.globalAlpha = o.alpha;
    const col = c => (o.tint ? o.tint : c), ol = o.tint ? o.tint : C.outline, back = c => (o.tint ? o.tint : shade(c, 0.72));
    const P = k => J[k];
    const armFront = p.af1 > 0 || true;
    // back arm & back leg
    if (p.ab1 < 65) limb(ctx, [P('sh'), P('elB'), P('handB')], 10 * s / 1.3, back(C.skin), ol), fist(ctx, P('handB'), s, back(C.skin), ol);
    limb(ctx, [P('hip'), P('kneeB'), P('footB')], 14 * s / 1.3, back(C.pants), ol); foot(ctx, P('kneeB'), P('footB'), s, back(C.shoes), ol, p.lb2);
    // torso
    limb(ctx, [[P('hip')[0], P('hip')[1]], P('sh')], 24 * s / 1.3, col(C.top), ol);
    limb(ctx, [P('hip'), [lerp(P('hip')[0], P('sh')[0], .22), lerp(P('hip')[1], P('sh')[1], .22)]], 22 * s / 1.3, col(C.pants), ol);
    ctx.strokeStyle = o.tint || C.accent; ctx.lineWidth = 5 * s / 1.3; ctx.beginPath();
    const bx = lerp(P('hip')[0], P('sh')[0], .24), by = lerp(P('hip')[1], P('sh')[1], .24); ctx.moveTo(bx - 10 * s / 1.3, by); ctx.lineTo(bx + 10 * s / 1.3, by + 2); ctx.stroke();
    // front leg
    limb(ctx, [P('hip'), P('kneeF'), P('footF')], 15 * s / 1.3, col(C.pants), ol); foot(ctx, P('kneeF'), P('footF'), s, col(C.shoes), ol, p.lf2);
    // head
    drawHead(ctx, f, st, t, o);
    // sword (behind hands)
    if (f.weapon) drawSword(ctx, f, P, s, o);
    // back arm in front when striking, front arm
    if (p.ab1 >= 65 && !(p.grip2 > .5)) limb(ctx, [P('sh'), P('elB'), P('handB')], 10 * s / 1.3, col(C.skin), ol), fist(ctx, P('handB'), s, col(C.skin), ol);
    if (p.grip2 > .5) { limb(ctx, [P('sh'), P('elB'), P('handB')], 10 * s / 1.3, col(C.skin), ol); }
    limb(ctx, [P('sh'), P('elF'), P('handF')], 11 * s / 1.3, col(C.skin), ol); fist(ctx, P('handF'), s, col(C.skin), ol);
    ctx.restore();
  }
  function fist(ctx, h, s, c, ol) { ctx.fillStyle = ol; ctx.beginPath(); ctx.arc(h[0], h[1], 8 * s / 1.3, 0, 7); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(h[0], h[1], 6 * s / 1.3, 0, 7); ctx.fill(); }
  function foot(ctx, k, a, s, c, ol, ang) { const d = vec(ang + 90, 14 * s / 1.3), b = [a[0] + d[0], a[1] + d[1]]; limb(ctx, [a, b], 9 * s / 1.3, c, ol); }
  function drawHead(ctx, f, st, t, o) {
    const J = st.J, C = f.colors, s = f.scale, r = SIZE.head * s, h = J.head, p = st.p, ol = o.tint || C.outline;
    const prev = f.stateAt(t - 0.06), dx = (prev.W.head[0] - st.W.head[0]) * st.f * 0.5, dy = (prev.W.head[1] - st.W.head[1]) * 0.5;
    const fl = Math.sin(t * 18) * 2;
    const hairCol = o.tint || C.hair;
    ctx.save(); ctx.translate(h[0], h[1]); ctx.rotate((-(p.lean + p.head)) * RAD * 0.35);
    ctx.fillStyle = hairCol; ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    const spikes = f.hair === 'long' ? [[-1.9, 1.0, -2.8, 2.6], [-1.6, -.2, -3.0, 1.0], [-1.3, -1, -2.6, -0.4]] : [[-1.7, -0.6, -2.8, -0.9], [-1.0, -1.7, -1.8, -2.6], [0, -2, 0.2, -3.1], [1.0, -1.7, 1.7, -2.5], [-1.5, 0.4, -2.9, 0.9]];
    ctx.beginPath(); ctx.arc(0, 0, r * 1.08, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = o.tint || C.skin; ctx.beginPath(); ctx.arc(r * 0.18, r * 0.12, r * 0.92, 0, 7); ctx.fill();
    ctx.fillStyle = hairCol;
    for (const sp of spikes) { const [a, b, tx, ty] = sp; ctx.beginPath(); ctx.moveTo(a * r * .5, b * r * .5); ctx.lineTo(tx * r + dx * 1.4 + fl * .3, ty * r + dy * 1.4 + fl); ctx.lineTo(a * r * .5 + r * .75, b * r * .5 + r * .2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-r * 0.9, -r * .1); ctx.quadraticCurveTo(r * 0.2, -r * 1.35, r * 1.05, -r * 0.2); ctx.lineTo(r * .7, -r * .55); ctx.lineTo(r * .35, -r * .25); ctx.lineTo(r * .05, -r * .62); ctx.closePath(); ctx.fill();
    // face
    if (!o.tint) { const ex = r * .55, ey = -r * .02, e = p.expr;
      ctx.strokeStyle = '#111'; ctx.fillStyle = '#fff'; ctx.lineWidth = 2.5 * s / 1.3;
      if (e === 4) { ctx.beginPath(); ctx.moveTo(ex - 5, ey - 4); ctx.lineTo(ex + 5, ey + 4); ctx.moveTo(ex + 5, ey - 4); ctx.lineTo(ex - 5, ey + 4); ctx.stroke(); }
      else if (e === 2) { ctx.beginPath(); ctx.moveTo(ex - 6, ey); ctx.lineTo(ex + 6, ey); ctx.stroke(); ctx.beginPath(); ctx.arc(r * .55, r * .5, 4, 0, 7); ctx.fillStyle = '#c33'; ctx.fill(); }
      else { ctx.beginPath(); ctx.ellipse(ex, ey, 5.5 * s / 1.3, (e === 1 ? 4 : 6) * s / 1.3, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(ex + 1.5, ey, 2.6 * s / 1.3, 0, 7); ctx.fill(); }
      if (e === 1 || e === 3) { ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ex - 8, ey - 10); ctx.lineTo(ex + 8, ey - 5); ctx.stroke(); } }
    // headband
    ctx.strokeStyle = o.tint || C.accent; ctx.lineWidth = 5 * s / 1.3; ctx.beginPath(); ctx.moveTo(-r * .95, -r * .3); ctx.lineTo(r * 1.0, -r * .42); ctx.stroke();
    ctx.restore();
  }
  function drawSword(ctx, f, P, s, o) {
    const h = P('handF'), t = P('tip'), c = f.sword, a = Math.atan2(t[1] - h[1], t[0] - h[0]);
    ctx.save(); ctx.translate(h[0], h[1]); ctx.rotate(a); ctx.lineCap = 'round';
    ctx.strokeStyle = o.tint || C_OL(f); ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(100 * s, 0); ctx.stroke();
    ctx.strokeStyle = o.tint || c.blade; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(99 * s, 0); ctx.stroke();
    ctx.strokeStyle = o.tint || c.guard; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(4, -9); ctx.lineTo(4, 9); ctx.stroke();
    ctx.strokeStyle = o.tint || '#3a2a1a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(2, 0); ctx.stroke(); ctx.restore();
  }
  function C_OL(f) { return f.colors.outline; }
  function drawScarf(ctx, f, t, T) {
    const C = f.colors, pts = [], base = f.stateAt(t); let prevHead = base.W.head;
    for (let k = 0; k < 7; k++) { const st = f.stateAt(t - k * 0.04), hx = st.W.head[0] - st.f * 14 * f.scale / 1.3, hy = st.W.head[1] + 2;
      pts.push([hx - st.f * k * 7 + Math.sin(T * 14 + k) * 2, hy + k * 1.2 + Math.cos(T * 11 + k) * 2.5 * (k / 6)]); }
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [w, c] of [[8, C.outline], [4.5, C.accent]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) ctx.lineTo(...pts[i]); ctx.stroke(); }
    ctx.restore();
  }
  function drawTrails(ctx, f, t) {
    for (const jn of ['handF', 'handB', 'footF', 'footB', 'tip']) {
      if (jn === 'tip' && !f.weapon) continue;
      const pts = []; for (let k = 0; k <= 5; k++) pts.push(f.joint(t - k * 0.016, jn));
      const speed = Math.hypot(pts[0][0] - pts[3][0], pts[0][1] - pts[3][1]); if (speed < 55) continue;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (let k = 0; k < 5; k++) { ctx.strokeStyle = `rgba(255,255,255,${0.55 * (1 - k / 5)})`; ctx.lineWidth = (jn === 'tip' ? 14 : 10) * (1 - k / 5);
        ctx.beginPath(); ctx.moveTo(...pts[k]); ctx.lineTo(...pts[k + 1]); ctx.stroke(); }
      ctx.restore(); }
  }
  function drawAura(ctx, f, a, t, T, fi) {
    const st = f.stateAt(t), cx = (st.W.hip[0] + st.W.head[0]) / 2, cy = (st.W.hip[1] + st.W.head[1]) / 2, R = rng(fi * 13 + 5);
    const k = a.power; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, 190 * k); g.addColorStop(0, a.color + 'aa'); g.addColorStop(1, a.color + '00'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, 130 * k, 190 * k, 0, 0, 7); ctx.fill();
    for (let n = 0; n < 14; n++) { const ang = (n / 14) * Math.PI * 2, bx = cx + Math.cos(ang) * 55 * k, by = cy + Math.sin(ang) * 95 * k, L = (60 + R() * 90) * k;
      ctx.fillStyle = a.color + '88'; ctx.beginPath(); ctx.moveTo(bx - 12, by); ctx.lineTo(bx + (R() - .5) * 30, by - L); ctx.lineTo(bx + 12, by); ctx.closePath(); ctx.fill(); }
    for (let n = 0; n < 18; n++) { const ph = (T * 1.2 + n * .37) % 1, px = cx + (R() - .5) * 220 * k, py = cy + 100 - ph * 320; ctx.fillStyle = `rgba(255,255,255,${1 - ph})`; ctx.fillRect(px, py, 3, 10); }
    ctx.restore();
  }
  function drawWorldFx(ctx, F, v, u, At, Aq, T, fi) {
    const R = rng(v.seed * 977 + (v.type.length));
    if (v.type === 'impact' && u < 0.22) { const k = u / 0.22, on = Math.floor(u * F.fps) % 2 === 0, S = v.size;
      ctx.save(); ctx.translate(v.x, v.y); ctx.globalCompositeOperation = 'lighter';
      const n = 12, r1 = (50 + 90 * k) * S, r0 = 14 * S; ctx.fillStyle = on ? '#ffffff' : v.color; ctx.beginPath();
      for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, rr = i % 2 ? r0 : r1 * (0.7 + R() * .5); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.globalAlpha = 1 - k * .6; ctx.fill(); ctx.restore(); }
    if (v.type === 'ring' && u < v.dur) { const k = u / v.dur; ctx.save(); ctx.strokeStyle = v.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 12 * (1 - k) + 2; ctx.beginPath(); ctx.ellipse(v.x, v.y, v.r * k, v.r * k * 0.85, 0, 0, 7); ctx.stroke(); ctx.restore(); }
    if (v.type === 'sparks' && u < 0.4) { const k = u / 0.4; ctx.save(); ctx.strokeStyle = '#fff2a8'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let n = 0; n < v.n; n++) { const a = R() * 6.283, d0 = (40 + R() * 90) * v.size * k, d1 = d0 + (30 + R() * 40) * (1 - k); ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.moveTo(v.x + Math.cos(a) * d0, v.y + Math.sin(a) * d0); ctx.lineTo(v.x + Math.cos(a) * d1, v.y + Math.sin(a) * d1); ctx.stroke(); } ctx.restore(); }
    if (v.type === 'dust' && u < 0.7) { const k = u / 0.7; ctx.save(); ctx.fillStyle = `rgba(220,210,190,${0.55 * (1 - k)})`;
      for (let n = 0; n < v.n; n++) { const dir = (n % 2 ? 1 : -1), px = v.x + dir * (20 + R() * 120) * k, py = -10 - R() * 40 * k - k * 20, rr = (14 + R() * 20) * v.size * (0.6 + k); ctx.beginPath(); ctx.arc(px, py, rr, 0, 7); ctx.fill(); } ctx.restore(); }
    if (v.type === 'slashLine' && u < v.dur) { const k = u / v.dur, a = v.angle * RAD; ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(a); ctx.globalCompositeOperation = 'lighter';
      const L = v.len * Math.min(1, k * 4), w = 22 * (1 - k); ctx.fillStyle = v.color; ctx.globalAlpha = 1 - k * .7; ctx.beginPath(); ctx.moveTo(-L / 2, 0); ctx.lineTo(0, -w); ctx.lineTo(L / 2, 0); ctx.lineTo(0, w); ctx.closePath(); ctx.fill(); ctx.restore(); }
    if (v.type === 'beam' && At >= v.t && At <= v.t1) { const fgt = F.fighters[v.fighter], st = fgt.stateAt(Aq), o = st.W[v.joint], dir = st.f, tx = v.toX == null ? o[0] + dir * 1400 : v.toX;
      const k = clamp((At - v.t) / 0.15, 0, 1), end = lerp(o[0], tx, k), len = Math.abs(end - o[0]); ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const [wd, c, al] of [[v.width * 1.9, v.color, .25], [v.width * 1.3, v.color, .5], [v.width * .7, v.core, .9]]) { const w = wd * (1 + Math.sin(T * 60) * .06); ctx.fillStyle = c; ctx.globalAlpha = al; ctx.beginPath(); ctx.moveTo(o[0], o[1] - w / 4); ctx.lineTo(end, o[1] - w / 2); ctx.lineTo(end, o[1] + w / 2); ctx.lineTo(o[0], o[1] + w / 4); ctx.closePath(); ctx.fill(); }
      ctx.globalAlpha = .8; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(o[0], o[1], v.width * .9, 0, 7); ctx.fill();
      const r2 = rng(fi * 5); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; for (let n = 0; n < 10; n++) { const px = o[0] + dir * r2() * len; ctx.globalAlpha = .6; ctx.beginPath(); ctx.moveTo(px, o[1] + (r2() - .5) * v.width); ctx.lineTo(px - dir * 50, o[1] + (r2() - .5) * v.width * 1.6); ctx.stroke(); } ctx.restore(); }
  }
  function drawScreenFx(ctx, F, v, u, cam, z, sx, sy, T, fi, W, H) {
    const R = rng(fi * 101 + v.seed);
    if (v.type === 'speed' && u < v.dur) { const on = Math.floor(T * F.fps) % 2 === 0; if (!on && v.dur < 0.3) return; const k = u / v.dur;
      let cx = W / 2, cy = H / 2; if (v.x != null) { cx = (v.x - cam.x) * z + W / 2 + sx; cy = (v.y - cam.y) * z + H * 0.56 + sy; }
      ctx.save(); ctx.strokeStyle = v.color; ctx.globalAlpha = (1 - k) * 0.85; ctx.lineCap = 'round';
      for (let n = 0; n < 46; n++) { const a = R() * 6.283, r0 = (160 + R() * 260) * (1 + k * .3), r1 = r0 + 120 + R() * 380; ctx.lineWidth = 1 + R() * 3.5; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke(); } ctx.restore(); }
    if (v.type === 'text' && u < v.dur) { const k = u / v.dur, sc = k < .15 ? lerp(0.3, 1.25, k / .15) : lerp(1.25, 1, Math.min(1, (k - .15) / .2));
      const px = (v.x - cam.x) * z + W / 2 + sx, py = (v.y - cam.y) * z + H * 0.56 + sy; ctx.save(); ctx.translate(px, py); ctx.rotate(v.rot * RAD); ctx.scale(sc, sc); ctx.globalAlpha = k > .75 ? (1 - k) * 4 : 1;
      ctx.font = `900 italic ${v.size}px "Impact","Arial Black",sans-serif`; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 12; ctx.strokeStyle = '#000'; ctx.strokeText(v.str, 0, 0); ctx.lineWidth = 5; ctx.strokeStyle = '#d7263d'; ctx.strokeText(v.str, 0, 0); ctx.fillStyle = v.color; ctx.fillText(v.str, 0, 0); ctx.restore(); }
    if (v.type === 'title' && u < v.dur) { const k = u / v.dur, a = k < .15 ? k / .15 : k > .8 ? (1 - k) / .2 : 1; ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H * .4, W, H * .22);
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '900 76px "Impact","Arial Black",sans-serif'; ctx.fillText(v.str, W / 2 + (1 - a) * 40, H * .53); if (v.sub) { ctx.font = '500 28px sans-serif'; ctx.fillStyle = '#ffd166'; ctx.fillText(v.sub, W / 2, H * .59); } ctx.restore(); }
  }
  function impactFrame(ctx, W, H) { const t = document.createElement('canvas'); t.width = W; t.height = H; const c = t.getContext('2d'); c.drawImage(ctx.canvas, 0, 0);
    ctx.save(); ctx.filter = 'grayscale(1) contrast(4) brightness(1.1)'; ctx.drawImage(t, 0, 0); ctx.filter = 'none'; ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  function drawCaption(ctx, str, W, H, bars) { ctx.save(); ctx.font = '600 30px sans-serif'; ctx.textAlign = 'center'; const y = H * (1 - bars) - 24; ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.strokeText(str, W / 2, y); ctx.fillStyle = '#fff'; ctx.fillText(str, W / 2, y); ctx.restore(); }

  /* -------------------------------------------------------------- BACKGROUNDS */
  const THEMES = {
    dojo:  { top: '#ff9a5a', bot: '#ffd9a0', sun: { x: .66, y: .34, r: 150, c: '#fff1c4' }, ground: ['#5b3a29', '#3a2418'], layers: [['mountain', '#c5605a', .12, 190], ['mountain', '#8e3f4a', .25, 130], ['pillars', '#3c2030', .5, 220]], parts: 'petals' },
    city:  { top: '#0b1030', bot: '#3b2a6e', sun: { x: .25, y: .26, r: 90, c: '#e9ecff' }, ground: ['#23233a', '#10101e'], layers: [['city', '#1a1e45', .15, 260], ['city', '#10132e', .35, 200], ['city', '#07081a', .6, 160]], parts: 'none' },
    ruins: { top: '#2a2f3a', bot: '#7a6f6a', sun: { x: .5, y: .2, r: 60, c: '#d9d2cc' }, ground: ['#4a4540', '#26231f'], layers: [['mountain', '#4d4a52', .1, 150], ['pillars', '#34303a', .4, 260], ['pillars', '#211e26', .7, 200]], parts: 'embers' },
    void:  { top: '#05020f', bot: '#1d0b3a', sun: null, ground: ['#120a24', '#07040f'], layers: [], parts: 'embers' },
  };
  function drawBackground(ctx, name, cam, z, W, H, T) {
    const th = THEMES[name] || THEMES.dojo; ctx.save();
    // draw sky in screen space: undo camera
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.top); g.addColorStop(0.62, th.bot); g.addColorStop(1, th.bot); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (th.sun) { ctx.fillStyle = th.sun.c; ctx.globalAlpha = .9; ctx.beginPath(); ctx.arc(W * th.sun.x - cam.x * .02, H * th.sun.y, th.sun.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    const horizon = H * 0.56 + (0 - cam.y) * z;
    th.layers.forEach(([kind, col, par, hh], li) => { ctx.fillStyle = col; const R = rng(li * 99 + 7), off = -cam.x * z * par, step = 220 * z * (1 + li * .3);
      for (let x = -step * 2 + ((off % step) + step) % step - step; x < W + step; x += step) { const h = (hh * (.6 + R() * .8)) * z;
        ctx.beginPath(); if (kind === 'mountain') { ctx.moveTo(x - step * .8, horizon); ctx.lineTo(x, horizon - h); ctx.lineTo(x + step * .8, horizon); }
        else if (kind === 'city') { const w = step * .55; ctx.rect(x, horizon - h, w, h); ctx.fill(); ctx.fillStyle = 'rgba(255,220,120,.35)'; for (let wy = horizon - h + 14 * z; wy < horizon - 10; wy += 22 * z) for (let wx = x + 8 * z; wx < x + w - 10; wx += 18 * z) if (R() > .55) ctx.fillRect(wx, wy, 7 * z, 10 * z); ctx.fillStyle = col; ctx.beginPath(); }
        else { const w = 34 * z; ctx.rect(x, horizon - h, w, h); ctx.rect(x - 10 * z, horizon - h, w + 20 * z, 14 * z); }
        ctx.fill(); } });
    // ground
    const gg = ctx.createLinearGradient(0, horizon, 0, H); gg.addColorStop(0, th.ground[0]); gg.addColorStop(1, th.ground[1]); ctx.fillStyle = gg; ctx.fillRect(0, horizon, W, H - horizon);
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 2; for (let k = -12; k <= 12; k++) { const bx = W / 2 + k * 140 * z - ((cam.x * z) % (140 * z)); ctx.beginPath(); ctx.moveTo(W / 2 + (bx - W / 2) * .35, horizon); ctx.lineTo(bx + (bx - W / 2) * 1.4, H); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, horizon); ctx.lineTo(W, horizon); ctx.stroke();
    ctx.restore();
    // drifting particles (world-ish, deterministic)
    if (th.parts !== 'none') { const R = rng(4242); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      for (let n = 0; n < 34; n++) { const px = ((R() * W * 1.4 - T * (th.parts === 'embers' ? 14 : 60) * (.4 + R()) - cam.x * z * .3) % (W * 1.2) + W * 1.2) % (W * 1.2) - W * .1, py = ((R() * H + T * (th.parts === 'embers' ? -50 : 40) * (.5 + R())) % H + H) % H;
        ctx.fillStyle = th.parts === 'petals' ? 'rgba(255,190,205,.8)' : 'rgba(255,170,80,.7)'; ctx.beginPath(); ctx.ellipse(px, py, th.parts === 'petals' ? 6 : 3, th.parts === 'petals' ? 3 : 3, T + n, 0, 7); ctx.fill(); } ctx.restore(); }
  }

  /* ------------------------------------------------------------------ PUBLIC */
  function create(o) { return new Fight(o); }
  /** finish: expose renderFrame/manifest for the headless renderer + optional live preview UI */
  function ready(fight) {
    global.__fight = fight; global.renderFrame = i => { fight.render(i); return true; }; global.manifest = () => fight.manifest();
    global.__ready = true; fight.render(0);
    if (/[?&]play/.test(location.search)) {
      const bar = document.createElement('div'); bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;padding:8px;background:#000c;color:#fff;font:13px sans-serif;display:flex;gap:8px;align-items:center';
      bar.innerHTML = '<button id=pp>Play</button><input id=sl type=range min=0 value=0 style="flex:1"><span id=fr></span>'; document.body.appendChild(bar);
      const sl = bar.querySelector('#sl'), fr = bar.querySelector('#fr'), pp = bar.querySelector('#pp'); sl.max = fight.totalFrames - 1; let play = false, last = 0, f = 0;
      const draw = () => { fight.render(f | 0); sl.value = f | 0; fr.textContent = (f | 0) + '/' + fight.totalFrames; };
      pp.onclick = () => { play = !play; pp.textContent = play ? 'Pause' : 'Play'; last = performance.now(); }; sl.oninput = () => { f = +sl.value; draw(); };
      (function loop(n) { if (play) { f += (n - last) / 1000 * fight.fps; if (f >= fight.totalFrames) f = 0; last = n; draw(); } requestAnimationFrame(loop); })(0);
    }
  }
  global.AFD = { create, ready, MOVES, STANCE, S, THEMES, EASE, rng, solve, SIZE };
})(typeof window !== 'undefined' ? window : globalThis);

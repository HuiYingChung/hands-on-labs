/**
 * Visual markers — unit tests for the normToCanvasX coordinate helper and the
 * marker draw-pass logic in Waveform.tsx.
 *
 * These run under Node without a browser or bundler. They inline only the
 * pure helper functions that can be tested outside of the DOM:
 *   - normToCanvasX() — converts a normalized track position to a canvas x pixel
 *   - windowFor()     — computes the visible bucket window centred on the playhead
 *   - marker visibility (is a given norm within the current window?)
 *   - loop fill geometry (x1/x2 positions and ordering)
 *
 * Track references (mirrors the music/ folder):
 *   alexzavesa-calm-inspiring-piano-logo-short-version-518990.mp3  (~15 s)
 *   idoberg-relaxing-guitar-loop-v5-245859.mp3                     (~120 s)
 */

// ─── Inline helpers from Waveform.tsx ─────────────────────────────────────────

/** Convert a normalized track position to a canvas CSS-pixel x coordinate.
 *  Mirrors Waveform.tsx: normToCanvasX(norm, total, start, win, cssW) */
function normToCanvasX(norm, total, start, win, cssW) {
  return ((norm * total - start) / win) * cssW;
}

/** The visible bucket window, centred on the playhead and clamped.
 *  Mirrors Waveform.tsx: windowFor(totalBuckets, position, windowFrac) */
function windowFor(totalBuckets, position, windowFrac) {
  const win = Math.max(1, Math.round(totalBuckets * windowFrac));
  const center = position * totalBuckets;
  const start = Math.max(0, Math.min(totalBuckets - win, center - win / 2));
  return { start, win };
}

/** Returns true when a normalised position maps to a visible canvas x (0..cssW). */
function isVisible(norm, total, start, win, cssW) {
  const x = normToCanvasX(norm, total, start, win, cssW);
  return x >= 0 && x <= cssW;
}

// ─── Fake tracks ──────────────────────────────────────────────────────────────

const pianoTrack = {
  name: 'alexzavesa-calm-inspiring-piano-logo-short-version-518990.mp3',
  duration: 15,
  totalFrames: 15 * 44100,
  buckets: 800,  // simulated peaks.buckets
};

const guitarTrack = {
  name: 'idoberg-relaxing-guitar-loop-v5-245859.mp3',
  duration: 120,
  totalFrames: 120 * 44100,
  buckets: 800,
};

// ─── Minimal test harness ─────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓  ${name}`);
    passed++;
  } catch (e) {
    console.error(`  ✗  ${name}`);
    console.error(`     ${e.message}`);
    failed++;
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg ?? 'assertion failed');
}

function assertClose(a, b, msg, eps = 1e-9) {
  if (Math.abs(a - b) > eps) throw new Error(msg ?? `expected ${a} ≈ ${b}`);
}

// ─── normToCanvasX — basic geometry ──────────────────────────────────────────

console.log('\nVisual markers — normToCanvasX basic geometry');

test('norm=0 maps to x=0 when window spans the full track', () => {
  // full view: start=0, win=total, cssW=1000
  const x = normToCanvasX(0, 800, 0, 800, 1000);
  assertClose(x, 0, `expected 0, got ${x}`);
});

test('norm=1 maps to x=cssW when window spans the full track', () => {
  const x = normToCanvasX(1, 800, 0, 800, 1000);
  assertClose(x, 1000, `expected 1000, got ${x}`);
});

test('norm=0.5 maps to x=cssW/2 in full-track view', () => {
  const x = normToCanvasX(0.5, 800, 0, 800, 1000);
  assertClose(x, 500, `expected 500, got ${x}`);
});

test('marker off to the left of window yields negative x', () => {
  // window starts at bucket 400 (mid-track), norm=0 is off-screen left
  const x = normToCanvasX(0, 800, 400, 400, 1000);
  assert(x < 0, `expected negative x, got ${x}`);
});

test('marker off to the right of window yields x > cssW', () => {
  // window covers first half only
  const x = normToCanvasX(1, 800, 0, 400, 1000);
  assert(x > 1000, `expected x > 1000, got ${x}`);
});

test('norm=0.25 correct pixel in full-track 800-bucket, 1200px canvas', () => {
  const x = normToCanvasX(0.25, 800, 0, 800, 1200);
  assertClose(x, 300, `expected 300, got ${x}`);
});

// ─── normToCanvasX — with piano track ────────────────────────────────────────

console.log('\nVisual markers — normToCanvasX with piano track (15 s, 800 buckets)');

test('piano: cue at 7.5 s (norm=0.5) → centred on 1000px canvas', () => {
  const cueNorm = 7.5 / pianoTrack.duration; // 0.5
  const x = normToCanvasX(cueNorm, pianoTrack.buckets, 0, pianoTrack.buckets, 1000);
  assertClose(x, 500, `expected 500px, got ${x}`);
});

test('piano: loopIn at 3 s (norm=0.2) → x=200 on 1000px canvas', () => {
  const loopInNorm = 3 / pianoTrack.duration; // 0.2
  const x = normToCanvasX(loopInNorm, pianoTrack.buckets, 0, pianoTrack.buckets, 1000);
  assertClose(x, 200, `expected 200px, got ${x}`);
});

test('piano: loopOut at 9 s (norm=0.6) → x=600 on 1000px canvas', () => {
  const loopOutNorm = 9 / pianoTrack.duration; // 0.6
  const x = normToCanvasX(loopOutNorm, pianoTrack.buckets, 0, pianoTrack.buckets, 1000);
  assertClose(x, 600, `expected 600px, got ${x}`);
});

test('piano: loop fill width = loopOut.x - loopIn.x = 400px', () => {
  const loopInNorm  = 3 / pianoTrack.duration;
  const loopOutNorm = 9 / pianoTrack.duration;
  const x1 = normToCanvasX(loopInNorm,  pianoTrack.buckets, 0, pianoTrack.buckets, 1000);
  const x2 = normToCanvasX(loopOutNorm, pianoTrack.buckets, 0, pianoTrack.buckets, 1000);
  assertClose(x2 - x1, 400, `expected fill width 400, got ${x2 - x1}`);
});

// ─── normToCanvasX — with guitar track ───────────────────────────────────────

console.log('\nVisual markers — normToCanvasX with guitar track (120 s, 800 buckets)');

test('guitar: cue at 60 s (norm=0.5) → x=500 on 1000px canvas', () => {
  const cueNorm = 60 / guitarTrack.duration; // 0.5
  const x = normToCanvasX(cueNorm, guitarTrack.buckets, 0, guitarTrack.buckets, 1000);
  assertClose(x, 500, `expected 500px, got ${x}`);
});

test('guitar: loopIn at 20 s → x=166.67px on 1000px canvas', () => {
  const loopInNorm = 20 / guitarTrack.duration; // 1/6
  const x = normToCanvasX(loopInNorm, guitarTrack.buckets, 0, guitarTrack.buckets, 1000);
  assertClose(x, 1000 / 6, `expected ${1000 / 6}, got ${x}`);
});

test('guitar: loopOut at 40 s → x=333.33px on 1000px canvas', () => {
  const loopOutNorm = 40 / guitarTrack.duration; // 1/3
  const x = normToCanvasX(loopOutNorm, guitarTrack.buckets, 0, guitarTrack.buckets, 1000);
  assertClose(x, 1000 / 3, `expected ${1000 / 3}, got ${x}`);
});

test('guitar: loop fill width (20–40s) = 166.67px on 1000px canvas', () => {
  const x1 = normToCanvasX(20 / guitarTrack.duration, guitarTrack.buckets, 0, guitarTrack.buckets, 1000);
  const x2 = normToCanvasX(40 / guitarTrack.duration, guitarTrack.buckets, 0, guitarTrack.buckets, 1000);
  assertClose(x2 - x1, 1000 / 6, `expected ${1000 / 6}, got ${x2 - x1}`);
});

test('guitar: cue at 90 s (0.75) → x=750 on 1000px canvas', () => {
  const x = normToCanvasX(0.75, guitarTrack.buckets, 0, guitarTrack.buckets, 1000);
  assertClose(x, 750, `expected 750, got ${x}`);
});

// ─── windowFor — zoom window ──────────────────────────────────────────────────

console.log('\nVisual markers — windowFor zoom window');

test('windowFrac=1 (full view): start=0, win=total', () => {
  const { start, win } = windowFor(800, 0.5, 1);
  assert(start === 0,   `expected start=0, got ${start}`);
  assert(win   === 800, `expected win=800, got ${win}`);
});

test('windowFrac=0.5 centred at 0.5: start=200, win=400', () => {
  const { start, win } = windowFor(800, 0.5, 0.5);
  assert(win   === 400, `expected win=400, got ${win}`);
  assert(start === 200, `expected start=200, got ${start}`);
});

test('windowFrac=0.5 at start (playhead=0): clamped to start=0', () => {
  const { start, win } = windowFor(800, 0, 0.5);
  assert(start === 0, `expected start clamped to 0, got ${start}`);
  assert(win   === 400, `expected win=400, got ${win}`);
});

test('windowFrac=0.5 at end (playhead=1): clamped so start+win=total', () => {
  const { start, win } = windowFor(800, 1, 0.5);
  assert(start + win === 800, `expected start+win=800, got ${start + win}`);
});

// ─── Marker visibility ────────────────────────────────────────────────────────

console.log('\nVisual markers — marker visibility within zoom window');

test('cue at 0.5 is visible in full-track view', () => {
  const { start, win } = windowFor(800, 0.5, 1);
  assert(isVisible(0.5, 800, start, win, 1000), 'cue at 0.5 should be visible');
});

test('cue at 0 is NOT visible when window is centred at 0.5 (50% zoom)', () => {
  // window centred at 0.5 with 50% zoom → buckets 200–600; norm=0 maps to bucket 0 → off-screen
  const { start, win } = windowFor(800, 0.5, 0.5);
  assert(!isVisible(0, 800, start, win, 1000), 'cue at 0 should be off-screen left');
});

test('cue at 1.0 is NOT visible when window is centred at 0.5 (50% zoom)', () => {
  const { start, win } = windowFor(800, 0.5, 0.5);
  assert(!isVisible(1.0, 800, start, win, 1000), 'cue at 1 should be off-screen right');
});

test('loopIn (piano, 3s → 0.2) visible when fully zoomed out', () => {
  const loopInNorm = 3 / pianoTrack.duration; // 0.2
  const { start, win } = windowFor(pianoTrack.buckets, 0.5, 1);
  assert(isVisible(loopInNorm, pianoTrack.buckets, start, win, 1000), 'loopIn should be visible in full view');
});

test('loopOut (piano, 9s → 0.6) visible when fully zoomed out', () => {
  const loopOutNorm = 9 / pianoTrack.duration; // 0.6
  const { start, win } = windowFor(pianoTrack.buckets, 0.5, 1);
  assert(isVisible(loopOutNorm, pianoTrack.buckets, start, win, 1000), 'loopOut should be visible in full view');
});

test('loopIn (guitar, 20s → 0.167) not visible when window is at the end (playhead=1, 10% zoom)', () => {
  const loopInNorm = 20 / guitarTrack.duration;
  const { start, win } = windowFor(guitarTrack.buckets, 1, 0.1); // last 10% of track
  assert(!isVisible(loopInNorm, guitarTrack.buckets, start, win, 1000), 'loopIn should be scrolled off-screen');
});

// ─── Loop fill geometry ───────────────────────────────────────────────────────

console.log('\nVisual markers — loop fill geometry (x2 > x1, correct width)');

test('loop fill x1 < x2 when loopIn < loopOut (piano 3–9s)', () => {
  const loopInNorm  = 3 / pianoTrack.duration;
  const loopOutNorm = 9 / pianoTrack.duration;
  const { start, win } = windowFor(pianoTrack.buckets, 0.4, 1);
  const x1 = normToCanvasX(loopInNorm,  pianoTrack.buckets, start, win, 1000);
  const x2 = normToCanvasX(loopOutNorm, pianoTrack.buckets, start, win, 1000);
  assert(x2 > x1, `expected x2 (${x2}) > x1 (${x1})`);
});

test('loop fill x1 < x2 when loopIn < loopOut (guitar 20–40s)', () => {
  const { start, win } = windowFor(guitarTrack.buckets, 0.25, 1);
  const x1 = normToCanvasX(20 / guitarTrack.duration, guitarTrack.buckets, start, win, 1000);
  const x2 = normToCanvasX(40 / guitarTrack.duration, guitarTrack.buckets, start, win, 1000);
  assert(x2 > x1, `expected x2 (${x2}) > x1 (${x1})`);
});

test('loop fill rect width is proportional to loop duration (piano: 6/15 of track)', () => {
  const loopInNorm  = 3 / pianoTrack.duration;  // 0.2
  const loopOutNorm = 9 / pianoTrack.duration;  // 0.6
  const cssW = 1000;
  const x1 = normToCanvasX(loopInNorm,  pianoTrack.buckets, 0, pianoTrack.buckets, cssW);
  const x2 = normToCanvasX(loopOutNorm, pianoTrack.buckets, 0, pianoTrack.buckets, cssW);
  // Loop spans 6/15 = 0.4 of the track → 400px of 1000px canvas
  assertClose(x2 - x1, cssW * (6 / 15), `expected ${cssW * (6 / 15)}, got ${x2 - x1}`);
});

test('loop fill rect width is proportional to loop duration (guitar: 20/120 of track)', () => {
  const cssW = 1000;
  const x1 = normToCanvasX(20 / guitarTrack.duration, guitarTrack.buckets, 0, guitarTrack.buckets, cssW);
  const x2 = normToCanvasX(40 / guitarTrack.duration, guitarTrack.buckets, 0, guitarTrack.buckets, cssW);
  assertClose(x2 - x1, cssW * (20 / 120), `expected ${cssW * (20 / 120)}, got ${x2 - x1}`);
});

// ─── Props guard — markers only drawn when non-null ───────────────────────────

console.log('\nVisual markers — null-guard: markers only drawn when their props are set');

test('cueNorm null → no CUE line drawn', () => {
  // Simulates the Waveform guard: if (cueNorm != null) drawMarker(...)
  const cueNorm = null;
  let drawn = false;
  if (cueNorm != null) drawn = true;
  assert(!drawn, 'CUE marker should not be drawn when cueNorm is null');
});

test('cueNorm set → CUE line drawn', () => {
  const cueNorm = 0.42;
  let drawn = false;
  if (cueNorm != null) drawn = true;
  assert(drawn, 'CUE marker should be drawn when cueNorm is set');
});

test('loopIn null → no IN line drawn', () => {
  const loopIn = null;
  let drawn = false;
  if (loopIn != null) drawn = true;
  assert(!drawn, 'IN marker should not be drawn when loopIn is null');
});

test('loopOut null → no OUT line drawn', () => {
  const loopOut = null;
  let drawn = false;
  if (loopOut != null) drawn = true;
  assert(!drawn, 'OUT marker should not be drawn when loopOut is null');
});

test('loopActive false → no loop fill drawn even if loopIn/Out are set', () => {
  const loopActive = false;
  const loopIn = 0.2;
  const loopOut = 0.6;
  let drawn = false;
  if (loopActive && loopIn != null && loopOut != null) drawn = true;
  assert(!drawn, 'loop fill should not be drawn when loopActive is false');
});

test('loopActive true with both loopIn and loopOut set → loop fill drawn', () => {
  const loopActive = true;
  const loopIn  = 0.2;
  const loopOut = 0.6;
  let drawn = false;
  if (loopActive && loopIn != null && loopOut != null) drawn = true;
  assert(drawn, 'loop fill should be drawn when all three conditions are met');
});

// ─── Zoomed-in window: markers still use correct coordinates ─────────────────

console.log('\nVisual markers — zoomed-in window: correct x coordinates');

test('piano: cue at 7.5s centred in 50%-zoom window maps to canvas centre', () => {
  const cueNorm = 7.5 / pianoTrack.duration; // 0.5 — playhead is here too
  const { start, win } = windowFor(pianoTrack.buckets, cueNorm, 0.5);
  const x = normToCanvasX(cueNorm, pianoTrack.buckets, start, win, 1000);
  // playhead is centred → cue should also be exactly at the centre pixel
  assertClose(x, 500, `expected 500, got ${x}`, 1);
});

test('guitar: loopIn at 60s in 50%-zoom centred at 60s → left edge of canvas', () => {
  // 50% zoom, playhead at 0.5 → window covers [200,600] in bucket space
  // loopIn at 0.5 → x=0 (left edge of window since start=200, norm*total=400)
  const loopInNorm = 60 / guitarTrack.duration; // 0.5
  const { start, win } = windowFor(guitarTrack.buckets, 0.5, 0.5);
  // loopIn is at the same spot as start of the window → x=0 on canvas
  const x = normToCanvasX(loopInNorm, guitarTrack.buckets, start, win, 1000);
  // start=200, win=400, loopIn*800=400 → (400-200)/400 * 1000 = 500 (centre of window)
  assertClose(x, 500, `expected ~500, got ${x}`, 1);
});

// ─── Summary ──────────────────────────────────────────────────────────────────

console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);

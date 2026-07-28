/**
 * Loop functionality — unit tests for the SET_LOOP_IN, SET_LOOP_OUT, and TOGGLE_LOOP
 * reducer logic, and the floored-modulo wrap formula used in buildDeckSignal.
 *
 * These run under Node without a browser or bundler. They inline only the pure-function
 * parts of useDeck.ts and deck.ts that can run in Node — no ElementaryAudio / DOM.
 *
 * Track references:
 *   alexzavesa-calm-inspiring-piano-logo-short-version-518990.mp3  (~15 s)
 *   idoberg-relaxing-guitar-loop-v5-245859.mp3                     (~120 s)
 */

// ─── Inline the pure reducer logic from useDeck.ts ────────────────────────────

const clamp01 = (n) => Math.min(1, Math.max(0, n));

function initialDeckState(id) {
  return {
    id,
    track: null,
    playing: false,
    baseNorm: 0,
    seekGen: 0,
    tempo: 1,
    volume: 1,
    eqLow: 0,
    eqMid: 0,
    eqHigh: 0,
    filterCutoff: 0,
    cueNorm: null,
    loopIn: null,
    loopOut: null,
    loopActive: false,
  };
}

function reducer(s, a) {
  switch (a.type) {
    case 'LOAD':
      return {
        ...s,
        track: a.track,
        playing: false,
        baseNorm: 0,
        seekGen: s.seekGen + 1,
        tempo: 1,
        cueNorm: null,
        loopIn: null,
        loopOut: null,
        loopActive: false,
      };
    case 'PLAY':
      return s.track ? { ...s, playing: true } : s;
    case 'PAUSE':
      return { ...s, playing: false };
    case 'SEEK':
      return s.track ? { ...s, baseNorm: clamp01(a.norm), seekGen: s.seekGen + 1 } : s;
    case 'END':
      return { ...s, playing: false, baseNorm: 0, seekGen: s.seekGen + 1 };
    case 'SET_VOLUME':
      return { ...s, volume: clamp01(a.value) };
    case 'SET_EQ':
      return { ...s, [a.band]: a.value };
    case 'SET_FILTER':
      return { ...s, filterCutoff: Math.max(-1, Math.min(1, a.value)) };
    case 'SET_TEMPO':
      return { ...s, tempo: Math.max(0.5, Math.min(2.0, a.value)) };
    case 'SET_CUE':
      return { ...s, cueNorm: a.norm };
    case 'SET_LOOP_IN':
      return { ...s, loopIn: a.norm };
    case 'SET_LOOP_OUT':
      if (s.loopIn != null && a.norm > s.loopIn) {
        return { ...s, loopOut: a.norm, loopActive: true };
      }
      return { ...s, loopOut: a.norm };
    case 'TOGGLE_LOOP':
      if (s.loopActive && s.playing) {
        return { ...s, loopActive: false, baseNorm: a.currentPosition, seekGen: s.seekGen + 1 };
      }
      return { ...s, loopActive: !s.loopActive };
    default:
      return s;
  }
}

// ─── Inline the floored-modulo wrap formula from deck.ts / buildDeckSignal ────

/**
 * Pure JS equivalent of the Elementary floored-modulo loop wrap:
 *   pos = loopIn + (pos - loopIn) - len * floor((pos - loopIn) / len)
 */
function flooredModWrap(pos, loopIn, loopOut) {
  const len = loopOut - loopIn;
  const offset = pos - loopIn;
  return loopIn + offset - len * Math.floor(offset / len);
}

// ─── fmt helper (mirrors DeckPanel.tsx) ───────────────────────────────────────

function fmt(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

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

function assertClose(a, b, msg, eps = 1e-10) {
  if (Math.abs(a - b) > eps) throw new Error(msg ?? `expected ${a} ≈ ${b}`);
}

// ─── Fake tracks mirroring the two music files ────────────────────────────────

const pianoTrack = {
  name: 'alexzavesa-calm-inspiring-piano-logo-short-version-518990.mp3',
  duration: 15,
  totalFrames: 15 * 44100,
  pathL: 'pianoL',
  pathR: 'pianoR',
  peaks: [],
};

const guitarTrack = {
  name: 'idoberg-relaxing-guitar-loop-v5-245859.mp3',
  duration: 120,
  totalFrames: 120 * 44100,
  pathL: 'guitarL',
  pathR: 'guitarR',
  peaks: [],
};

// ─── Initial state ────────────────────────────────────────────────────────────

console.log('\nLoop functionality — initial state');

test('initialDeckState has loopIn null', () => {
  const s = initialDeckState('A');
  assert(s.loopIn === null, `expected null, got ${s.loopIn}`);
});

test('initialDeckState has loopOut null', () => {
  const s = initialDeckState('A');
  assert(s.loopOut === null, `expected null, got ${s.loopOut}`);
});

test('initialDeckState has loopActive false', () => {
  const s = initialDeckState('A');
  assert(s.loopActive === false, `expected false, got ${s.loopActive}`);
});

// ─── SET_LOOP_IN ──────────────────────────────────────────────────────────────

console.log('\nLoop functionality — SET_LOOP_IN reducer');

test('SET_LOOP_IN stores the given norm', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_LOOP_IN', norm: 0.25 });
  assertClose(s1.loopIn, 0.25, `expected 0.25, got ${s1.loopIn}`);
});

test('SET_LOOP_IN does not change loopOut or loopActive', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_LOOP_IN', norm: 0.1 });
  assert(s1.loopOut === null, 'loopOut should still be null');
  assert(s1.loopActive === false, 'loopActive should still be false');
});

test('SET_LOOP_IN overwrites a previously set loopIn', () => {
  const s0 = reducer(initialDeckState('A'), { type: 'SET_LOOP_IN', norm: 0.1 });
  const s1 = reducer(s0, { type: 'SET_LOOP_IN', norm: 0.3 });
  assertClose(s1.loopIn, 0.3, `expected 0.3, got ${s1.loopIn}`);
});

test('SET_LOOP_IN at position 0 stores 0', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_LOOP_IN', norm: 0 });
  assert(s1.loopIn === 0, `expected 0, got ${s1.loopIn}`);
});

test('SET_LOOP_IN does not mutate other state fields', () => {
  const s0 = { ...initialDeckState('A'), volume: 0.7, tempo: 1.5, seekGen: 4 };
  const s1 = reducer(s0, { type: 'SET_LOOP_IN', norm: 0.2 });
  assert(s1.volume === 0.7, 'volume should be unchanged');
  assert(s1.tempo === 1.5, 'tempo should be unchanged');
  assert(s1.seekGen === 4, 'seekGen should be unchanged');
});

// Piano track: stamp Loop In at 3 s (3/15 = 0.2)
test('SET_LOOP_IN piano track: 3s → norm 0.2', () => {
  const s0 = initialDeckState('A');
  const norm = 3 / pianoTrack.duration; // 0.2
  const s1 = reducer(s0, { type: 'SET_LOOP_IN', norm });
  assertClose(s1.loopIn, 0.2, `expected 0.2, got ${s1.loopIn}`);
});

// Guitar track: stamp Loop In at 30 s (30/120 = 0.25)
test('SET_LOOP_IN guitar track: 30s → norm 0.25', () => {
  const s0 = initialDeckState('A');
  const norm = 30 / guitarTrack.duration; // 0.25
  const s1 = reducer(s0, { type: 'SET_LOOP_IN', norm });
  assertClose(s1.loopIn, 0.25, `expected 0.25, got ${s1.loopIn}`);
});

// ─── SET_LOOP_OUT ─────────────────────────────────────────────────────────────

console.log('\nLoop functionality — SET_LOOP_OUT reducer');

test('SET_LOOP_OUT after valid SET_LOOP_IN activates loop', () => {
  const s0 = reducer(initialDeckState('A'), { type: 'SET_LOOP_IN', norm: 0.2 });
  const s1 = reducer(s0, { type: 'SET_LOOP_OUT', norm: 0.5 });
  assert(s1.loopOut === 0.5, `expected 0.5, got ${s1.loopOut}`);
  assert(s1.loopActive === true, 'loopActive should be true after Loop Out stamps a valid range');
});

test('SET_LOOP_OUT when loopOut <= loopIn does NOT activate loop', () => {
  const s0 = reducer(initialDeckState('A'), { type: 'SET_LOOP_IN', norm: 0.5 });
  const s1 = reducer(s0, { type: 'SET_LOOP_OUT', norm: 0.3 }); // out < in
  assert(s1.loopOut === 0.3, 'loopOut should still be stored');
  assert(s1.loopActive === false, 'loopActive should remain false when loopOut <= loopIn');
});

test('SET_LOOP_OUT when loopOut equals loopIn does NOT activate loop', () => {
  const s0 = reducer(initialDeckState('A'), { type: 'SET_LOOP_IN', norm: 0.4 });
  const s1 = reducer(s0, { type: 'SET_LOOP_OUT', norm: 0.4 }); // equal
  assert(s1.loopActive === false, 'loopActive should be false when loopOut == loopIn');
});

test('SET_LOOP_OUT when loopIn is null does NOT activate loop', () => {
  const s0 = initialDeckState('A'); // loopIn = null
  const s1 = reducer(s0, { type: 'SET_LOOP_OUT', norm: 0.6 });
  assert(s1.loopOut === 0.6, 'loopOut should be stored');
  assert(s1.loopActive === false, 'loopActive should remain false when loopIn is null');
});

test('SET_LOOP_OUT does not mutate other state fields', () => {
  const s0 = { ...initialDeckState('A'), loopIn: 0.1, volume: 0.6, seekGen: 2 };
  const s1 = reducer(s0, { type: 'SET_LOOP_OUT', norm: 0.4 });
  assert(s1.volume === 0.6, 'volume should be unchanged');
  assert(s1.seekGen === 2, 'seekGen should be unchanged');
  assert(s1.loopIn === 0.1, 'loopIn should be unchanged');
});

// Piano track: In at 3 s (0.2), Out at 9 s (0.6) — valid 6-second loop
test('SET_LOOP_OUT piano track: In=3s Out=9s → norm 0.6, loop activated', () => {
  const s0 = reducer(initialDeckState('A'), { type: 'SET_LOOP_IN', norm: 3 / pianoTrack.duration });
  const s1 = reducer(s0, { type: 'SET_LOOP_OUT', norm: 9 / pianoTrack.duration });
  assertClose(s1.loopOut, 0.6, `expected 0.6, got ${s1.loopOut}`);
  assert(s1.loopActive === true, 'loop should be active');
});

// Guitar track: In at 20 s (1/6), Out at 40 s (1/3) — valid 20-second loop
test('SET_LOOP_OUT guitar track: In=20s Out=40s → loop activated', () => {
  const s0 = reducer(initialDeckState('A'), { type: 'SET_LOOP_IN', norm: 20 / guitarTrack.duration });
  const s1 = reducer(s0, { type: 'SET_LOOP_OUT', norm: 40 / guitarTrack.duration });
  assert(s1.loopActive === true, 'loop should be active');
  assertClose(s1.loopIn,  20 / 120, `loopIn mismatch`);
  assertClose(s1.loopOut, 40 / 120, `loopOut mismatch`);
});

// ─── TOGGLE_LOOP ──────────────────────────────────────────────────────────────

console.log('\nLoop functionality — TOGGLE_LOOP reducer');

test('TOGGLE_LOOP turns loopActive on when currently off', () => {
  const s0 = { ...initialDeckState('A'), loopIn: 0.2, loopOut: 0.5 };
  const s1 = reducer(s0, { type: 'TOGGLE_LOOP', currentPosition: 0.3 });
  assert(s1.loopActive === true, 'loopActive should flip to true');
});

test('TOGGLE_LOOP turns loopActive off when currently on and NOT playing', () => {
  const s0 = { ...initialDeckState('A'), loopIn: 0.2, loopOut: 0.5, loopActive: true, playing: false };
  const s1 = reducer(s0, { type: 'TOGGLE_LOOP', currentPosition: 0.3 });
  assert(s1.loopActive === false, 'loopActive should flip to false');
  // seekGen must NOT bump when paused (no transport re-base needed)
  assert(s1.seekGen === s0.seekGen, 'seekGen should not change when paused');
  assert(s1.baseNorm === s0.baseNorm, 'baseNorm should not change when paused');
});

test('TOGGLE_LOOP OFF while playing re-bases transport at currentPosition', () => {
  const s0 = {
    ...initialDeckState('A'),
    loopIn: 0.2,
    loopOut: 0.5,
    loopActive: true,
    playing: true,
    seekGen: 3,
    baseNorm: 0.2,
  };
  const currentPos = 0.35;
  const s1 = reducer(s0, { type: 'TOGGLE_LOOP', currentPosition: currentPos });
  assert(s1.loopActive === false, 'loop should be deactivated');
  assertClose(s1.baseNorm, currentPos, `baseNorm should be set to currentPosition (${currentPos})`);
  assert(s1.seekGen === 4, `seekGen should bump from 3 to 4, got ${s1.seekGen}`);
});

test('TOGGLE_LOOP ON while playing does not re-base transport', () => {
  const s0 = {
    ...initialDeckState('A'),
    loopIn: 0.2,
    loopOut: 0.5,
    loopActive: false,
    playing: true,
    seekGen: 2,
    baseNorm: 0.1,
  };
  const s1 = reducer(s0, { type: 'TOGGLE_LOOP', currentPosition: 0.3 });
  assert(s1.loopActive === true, 'loop should be activated');
  assert(s1.seekGen === 2, 'seekGen should not change when turning loop ON');
  assertClose(s1.baseNorm, 0.1, 'baseNorm should not change when turning loop ON');
});

// Piano track: loop 3–9 s, toggle off at playhead 0.45 (6.75 s)
test('TOGGLE_LOOP OFF piano track: re-base at playhead 6.75s → norm 0.45', () => {
  const currentPos = 6.75 / pianoTrack.duration; // 0.45
  const s0 = {
    ...initialDeckState('A'),
    loopIn: 0.2,
    loopOut: 0.6,
    loopActive: true,
    playing: true,
    seekGen: 1,
    baseNorm: 0.2,
  };
  const s1 = reducer(s0, { type: 'TOGGLE_LOOP', currentPosition: currentPos });
  assertClose(s1.baseNorm, 0.45, `expected baseNorm 0.45, got ${s1.baseNorm}`);
  assert(s1.seekGen === 2, `seekGen should be 2, got ${s1.seekGen}`);
});

// Guitar track: loop 20–40 s, toggle off at playhead 35 s → norm ~0.2917
test('TOGGLE_LOOP OFF guitar track: re-base at playhead 35s', () => {
  const currentPos = 35 / guitarTrack.duration;
  const s0 = {
    ...initialDeckState('A'),
    loopIn: 20 / 120,
    loopOut: 40 / 120,
    loopActive: true,
    playing: true,
    seekGen: 5,
    baseNorm: 20 / 120,
  };
  const s1 = reducer(s0, { type: 'TOGGLE_LOOP', currentPosition: currentPos });
  assert(s1.loopActive === false, 'loop should be off');
  assertClose(s1.baseNorm, 35 / 120, `expected baseNorm ${35 / 120}, got ${s1.baseNorm}`);
  assert(s1.seekGen === 6, `seekGen should be 6, got ${s1.seekGen}`);
});

// ─── LOAD resets loop fields ──────────────────────────────────────────────────

console.log('\nLoop functionality — LOAD resets all loop fields');

test('LOAD resets loopIn to null', () => {
  const s0 = reducer(initialDeckState('A'), { type: 'SET_LOOP_IN', norm: 0.3 });
  const s1 = reducer(s0, { type: 'LOAD', track: pianoTrack });
  assert(s1.loopIn === null, `expected null, got ${s1.loopIn}`);
});

test('LOAD resets loopOut to null', () => {
  const s0 = { ...initialDeckState('A'), loopIn: 0.2 };
  const s1a = reducer(s0, { type: 'SET_LOOP_OUT', norm: 0.5 });
  const s1b = reducer(s1a, { type: 'LOAD', track: guitarTrack });
  assert(s1b.loopOut === null, `expected null, got ${s1b.loopOut}`);
});

test('LOAD resets loopActive to false', () => {
  const s0 = { ...initialDeckState('A'), loopIn: 0.2, loopOut: 0.6, loopActive: true };
  const s1 = reducer(s0, { type: 'LOAD', track: pianoTrack });
  assert(s1.loopActive === false, `expected false, got ${s1.loopActive}`);
});

test('LOAD resets cueNorm and loop fields simultaneously', () => {
  const s0 = {
    ...initialDeckState('A'),
    cueNorm: 0.5,
    loopIn: 0.2,
    loopOut: 0.7,
    loopActive: true,
  };
  const s1 = reducer(s0, { type: 'LOAD', track: pianoTrack });
  assert(s1.cueNorm === null,     'cueNorm should reset');
  assert(s1.loopIn === null,      'loopIn should reset');
  assert(s1.loopOut === null,     'loopOut should reset');
  assert(s1.loopActive === false, 'loopActive should reset');
});

// ─── Floored-modulo wrap formula (mirrors buildDeckSignal in deck.ts) ─────────

console.log('\nLoop functionality — floored-modulo wrap formula');

test('position exactly at loopIn wraps to loopIn', () => {
  const result = flooredModWrap(0.2, 0.2, 0.5);
  assertClose(result, 0.2, `expected 0.2, got ${result}`);
});

test('position in the middle of the loop stays unchanged', () => {
  const result = flooredModWrap(0.35, 0.2, 0.5);
  assertClose(result, 0.35, `expected 0.35, got ${result}`);
});

test('position exactly at loopOut wraps back to loopIn', () => {
  // loopOut is exclusive: 0.5 should wrap to 0.2
  const result = flooredModWrap(0.5, 0.2, 0.5);
  assertClose(result, 0.2, `expected 0.2, got ${result}`);
});

test('position one full loop length past loopIn wraps to loopIn', () => {
  // pos = loopIn + len = loopOut → wraps to loopIn
  const result = flooredModWrap(0.5, 0.2, 0.5); // len=0.3, pos=loopIn+len
  assertClose(result, 0.2, `expected 0.2, got ${result}`);
});

test('position beyond loopOut by half a length wraps to mid-loop', () => {
  // loopIn=0.2, loopOut=0.6 → len=0.4; pos=0.8 → offset=0.6 → 0.6 mod 0.4 = 0.2 → result=0.4
  const result = flooredModWrap(0.8, 0.2, 0.6);
  assertClose(result, 0.4, `expected 0.4, got ${result}`);
});

test('wrap stays within [loopIn, loopOut) for many positions (piano track loop 3–9s)', () => {
  const loopIn  = 3 / pianoTrack.duration;  // 0.2
  const loopOut = 9 / pianoTrack.duration;  // 0.6
  // Simulate a sequence of positions sweeping past loopOut
  for (let i = 0; i <= 30; i++) {
    const pos = i / 30; // 0..1
    const wrapped = flooredModWrap(pos, loopIn, loopOut);
    assert(
      wrapped >= loopIn - 1e-12 && wrapped < loopOut + 1e-12,
      `pos ${pos.toFixed(3)} wrapped to ${wrapped.toFixed(6)}, outside [${loopIn}, ${loopOut})`
    );
  }
});

test('wrap stays within [loopIn, loopOut) for many positions (guitar track loop 20–40s)', () => {
  const loopIn  = 20 / guitarTrack.duration; // ~0.1667
  const loopOut = 40 / guitarTrack.duration; // ~0.3333
  for (let i = 0; i <= 50; i++) {
    const pos = i / 50;
    const wrapped = flooredModWrap(pos, loopIn, loopOut);
    assert(
      wrapped >= loopIn - 1e-12 && wrapped < loopOut + 1e-12,
      `pos ${pos.toFixed(3)} wrapped to ${wrapped.toFixed(6)}, outside [${loopIn}, ${loopOut})`
    );
  }
});

// ─── Loop range display (fmt helper) ─────────────────────────────────────────

console.log('\nLoop functionality — loop range display (MM:SS – MM:SS label)');

test('piano track loop 3–9s displays "0:03 – 0:09"', () => {
  const loopIn  = 3 / pianoTrack.duration;
  const loopOut = 9 / pianoTrack.duration;
  const label = `${fmt(loopIn * pianoTrack.duration)} – ${fmt(loopOut * pianoTrack.duration)}`;
  assert(label === '0:03 – 0:09', `got "${label}"`);
});

test('guitar track loop 20–40s displays "0:20 – 0:40"', () => {
  const loopIn  = 20 / guitarTrack.duration;
  const loopOut = 40 / guitarTrack.duration;
  const label = `${fmt(loopIn * guitarTrack.duration)} – ${fmt(loopOut * guitarTrack.duration)}`;
  assert(label === '0:20 – 0:40', `got "${label}"`);
});

test('guitar track loop 60–90s displays "1:00 – 1:30"', () => {
  const loopIn  = 60 / guitarTrack.duration;
  const loopOut = 90 / guitarTrack.duration;
  const label = `${fmt(loopIn * guitarTrack.duration)} – ${fmt(loopOut * guitarTrack.duration)}`;
  assert(label === '1:00 – 1:30', `got "${label}"`);
});

// ─── Summary ──────────────────────────────────────────────────────────────────

console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);

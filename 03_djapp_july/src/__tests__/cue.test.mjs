/**
 * Cue point — unit tests for the SET_CUE reducer logic.
 *
 * These run under Node without a browser or bundler. They inline only the
 * pure-function parts of useDeck.ts and deck.ts that can run in Node.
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
  };
}

function reducer(s, a) {
  switch (a.type) {
    case 'LOAD':
      return { ...s, track: a.track, playing: false, baseNorm: 0, seekGen: s.seekGen + 1, tempo: 1, cueNorm: null };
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
    default:
      return s;
  }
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

// ─── Tests ────────────────────────────────────────────────────────────────────

console.log('\nCue point — initial state');

test('initialDeckState has cueNorm null', () => {
  const s = initialDeckState('A');
  assert(s.cueNorm === null, `expected null, got ${s.cueNorm}`);
});

console.log('\nCue point — SET_CUE reducer');

test('SET_CUE stores the given norm', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_CUE', norm: 0.42 });
  assertClose(s1.cueNorm, 0.42, `expected 0.42, got ${s1.cueNorm}`);
});

test('SET_CUE at position 0 stores 0', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_CUE', norm: 0 });
  assert(s1.cueNorm === 0, `expected 0, got ${s1.cueNorm}`);
});

test('SET_CUE at end of track stores 1', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_CUE', norm: 1 });
  assert(s1.cueNorm === 1, `expected 1, got ${s1.cueNorm}`);
});

test('SET_CUE overwrites a previously set cue point', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_CUE', norm: 0.2 });
  const s2 = reducer(s1, { type: 'SET_CUE', norm: 0.75 });
  assertClose(s2.cueNorm, 0.75, `expected 0.75, got ${s2.cueNorm}`);
});

test('SET_CUE does not mutate other state fields', () => {
  const s0 = { ...initialDeckState('A'), volume: 0.8, tempo: 1.5, seekGen: 3 };
  const s1 = reducer(s0, { type: 'SET_CUE', norm: 0.5 });
  assert(s1.volume === 0.8,  'volume should be unchanged');
  assert(s1.tempo  === 1.5,  'tempo should be unchanged');
  assert(s1.seekGen === 3,   'seekGen should be unchanged');
  assert(s1.id     === 'A',  'id should be unchanged');
});

console.log('\nCue point — LOAD resets cueNorm');

const fakeTrack = {
  name: 'test.mp3',
  duration: 10,
  totalFrames: 441000,
  pathL: 'L',
  pathR: 'R',
  peaks: [],
};

test('LOAD resets cueNorm to null when cue was previously set', () => {
  const s0 = reducer(initialDeckState('A'), { type: 'SET_CUE', norm: 0.3 });
  assert(s0.cueNorm === 0.3, 'pre-condition: cue was set');
  const s1 = reducer(s0, { type: 'LOAD', track: fakeTrack });
  assert(s1.cueNorm === null, `expected null after LOAD, got ${s1.cueNorm}`);
});

test('LOAD resets cueNorm to null when it was already null', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'LOAD', track: fakeTrack });
  assert(s1.cueNorm === null, `expected null, got ${s1.cueNorm}`);
});

console.log('\nCue point — fmt display helper (Cue: MM:SS label)');

test('fmt(4) → "0:04"',   () => assert(fmt(4)   === '0:04', `got ${fmt(4)}`));
test('fmt(64) → "1:04"',  () => assert(fmt(64)  === '1:04', `got ${fmt(64)}`));
test('fmt(0) → "0:00"',   () => assert(fmt(0)   === '0:00', `got ${fmt(0)}`));
test('fmt(3600) → "60:00"', () => assert(fmt(3600) === '60:00', `got ${fmt(3600)}`));

test('cueNorm * duration gives correct cue time in seconds (piano track, 3s at 50%)', () => {
  // Simulate a 6-second track, cue set at normalised 0.5 → should display "0:03"
  const duration = 6;
  const cueNorm = 0.5;
  const cueSec = cueNorm * duration;   // 3
  assert(fmt(cueSec) === '0:03', `expected "0:03", got "${fmt(cueSec)}"`);
});

test('cueNorm * duration with alexzavesa track (simulated ~60s, cue at 0.25 → 15s)', () => {
  const duration = 60;
  const cueNorm  = 0.25;
  const cueSec   = cueNorm * duration; // 15
  assert(fmt(cueSec) === '0:15', `expected "0:15", got "${fmt(cueSec)}"`);
});

test('cueNorm * duration with idoberg track (simulated ~120s, cue at 0.75 → 90s)', () => {
  const duration = 120;
  const cueNorm  = 0.75;
  const cueSec   = cueNorm * duration; // 90
  assert(fmt(cueSec) === '1:30', `expected "1:30", got "${fmt(cueSec)}"`);
});

console.log('\nCue point — goCue guard (cueNorm must not be null)');

test('goCue should not seek when cueNorm is null', () => {
  // Simulates the goCue guard: if (cueNorm !== null) seek(cueNorm)
  const s = initialDeckState('A');
  let seekCalled = false;
  const goCue = (state) => {
    if (state.cueNorm !== null) { seekCalled = true; }
  };
  goCue(s);
  assert(!seekCalled, 'seek should not be called when cueNorm is null');
});

test('goCue should seek when cueNorm is set', () => {
  const s = reducer(initialDeckState('A'), { type: 'SET_CUE', norm: 0.6 });
  let seekTarget = null;
  const goCue = (state) => {
    if (state.cueNorm !== null) { seekTarget = state.cueNorm; }
  };
  goCue(s);
  assert(seekTarget === 0.6, `expected seek to 0.6, got ${seekTarget}`);
});

// ─── Summary ──────────────────────────────────────────────────────────────────

console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);

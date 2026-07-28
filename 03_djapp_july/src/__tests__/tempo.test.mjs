/**
 * Tempo control — unit tests for the SET_TEMPO reducer logic.
 *
 * These run under Node with `node --experimental-vm-modules` (or plain `node`)
 * without a browser or bundler. They inline only the pure-function parts of
 * useDeck.ts and deck.ts that can run in Node, so no ElementaryAudio / DOM
 * imports are needed.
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
  };
}

function reducer(s, a) {
  switch (a.type) {
    case 'LOAD':
      return { ...s, track: a.track, playing: false, baseNorm: 0, seekGen: s.seekGen + 1, tempo: 1 };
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
    default:
      return s;
  }
}

// ─── Inline the incPerSample formula from deck.ts ─────────────────────────────

function incPerSample(tempo, totalFrames) {
  return tempo / Math.max(1, totalFrames - 1);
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

console.log('\nTempo control — reducer tests');

test('initialDeckState has tempo 1', () => {
  const s = initialDeckState('A');
  assert(s.tempo === 1, `expected 1, got ${s.tempo}`);
});

test('SET_TEMPO sets tempo to given value', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_TEMPO', value: 1.5 });
  assert(s1.tempo === 1.5, `expected 1.5, got ${s1.tempo}`);
});

test('SET_TEMPO clamps below 0.5 to 0.5', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_TEMPO', value: 0.1 });
  assert(s1.tempo === 0.5, `expected 0.5, got ${s1.tempo}`);
});

test('SET_TEMPO clamps above 2.0 to 2.0', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_TEMPO', value: 5.0 });
  assert(s1.tempo === 2.0, `expected 2.0, got ${s1.tempo}`);
});

test('SET_TEMPO accepts the exact lower bound 0.5', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_TEMPO', value: 0.5 });
  assert(s1.tempo === 0.5, `expected 0.5, got ${s1.tempo}`);
});

test('SET_TEMPO accepts the exact upper bound 2.0', () => {
  const s0 = initialDeckState('A');
  const s1 = reducer(s0, { type: 'SET_TEMPO', value: 2.0 });
  assert(s1.tempo === 2.0, `expected 2.0, got ${s1.tempo}`);
});

test('SET_TEMPO does not mutate other state fields', () => {
  const s0 = { ...initialDeckState('A'), volume: 0.7, eqLow: -3 };
  const s1 = reducer(s0, { type: 'SET_TEMPO', value: 1.25 });
  assert(s1.volume === 0.7, 'volume should be unchanged');
  assert(s1.eqLow === -3, 'eqLow should be unchanged');
  assert(s1.id === 'A', 'id should be unchanged');
});

test('LOAD resets tempo to 1 regardless of previous value', () => {
  const s0 = reducer(initialDeckState('A'), { type: 'SET_TEMPO', value: 1.8 });
  assert(s0.tempo === 1.8, 'pre-condition: tempo was set to 1.8');
  const fakeTrack = { name: 'test.mp3', duration: 10, totalFrames: 441000, pathL: 'L', pathR: 'R', peaks: [] };
  const s1 = reducer(s0, { type: 'LOAD', track: fakeTrack });
  assert(s1.tempo === 1, `expected tempo reset to 1 on LOAD, got ${s1.tempo}`);
});

console.log('\nTempo control — audio graph formula tests');

test('incPerSample at tempo 1.0 equals 1 / (totalFrames - 1)', () => {
  const frames = 441000;
  const expected = 1 / (frames - 1);
  assertClose(incPerSample(1.0, frames), expected, 'normal speed inc mismatch');
});

test('incPerSample at tempo 2.0 is exactly double the tempo-1 value', () => {
  const frames = 441000;
  const normal = incPerSample(1.0, frames);
  const fast   = incPerSample(2.0, frames);
  assertClose(fast, normal * 2, 'double-speed inc should be 2× normal');
});

test('incPerSample at tempo 0.5 is exactly half the tempo-1 value', () => {
  const frames = 441000;
  const normal = incPerSample(1.0, frames);
  const slow   = incPerSample(0.5, frames);
  assertClose(slow, normal * 0.5, 'half-speed inc should be 0.5× normal');
});

test('incPerSample with totalFrames=1 does not divide by zero', () => {
  // Math.max(1, totalFrames - 1) guards this case
  const result = incPerSample(1.0, 1);
  assert(isFinite(result), 'should be finite for 1-frame track');
  assert(result === 1.0, `expected 1.0, got ${result}`);
});

// ─── pct formatter (from DeckControls) ────────────────────────────────────────

console.log('\nTempo control — TEMPO knob display format');

const pct = (v) => `${Math.round(v * 100)}%`;

test('pct(1.0) → "100%"',  () => assert(pct(1.0)  === '100%',  `got ${pct(1.0)}`));
test('pct(0.5) → "50%"',   () => assert(pct(0.5)  === '50%',   `got ${pct(0.5)}`));
test('pct(2.0) → "200%"',  () => assert(pct(2.0)  === '200%',  `got ${pct(2.0)}`));
test('pct(1.25) → "125%"', () => assert(pct(1.25) === '125%',  `got ${pct(1.25)}`));

// ─── Summary ──────────────────────────────────────────────────────────────────

console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);

# Phase 4 Implementation Plan — DeckFlow Web

## Top-Level Overview

**Goal:** Add Phase 4 features to the existing Phase 3 app: varispeed tempo control, an
in-mix cue point, manual loop (Loop In / Loop Out / Loop ON), and waveform overlay
markers (CUE line, IN/OUT lines, loop region fill).

**Scope:** Four self-contained sub-tasks, each building on the previous. No changes to
the audio boot path (`audio.ts`), track decoding (`track.ts`), the mixer
(`Mixer.tsx`), or the crossfader/master logic in `App.tsx`.

**Reference images:** `images/phase4-feature1.png` through `images/phase4-feature4.png`
show the final expected UI after each feature is added.

**Approach:** Follow the patterns already established in the codebase:
- Audio graph changes live in `deck.ts` (`DeckState` shape + `buildDeckSignal`)
- Reducer actions and `UseDeck` interface changes live in `useDeck.ts`
- UI changes live in `DeckPanel.tsx` (transport row buttons) and `DeckControls.tsx`
  (mixer knobs)
- Visual markers are added as an additional canvas draw pass in `Waveform.tsx`

---

## Sub-Task 1 — Varispeed Tempo

**Status:** `[ ] pending`

### Intent
Wire the existing `tempo` field in `DeckState` to the audio graph so the TEMPO knob
in `DeckControls` actually changes playback speed. Currently `tempo` defaults to `1`
and is reset to `1` on load, but nothing reads it in the UI and the graph already uses
it correctly in `buildDeckSignal` (`incPerSample = s.tempo / (totalFrames - 1)`).

The knob exists in the spec images (`images/phase4-feature1.png` shows TEMPO in the
console strip at 100%), so the TEMPO knob and its `setTempo` callback need to be added.

### Expected Outcomes
- A TEMPO knob appears in the console mixer strip for each deck, between FILTER and VOL
- Dragging it changes playback speed (50% = half speed, 200% = double speed); pitch
  shifts with tempo (varispeed — no time-stretch)
- The knob displays as a percentage (e.g. `100%`)
- Double-click resets to 1.0 (100%)
- `buildDeckSignal` already scales `incPerSample` by `s.tempo`; no audio graph change
  needed

### Todo List
1. Add `SET_TEMPO` action to the `Action` union in `useDeck.ts`
2. Add the `SET_TEMPO` case to the reducer: clamp tempo to a sensible range (e.g. 0.5–2.0)
3. Add `setTempo: (value: number) => void` to the `UseDeck` interface and implement it
4. Add a `Knob` for TEMPO to `DeckControls.tsx` (range 0.5–2.0, default 1.0, format as
   percentage string e.g. `Math.round(v * 100) + '%'`)
5. Ensure the `LOAD` reducer case already resets `tempo: 1` (it does — confirm only)

### Relevant Context
- [`src/deck.ts`](src/deck.ts) line 122: `incPerSample = s.tempo / Math.max(1, totalFrames - 1)` — already correct
- [`src/deck.ts`](src/deck.ts) line 48: `tempo: 1` in `initialDeckState` — already correct
- [`src/useDeck.ts`](src/useDeck.ts) line 36: LOAD resets `tempo: 1` — already correct
- [`src/components/DeckControls.tsx`](src/components/DeckControls.tsx) — add TEMPO Knob after FILTER

---

## Sub-Task 2 — In-Mix Cue Point

**Status:** `[ ] pending`

### Intent
Add a single in-mix cue point per deck. "Set Cue" stamps the current playhead position
as the cue point. "⏮ Cue" seeks the deck back to that saved position. The cue time is
displayed next to the Cue button (e.g. `Cue: 0:04`). This is the standard DJ
hot-cue-style single-point marker.

### Expected Outcomes
- A `cueNorm: number | null` field exists on `DeckState` (null = not set)
- A green **Set Cue** button and a dark **⏮ Cue** button appear in `DeckPanel` below
  the transport row (visible in `images/phase4-feature2.png`)
- The **⏮ Cue** button and the `Cue: MM:SS` label are hidden/disabled until a cue point
  has been set
- Pressing **Set Cue** saves `position` (the live `UseDeck.position`) as `cueNorm`
- Pressing **⏮ Cue** calls `deck.seek(cueNorm)` to jump back to the cue point
- `cueNorm` is reset to `null` when a new track is loaded (`LOAD` action)

### Todo List
1. Add `cueNorm: number | null` to `DeckState` interface in `deck.ts`; default to
   `null` in `initialDeckState`
2. Add `SET_CUE` action to the `Action` union in `useDeck.ts`
3. Add `SET_CUE` case to the reducer: `{ ...s, cueNorm: a.norm }`
4. Reset `cueNorm: null` in the `LOAD` case of the reducer
5. Add `setCue: () => void` to the `UseDeck` interface — captures the current
   `position` ref value and dispatches `SET_CUE`
6. Add `goCue: () => void` to the `UseDeck` interface — calls `seek(state.cueNorm)`
   when `cueNorm` is not null
7. Add the **Set Cue** / **⏮ Cue** button row to `DeckPanel.tsx` below the transport
   row; show `Cue: MM:SS` label computed from `state.cueNorm * track.duration`
8. Add CSS for the new cue row and button style (green `btn.cue-set`, dark `btn.cue-go`)

### Relevant Context
- [`src/deck.ts`](src/deck.ts) — `DeckState` interface and `initialDeckState`
- [`src/useDeck.ts`](src/useDeck.ts) — `Action` union, `reducer`, `UseDeck` interface
- [`src/components/DeckPanel.tsx`](src/components/DeckPanel.tsx) — transport section,
  `fmt()` helper already available
- Reference UI: `images/phase4-feature2.png`

---

## Sub-Task 3 — Manual Loop

**Status:** `[ ] pending`

### Intent
Add a three-button loop control per deck: **Loop In** (stamps loop start at the current
position), **Loop Out** (stamps loop end AND activates the loop), and **⟳ Loop ON**
(toggles the loop on/off). When the loop is active, the audio wraps in the `[loopIn,
loopOut)` range using a floored-modulo on the position signal inside `buildDeckSignal`.

When the user toggles Loop OFF while playing, the transport must be re-based at the
current playhead position so audio continues from where it is rather than
jumping (spec §6: "Loop exit re-bases the transport in JS").

### Expected Outcomes
- Three new fields on `DeckState`: `loopIn: number | null`, `loopOut: number | null`,
  `loopActive: boolean`
- **Loop In** button stamps `position` into `loopIn`; does not activate the loop yet
- **Loop Out** button stamps `position` into `loopOut` AND sets `loopActive: true`
  (only if `loopOut > loopIn`; ignored otherwise)
- **⟳ Loop ON** button toggles `loopActive`; when toggling OFF while playing, also
  re-bases the transport (bumps `seekGen`, sets `baseNorm` to current position)
- When `loopActive`, `buildDeckSignal` wraps the position with a floored modulo:
  `pos = loopIn + fmod(pos - loopIn, loopOut - loopIn)` using Elementary's `el.mod`
  and `el.floor`; specifically: `pos - len * floor((pos - loopIn) / len)` where
  `len = loopOut - loopIn`
- The loop range is displayed as `MM:SS – MM:SS` next to the buttons
- Loop fields are reset to `null` / `false` on new track load
- The **⟳ Loop ON** button is highlighted/active when the loop is on

### Todo List
1. Add `loopIn`, `loopOut`, `loopActive` to `DeckState` in `deck.ts`; add defaults to
   `initialDeckState`
2. Add `SET_LOOP_IN`, `SET_LOOP_OUT`, `TOGGLE_LOOP` actions to `useDeck.ts`
3. Implement reducer cases:
   - `SET_LOOP_IN`: `{ ...s, loopIn: a.norm }`
   - `SET_LOOP_OUT`: set `loopOut`, activate loop only if `a.norm > s.loopIn`
   - `TOGGLE_LOOP`: if toggling OFF and deck is playing, also re-base transport
     (`baseNorm: currentPosition, seekGen: s.seekGen + 1`); otherwise just flip
     `loopActive`
4. Reset `loopIn: null, loopOut: null, loopActive: false` in the `LOAD` case
5. Add `setLoopIn`, `setLoopOut`, `toggleLoop` to `UseDeck`; each captures the current
   `position` ref (already exists in `useDeck.ts` as the live position) and dispatches
   the appropriate action
6. Update `buildDeckSignal` in `deck.ts`: when `s.loopActive && s.loopIn != null &&
   s.loopOut != null`, wrap the raw `position` signal with the floored-modulo expression
   before passing it to `el.table`
7. Add the Loop In / Loop Out / Loop ON buttons + loop range text to `DeckPanel.tsx`
   below the Cue row
8. Add CSS for the loop controls row and the active state for Loop ON button

### Relevant Context
- Spec §6: "Looping wraps the phase into `[loopIn, loopOut)` with a floored modulo
  (`x − len·floor(x/len)`, because `el.mod` is `fmod`)"
- [`src/deck.ts`](src/deck.ts) lines 118–150: `buildDeckSignal` — the `position` node
  is defined at line 128; the wrap goes between that and the `el.table` calls at
  lines 130–131
- [`src/useDeck.ts`](src/useDeck.ts) line 71: `position` live state — pass its ref
  into the action payload when setting loop points
- Reference UI: `images/phase4-feature3.png` and `images/phase4-feature4.png`

---

## Sub-Task 4 — Waveform Markers

**Status:** `[ ] pending`

### Intent
Draw the cue point and loop region on the waveform canvas. The markers are cosmetic
overlays drawn on top of the blitted peak bitmap in the same `draw()` callback.
All marker positions must respect the current zoom window (`windowFor()`).

Four visual elements (matching the reference images):
- A **green vertical line** at the cue position, labelled `CUE` at the top
- A **yellow vertical line** at `loopIn`, labelled `IN` at the top
- A **yellow vertical line** at `loopOut`, labelled `OUT` at the top
- A **semi-transparent teal rectangle** between `loopIn` and `loopOut` when the loop
  is active

### Expected Outcomes
- `Waveform` accepts new optional props: `cueNorm`, `loopIn`, `loopOut`, `loopActive`
- The green CUE line and yellow IN/OUT lines are visible when their respective positions
  are set, respecting the current zoom window (invisible if scrolled off-screen)
- The teal loop fill is rendered when `loopActive` is true and both `loopIn` and
  `loopOut` are non-null
- Marker positions convert from normalized track position → canvas pixel using the same
  formula as the playhead: `((norm * total - start) / win) * cssW`
- Labels (`CUE`, `IN`, `OUT`) are drawn with a small font at the top of the canvas
- `DeckPanel.tsx` passes the new props from `deck.state` and `deck.position` to
  `<Waveform>`
- `App.tsx` does not need changes

### Todo List
1. Add optional props `cueNorm?: number | null`, `loopIn?: number | null`,
   `loopOut?: number | null`, `loopActive?: boolean` to the `Props` interface in
   `Waveform.tsx`
2. Add a helper `normToCanvasX(norm, total, start, win, cssW)` inside `Waveform.tsx`
   that converts a normalized track position to a canvas x-coordinate
3. In the `draw()` callback (after drawing the playhead), add a draw pass for each
   marker:
   - Loop fill: `ctx.fillStyle = 'rgba(76, 194, 255, 0.15)'` rect between `loopIn` and
     `loopOut` x positions, full canvas height
   - CUE line: `ctx.strokeStyle = '#4caf50'` (green), 2px, full height; label `CUE`
   - IN line: `ctx.strokeStyle = '#ffc107'` (yellow), 2px, full height; label `IN`
   - OUT line: same yellow, label `OUT`
4. Update `DeckPanel.tsx` to pass `cueNorm={deck.state.cueNorm}`,
   `loopIn={deck.state.loopIn}`, `loopOut={deck.state.loopOut}`,
   `loopActive={deck.state.loopActive}` to `<Waveform>`

### Relevant Context
- [`src/components/Waveform.tsx`](src/components/Waveform.tsx) lines 82–126: the
  `draw()` callback — playhead line starts at line 119; markers go after it
- [`src/components/Waveform.tsx`](src/components/Waveform.tsx) lines 72–80:
  `windowFor()` — provides `start` and `win` for coordinate conversion
- [`src/components/DeckPanel.tsx`](src/components/DeckPanel.tsx) line 63: the
  `<Waveform>` call — add the four new props here
- Reference UI: `images/phase4-feature4.png` — shows CUE (green), IN/OUT (yellow),
  loop region (teal fill)

---

## Notes for Implementation

- **Sub-task ordering matters:** Sub-tasks 1–3 each add fields to `DeckState`. Always
  update `deck.ts` (the state shape) first, then `useDeck.ts` (reducer + interface),
  then the UI component. Sub-task 4 is purely presentational and depends on the fields
  added in Sub-tasks 2 and 3.
- **No new files needed:** All changes are edits to existing files. The phase 4 layout
  stays within the current component structure.
- **CSS additions** go at the bottom of `index.css`. Button variants follow the existing
  `.btn` pattern.
- **The TEMPO knob** connects to an already-wired audio path — `buildDeckSignal` already
  multiplies `tempo` into the increment. Sub-task 1 is therefore almost entirely UI work.
- **Loop exit re-base:** The `TOGGLE_LOOP` reducer case needs a `currentPosition`
  payload so it can set `baseNorm`. Pass it from the `useDeck` hook using the live
  position ref (`positionRef.current`), mirroring the `playingRef` pattern already in
  `useDeck.ts`.

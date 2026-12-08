# Field games on screen Implementation Plan

**Goal:** An exhibition the user can watch with all 22 players in 2D, and then coach live by taking only the decisions.

**Spec:** `docs/superpowers/specs/2026-12-08-field-engine-design.md`

**Architecture:** The worker resolves the game with the field resolver and sends one track per snap beside the play-by-play. The match center draws the track of the latest snap on its own field drawing. Live coaching then turns `GameSim`'s loops into a generator that waits for a decision before each snap.

## Global Constraints

- `src/test/golden.test.ts` passes unchanged.
- Tracks are sampled at 30 Hz into typed arrays, under 5 MB a game.
- The UI never sees a rating and never imports `@fne/field`.
- All copy goes through `src/ui/copy.ts`, and styles use the tokens of `public/css/matchCenter.scss`.
- Exhibition games write nothing to a league.

## Review Focus

- A snap with a pre-snap penalty or a dropback fumble has no track, and the field must not show the previous snap as if it were this one.
- Fast forward and "to end of game" must not wait for animations.
- A kickoff, punt or kick shows today's field drawing.
- A user who picks the sampled engine sees exactly today's page.

## Tasks

- [ ] **1. Tracks.** `src/common/fieldTrack.ts` holds `FieldTrack` (`offense`, `defense` as player ids, `frames: Int16Array`), `FRAME_VALUES`, `trackFrame(track, i)` and `snapNumber(events, processed)`, which counts the `run`, `passComplete`, `passIncomplete`, `sack` and `interception` events. The worker's `fieldResolver/track.ts` exports `toTrack(outcome, sides): FieldTrack`. Tests: decoding returns the positions of every second recorded frame within 0.01 yards, and a whole game yields as many tracks as snap events and stays under 5 MB.
- [ ] **2. Engine choice in the worker.** `simExhibitionGame` takes `engine?: { playbooks: [OffenseScheme, OffenseScheme] }`, resolves on the field and sends `fieldTracks` with the live sim. Test: with an engine the update carries tracks, without one it does not.
- [ ] **3. The 2D view.** The field drawing animates the track of the latest snap, and playback waits for the animation at the chosen speed. Browser test: 22 players are drawn and they move.
- [ ] **4. Setup.** Exhibition setup offers "Sampled" or "Field" and, for field, each team's playbook, saved with the other settings.
- [ ] **5. Decisions in `GameSim`.** A generator stops before each snap of a called side with the situation and the suggested call, and accepts play type, personnel, play and coverage, fourth down, the try and timeouts. `run()` drains it without decisions. Test: golden unchanged, and a game answered with its own suggestions equals a drained one.
- [ ] **6. Live session.** The worker keeps the game, takes one decision at a time and returns the new events and tracks.
- [ ] **7. Play sheet.** The match page shows the sheet when the game waits, with the play clock.

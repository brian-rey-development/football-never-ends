# Coaching staff and front office

FNE should feel like working inside a front office, where the outcome of a Sunday comes from how several people with their own judgment interact. Today one head coach carries every coaching effect, so there is nobody to agree or disagree with. This work gives each franchise a head coach, an offensive coordinator and a defensive coordinator, later lets the user hold the head coach's seat instead of the GM's, and keeps the number of seats small because depth should come from the interactions and not from the amount of jobs to manage.

## Goals

- Every team has a head coach (HC), an offensive coordinator (OC) and a defensive coordinator (DC), each with skills (how well they do it) and tendencies (how they decide).
- The user plays as GM or as HC, and AI people hold every other seat.
- Each effect has one mechanism, a size with a stated reason and no effect in a neutral league.

Out of scope for now are college recruiting, playing as coordinator or scout, calling plays live, and hiring position or special teams coaches. Their work lives inside the three coaching seats.

## Stages

| Stage                 | What the user gets                                                                                                                           | Depends on |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1. Staff              | Three coaches per team who change how the team plays and develops                                                                            | nothing    |
| 2. Play as HC         | A head coach career, with an AI GM building the roster                                                                                       | 1          |
| 3. Staff dynamics     | Chemistry, scheme familiarity, autonomy, play-calling duties, player relationships, meetings with coordinators, adaptability and preparation | 1          |
| 4. Market and career  | Coaching carousel, reputation, contracts, coaching tree, aging and learning                                                                  | 2, 3       |
| 5. Rest of the office | Assistant GM and scouts as people                                                                                                            | 2          |

Only stage 1 is specified here. Each later stage gets its own design before any code.

## Stage 1. Staff

### What the engine can already express

`TeamScheme` in `packages/football/src/sim/types.ts` carries a pass lean, a fourth-down tendency and a defensive lean (blitz, front, two-high). Composites and position ovrs are scaled per team in `executive/coach/effects.ts`, development goes through `calcBaseChange`, and the depth chart reads a youth preference in `genDepth.ts`. `TeamGameSim.penaltyFactor` scales how often a team commits each foul, and `TeamScheme.gameManagement` moves fourth-down choices and early timeouts. Clock use takes no per-team input.

### Attributes

All attributes run from 0 to 1 with 0.5 as the norm, are drawn when the person is created and are never shown as numbers. An attribute is stored from the start and appears on screen only once it has an effect, so no screen shows a grade that changes nothing.

| Role | Skill                                                       | Effect in stage 1                                          |
| ---- | ----------------------------------------------------------- | ---------------------------------------------------------- |
| HC   | development                                                 | Development of RB, WR, TE, OL, K and P (step 1c)           |
| HC   | discipline                                                  | Rate of penalties the team commits (step 1b)               |
| HC   | talentEvaluation                                            | Accuracy of the depth chart order (step 1d)                |
| HC   | gameManagement                                              | Fourth-down spots and early timeouts (step 1e)             |
| HC   | offense, defense                                            | Kept, dormant until the HC can take play-calling (stage 3) |
| HC   | leadership, staffManagement, adaptability, preparation      | Stage 3                                                    |
| OC   | passingKnowledge                                            | Passing composites listed in step 1c (1c)                  |
| OC   | rushingKnowledge                                            | Rushing composites listed in step 1c (1c)                  |
| OC   | qbDevelopment                                               | Development of quarterbacks (1c)                           |
| OC   | playDesign, playCalling, personnelUtilization, adaptability | Stage 3                                                    |
| DC   | passRushKnowledge                                           | Pass rushing composite (1c)                                |
| DC   | coverageKnowledge                                           | Pass coverage composite (1c)                               |
| DC   | runDefenseKnowledge                                         | Run stopping and tackling composites (1c)                  |
| DC   | playerDevelopment                                           | Development of DL, LB, CB and S (1c)                       |
| DC   | playDesign, playCalling, personnelUtilization, adaptability | Stage 3                                                    |

| Role | Tendency                                           | Effect in stage 1                                                                             |
| ---- | -------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| HC   | aggressiveness                                     | Fourth-down choices, as today                                                                 |
| HC   | youth                                              | Veterans or young players at equal grades, as today                                           |
| HC   | errorTolerance, autonomy, orientation, flexibility | Stage 3                                                                                       |
| OC   | scheme                                             | Pass lean of the offense (1c)                                                                 |
| DC   | scheme, blitzRate                                  | Defensive call lean (1c), where blitzRate replaces the HC's aggressiveness in the blitz share |

Clock use (the seconds a team lets run between snaps), tempo, formations, depth of target, play-action, zone or man, disguises and personnel packages have no lever in the engine and wait for stage 3 or later.

Archetypes shift no mean of the HC's discipline or game management, whose sizes are fitted to the spread between NFL teams, while the coordinator archetypes keep their shifts and the small widening they add to the spread is accepted.

### Who owns the scheme

The OC owns the offensive scheme and the DC the defensive one. `staffContext` composes `scheme` from the two coordinators, so the GM knobs, rapport, training and game loading keep reading `staff.scheme` as they do now. The HC keeps a preferred scheme, and the following rules keep the three in step.

- A founded league and an upgraded save copy the HC's scheme into the HC's coordinators.
- A side whose coordinator is missing reads the HC's preference, so a team with a HC always has a scheme.
- Coordinators leave when the HC leaves, and the next HC brings two who share that HC's preference, which is how most NFL staffs change. A team with no HC therefore has no coordinators and no scheme, as today.
- The scheme meeting with the HC changes both the HC's preference and the OC's scheme.
- A coordinator past the retirement age can retire at the season review and is replaced by one who shares the HC's preference.

### Steps

Each step is written by a Sonnet agent and committed once its checks pass. An Opus agent reviews the whole of stage 1 against this document after the last step, and the fixes land before the stage counts as done. Each step ships the screen change for what it adds and updates `docs/owners-coaches.md`.

**1a. Coordinators exist.** New roles `oc` and `dc` in the `executives` store, their specs, archetypes and generation, and one of each on every active team including the user's. `CoachTraits` moves to version 2 with the new HC attributes. A version 1 coach is upgraded inside the reconcile in `executive/gm/ensureExecutives.ts`, beside `repairFounding`, by keeping the old values and drawing the new ones from a new `RandomPurpose` number. Coordinators number in an eid range of their own, past `COORDINATOR_EID_BASE` in `executive/kernel/eids.ts`, and are created after the owners and head coaches of the same pass. The Staff and Front offices screens show the coordinators with their schemes.

This step changes no game outcome. Traits and job reviews are keyed by eid, so a sequence shared with the coordinators would renumber every GM and coach hired later and change who gets fired, which is enough to move the golden of a neutral league because `pnpm golden` plays three seasons with season reviews on. `nextEid` therefore leaves coordinators out, so no later hire shifts and golden stays. The step also checks that `forTeam(tid)` and `coachGameEffects` are equal for every team before and after, on a founded league and on an upgraded save.

**1b. Discipline.** The HC's discipline sets `TeamGameSim.penaltyFactor` as `1 - PENALTY_SPREAD_PER_SD * spreads(discipline)` with `PENALTY_SPREAD_PER_SD = 0.05`. NFL teams differ by 6.7% of the league penalty rate per standard deviation net of luck (2015 to 2025), and the part that goes away when the head coach changes is 5.3%, since the persistent spread falls from 7.3% under the same coach to 5.0% under a new one, which in variance leaves 5.3% to the coach and rounds to the constant. The script that measures it lives in `analysis/calibration-football/`. The HC's discipline grade appears on the coach screens.

**1c. Effects move to the coordinators.** Unit composites, defensive lean, scheme tilt and group development read the coordinators, and the HC's offense and defense stop acting in the same change, so nothing stacks. Each composite keeps `COACH_SKILL_SCALE` per standard deviation of its owner's attribute.

| Composite                                                                                       | Owner                                     |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------- |
| passingAccuracy, passingDeep, passingVision, catching, gettingOpen, passBlocking, avoidingSacks | OC passingKnowledge                       |
| rushing, runBlocking                                                                            | OC rushingKnowledge                       |
| ballSecurity                                                                                    | Mean of the OC's two knowledge attributes |
| passRushing                                                                                     | DC passRushKnowledge                      |
| passCoverage                                                                                    | DC coverageKnowledge                      |
| runStopping, tackling                                                                           | DC runDefenseKnowledge                    |

Position ovrs use the mean of the side's knowledge attributes. Independent attributes would narrow the spread of that mean between teams, so the knowledge attributes of one coordinator are drawn around a shared value for the person. The step first checks how `effectBonus` reaches `calcBaseChange` for each player, since the development split depends on it. Coach grades and reputation drop `offense` and `defense`, which leaves the HC graded on development and discipline, with half of reputation still coming from the record. Coordinators join the Coaches list and the coach profile.

The neutral gates null every trait and cannot see this step, so it adds a test in which coordinators holding the old HC values reproduce the old `coachGameEffects` output exactly.

**1d. Talent evaluation.** A coach below the norm misjudges players when ordering the depth chart, and a coach at or above it orders them as today, because a perfect order cannot be improved. This effect therefore does not average zero across the league, which is the one exception to the acceptance rule. The error is a draw per player and season from a new `RandomPurpose` stream, added to the depth score only, scaled by how far the coach sits below 0.5. `TALENT_ERROR_OVR` is 2 rating points per standard deviation, set by hand so that only players within a few points of each other swap. It applies wherever the game orders a roster for the coach, the user's team included, and never to ratings, trades or contracts. The HC's talent evaluation grade appears on the coach screens.

**1e. Game management.** The HC's game management moves the two decisions where better can be defined and a spread between NFL teams can be measured, which are the fourth downs a team goes for and the timeouts it calls in the first and third quarters. Clock use waits until tempo exists, because the spread in team pace is mostly tempo and offense quality, and the late-game rules (kneels, two-point tries, onside kicks) stay the same for everybody, since a skill that only added mistakes to them would repeat the problem of 1d.

A fourth down is valued as the win probability of going minus that of the better kick, in points and clipped to 5 either way (`fourthDownValueGap` in `sim/fourthDownValue.ts`), and one standard deviation of the skill adds `FOURTH_DOWN_QUALITY_SLOPE` (0.153) to the go log-odds for each point above `FOURTH_DOWN_VALUE_CENTRE` (1.342). The centre is the NFL's own average value, so a good coach goes about as often as before and picks better spots, which keeps this skill apart from aggressiveness. The term stops after the third quarter, because the win model cannot see that the team ahead can kneel the clock out and, late in the game, it prefers a punt for a team that trails on fourth and long deep in its own end. In the first and third quarters each side's timeout rate is multiplied by `1 - EARLY_TIMEOUT_SPREAD * s` (0.298), where `s` counts standard deviations above the norm.

Both sizes are the spread between NFL team seasons from 2023 to 2025 with sampling noise removed, which `build-fourth-down-rates.ts` and `build-clock-fit.ts` generate. They are upper bounds, because they credit the whole spread to the head coach while a team's value barely carries over to the next season (r of -0.01 on fourth downs and 0.18 on timeouts). The effect is small. On NFL fourth downs one standard deviation changes about one call and two hundredths of a win per team season, and it changes about two timeouts.

### Acceptance for every step

- A neutral league plays exactly as before, so `pnpm golden` and `src/test/golden.test.ts` pass without `UPDATE_GOLDEN`.
- `pnpm gm-harness:neutrality` and the interception factor test in `src/test/engine/neutral.sim.test.ts` are already red on main, so each is judged by giving the same result as main, which means the same four fingerprints and the same factor. `EXPECTED` in `tools/gm-harness/neutralityParse.ts` stays as it is.
- Across the 32 teams of a drawn league, each new effect averages to zero.
- `pnpm lint` and `pnpm test:fast` pass, and nothing is exported that no code reads.
- Executive code draws only from seeded streams.

## Design system

`docs/design.md` is mandatory for every screen touched, together with `docs/ux-writing.md` and `docs/glossary.md`.

| Screen        | Archetype      | Change                                                                                                |
| ------------- | -------------- | ----------------------------------------------------------------------------------------------------- |
| Staff         | Overview       | Owner, HC, OC and DC, with how each coach decides and the owner shown only through goals and meetings |
| Coaches       | Explorer       | Coordinators join the list, filtered by role                                                          |
| Coach profile | Entity profile | Works for all three roles                                                                             |
| Front offices | Explorer       | One column with the HC, OC and DC                                                                     |

Skills show as one to five stars from the public estimate and tendencies show as words. Words live in `src/ui/copy.json`. A piece the system lacks goes into `@fne/ui` with a browser test and a `/design` entry, never into one screen. The decision sentence of each screen in `docs/screens.md` is updated, the theme stays as the tokens define it, and `pnpm shots` runs before and after each UI change.

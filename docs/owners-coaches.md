# Owners and head coaches

Owners and head coaches are records in the `executives` store beside the GMs, told apart by `role` (`"gm" | "owner" | "coach"`, types in `src/common/executiveTypes.ts`), so all three share one write queue, one set of tenures and memories, one export and the seeded attribute engine in `src/worker/core/executive/kernel/attributes/engine.ts`. Every active team, the user's included, has one owner and one head coach, except that the user's team has no head coach between `fireHeadCoach` and the next hire or the start of the regular season, when `ensureUserCoach` fills the job. Coaches without a team stay in the store as the hiring pool, and the head coaches of the strongest college programs, found by `coach/collegeSource.ts` when the college world is on, join that pool as candidates.

All code lives in `src/worker/core/executive/`, which code outside it reaches only through six entry points, `index.ts`, `gm/`, `owner/`, `coach/`, `meetings/` and `view/`, a rule that `.dependency-cruiser.cjs` enforces. `kernel/` holds the shared primitives (the attribute engine, specs, tenures, memories, the write queue in `executiveWrites.ts`, the staff context and the seeded streams in `rng.ts`), `staff/` decides which teams need an owner or a coach and generates owners, and `hooks/` holds the reactions to league events that the engine runs through `runHook`.

## Principles

- Performance is a constraint. Nothing new runs per player per play. Coach and owner effects are computed once per team per game day, per draft or free agency pass, or per season, and read through `loadStaffContext()` in `executive/kernel/staffContext.ts`, which reads the store once and is memoized by league, executive write version and trait mode until the next executive write.
- Neutral leagues stay neutral. `forTeam(tid)` on the staff context returns neutral owner and coach traits and no scheme unless the trait mode in `kernel/traitMode.ts` is `drawn`, so fingerprints taken with `PROFILE_TRAITS=neutral` must not move. Every effect must reduce to exactly the old behavior at neutral traits (0.5) and with `scheme` undefined. The other modes, `off` and `extreme`, exist for the harness and tests and are never stored.
- One mechanism per effect, sized from real data, with a named constant and a one-line reason for its size. No arbitrary modifiers, no duplicated state.
- Effects use existing hooks, which are `TeamGameSim.scheme` (pass lean, fourth down) and the composite scaling pattern of home advantage in the game engine, `calcBaseChange` in `src/worker/core/player/developSeason.ts`, the GM knobs in `executive/gm/knobs.ts` and the depth score in `src/worker/core/team/genDepth.ts`.
- Relationships show as words and remembered events, never as a visible score. Hidden numbers may drive them.
- Executive hooks and the code they run draw only from seeded streams, never from `Math.random`, which `eslint.config.js` enforces, because a hook that drew from the shared stream would change the league's results depending on whether the executives were consulted.

## Attributes

| Role  | Attributes (0 to 1, 0.5 the norm)                                                        | Archetypes                                                    |
| ----- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| GM    | winNow, pickValue, riskTolerance, capDiscipline, activity, endowment, candor, positional | unchanged                                                     |
| Owner | ambition, patience, frugality, involvement                                               | championChaser, businessman, steward, meddler, familyOwner    |
| Coach | development, offense, defense (skills), aggressiveness, youth (style)                    | offensiveMind, defensiveMind, teacher, motivator, gameManager |

Coach schemes are offense `westCoast | airRaid | spread | proStyle | powerRun`, each with a pass lean in `OFFENSE_PASS_LEAN`, and defense `fourThree | threeFour | nickel`. `SCHEME_DEMAND` says which position groups each scheme leans on. The specs live in `executive/kernel/ownerSpec.ts` and `executive/kernel/coachSpec.ts`.

The user never sees a coach's or owner's true attributes. Coach skills show as 1 to 5 stars with a league rank from a public estimate whose error shrinks with seasons as a head coach. Owner traits show only through what the owner does and says.

## Effects

Coach

- Game. `coachGameEffects`, applied in `src/worker/core/game/loadTeams.ts`, puts the scheme's pass lean into `scheme.passLean` and aggressiveness into `scheme.fourthDown` on the scale of the hidden team tendency. Offense and defense skill scale the offensive and defensive composites and position ovrs by about 1 percent per standard deviation, and the defensive scheme tilts pass rush, run stopping and coverage composites a little, summing to zero.
- Development. The coach's development skill adds to the budget coaching effect in `calcBaseChange`, and the team's training plan (focus and intensity, stored on the team) moves positive change toward the focus ratings and trades development against in-season injury rate. The user sets the plan on the Training screen, and AI teams get `aiPlan` in `newPhasePreseason.ts`.
- Depth chart. Youth breaks near ties toward younger or older players in `genDepth.ts`.
- Roster building. Scheme demand multiplies into the GM's positional lean in `owner/influence.ts`, weighted by the coach's rapport with the GM.

Owner

- AI GMs. Ambition pulls winNow and frugality pulls capDiscipline, both scaled by involvement (`owner/influence.ts`).
- Job security. Patience widens or narrows the GM's grace and firing threshold and ambition raises the bar (`owner/jobSecurity.ts`, `owner/patience.ts`), and `gm/seasonReview.ts` applies the result to AI GMs after each season.
- Budget. Frugality shifts an AI team's coaching and facilities budget levels by 8 of its 99 levels per standard deviation of frugality (`OWNER_BUDGET_SHIFT` and `FRUGAL_BUDGET_KEYS` in `src/worker/core/phase/newPhasePreseason.ts`).
- The user. At the start of each regular season `setUserObjectives` sets the owner's objectives (wins, playoff rounds, payroll) on `teamSeason.ownerObjectives`, and they are judged after the playoffs, where the results move the owner's mood and patience scales how far the mood can fall before the user is fired. A season with a playoff spot and every objective met is shielded (`shieldedBySeason`). The owner's letter names the objectives it judges.

## Meetings

The user can meet the team's owner, the team's head coach, or another team's GM. A meeting picks a topic, an approach (ask, or the riskier insist and press, plus topic-specific stances such as back publicly or take the blame) and sometimes a choice or a player. The answer comes from the person's hidden traits, the relationship, the phase and the team's record, and the outcome (agreed, agreed reluctantly, refused, refused and annoyed) is shown in words. Each meeting is stored as a `meeting` memory on the person, so the relationship drifts with what was asked and how, and the person remembers how often they were pushed this season. The UI shows the relationship as a word (Strained, Wary, Neutral, Warm, Trusting), never a number. Topics and approaches are typed in `src/common/meetingsTypes.ts` and specified in `executive/meetings/spec.ts`.

- Owner topics are budget, the contend or rebuild plan (stored on `teamSeason.ownerPlan`, where a rebuild lowers the win target by a fifth and drops the playoff objective, while contending always adds one), job security (`patience`) and the head coach's job (`coachJob`, keep or fire), where an owner who agrees to fire the coach fires him at once.
- Coach topics are training focus, playing time for a young player, offensive scheme and a vote of confidence.
- GM topics are trade talks, a past deal (`grievance`) and a player's availability, where the answer gives a stance on the player.

## Worker API

The handlers live in their own files and are bundled into `staffApi` in `src/worker/api/staff.ts`, which `src/worker/api/index.ts` assembles with the other domains.

- `holdMeeting(input)` and `meetingOptions(eid)` in `api/meetings.ts`
- `setTrainingPlan(plan)` in `api/training.ts`
- `fireHeadCoach()` and `hireHeadCoach(eid)` in `api/coachMarket.ts`
- `addTask`, `setTaskDone` and `deleteTask` in `api/office.ts`, which serve the Office screen
- `getGmStrategy(eid)` from `src/worker/views/gmStrategy.ts`, which the GM profile loads on demand

Meeting history has no handler of its own, since the staff, coach and GM views load it through `meetingsWith` from the executive `view/` entry.

## Screens

- Staff (`/l/:lid/staff`, Football operations) shows the owner and head coach side by side, the owner's objectives for this season with the agreed plan, a Meet button on each, fire beside the head coach, and the meeting history of both.
- Training (`/l/:lid/training`, Football operations) holds the focus and intensity controls with their effects, the coach's development grade and suggested plan, and last camp's average ovr by position group before and after.
- Office (`/l/:lid/office`) shows the owner's goals for this season with the figures they are measured by, beside the user's tasks.
- GM profile (`/l/:lid/gm/:eid`) lists the meetings with that GM in its Relationship tab, above the shared deal history.
- Coaches (`/l/:lid/coaches`, League menu) lists every head coach with record and grades, and the available coaches.
- Coach profile (`/l/:lid/coach/:eid`) has a header with the portrait in team apparel, career table, record chart, schemes, grades, and a career timeline that includes college stints.
- Front offices (`/l/:lid/front_offices`, League menu) lists every team's GM with Owner and Head coach columns.

All copy lives in `src/ui/copy.json`, and the rules are in `docs/ux-writing.md`.

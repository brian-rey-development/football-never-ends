# Owners and coaches

Owners, head coaches and coordinators are records in the `executives` store beside the GMs, told apart by `role` (`"gm" | "owner" | "coach" | "oc" | "dc"`, types in `src/common/executiveTypes.ts`), so all of them share one write queue, one set of tenures and memories, one export and the seeded attribute engine in `src/worker/core/executive/kernel/attributes/engine.ts`. Every active team, the user's included, has one owner, one head coach (`"coach"`), one offensive coordinator and one defensive coordinator, except that the user's team has no coaches between `fireHeadCoach` and the next hire or the start of the regular season, when `ensureUserCoach` fills the job. Head coaches without a team stay in the store as the hiring pool, and the head coaches of the strongest college programs, found by `coach/collegeSource.ts` when the college world is on, join that pool as candidates. Coordinators have no pool, so one who leaves keeps the record of the job and is never hired again.

## Coordinators and schemes

The offensive coordinator owns the offensive scheme and the defensive coordinator the defensive one, and `loadStaffContext` composes `scheme` from the two, while the head coach keeps a preferred scheme of the same shape. `planCoordinators` in `staff/plan.ts` and `reconcileCoordinators` in `coach/reconcileStaff.ts` keep the three in step by recording on each coordinator's tenure the head coach they came with (`hcEid`).

- A founded league and an upgraded save give each head coach two coordinators on that coach's schemes. A founded league's pair has been in the job since the coach arrived, while an upgraded save's pair starts at the upgrade, so it claims no record or sharper grades from seasons the save never saw it work.
- Coordinators number in a range of their own (`COORDINATOR_EID_BASE` in `kernel/eids.ts`), created after the owners and head coaches of the same pass, because a person's seeded streams are keyed by eid and a shared sequence would renumber every later GM and coach.
- Coordinators leave when the head coach does, whether through the season review, `fireHeadCoach` (which the owner meeting also calls) or a team leaving the league, and the next head coach brings a new pair. A team with no head coach has no coordinators and no scheme, while a team with a head coach and a missing coordinator plays that side on the head coach's preferred scheme.
- The scheme meeting with the head coach changes the coach's preferred offense and the offensive coordinator's scheme.
- A coordinator aged 62 or more can retire at the season review with the head coach's chance (`coachRetireChance`), the user's coordinators included since the user does not hire them, and the replacement takes the head coach's scheme.

A head coach saved before the coordinators existed (`CoachTraits` version 1) is upgraded by `staff/upgrade.ts` inside the reconcile, which keeps the five old values and draws the others from the `coachExtraTraits` stream, the same stream a new coach uses.

All code lives in `src/worker/core/executive/`, which code outside it reaches only through six entry points, `index.ts`, `gm/`, `owner/`, `coach/`, `meetings/` and `view/`, a rule that `.dependency-cruiser.cjs` enforces. `kernel/` holds the shared primitives (the attribute engine, specs, tenures, memories, the write queue in `executiveWrites.ts`, the staff context and the seeded streams in `rng.ts`), `staff/` decides which teams need an owner or a coach and generates owners, and `hooks/` holds the reactions to league events that the engine runs through `runHook`.

## Principles

- Performance is a constraint. Nothing new runs per player per play. Coach and owner effects are computed once per team per game day, per draft or free agency pass, or per season, and read through `loadStaffContext()` in `executive/kernel/staffContext.ts`, which reads the store once and is memoized by league, executive write version and trait mode until the next executive write.
- Neutral leagues stay neutral. `forTeam(tid)` on the staff context returns neutral owner and coach traits and no scheme unless the trait mode in `kernel/traitMode.ts` is `drawn`, so fingerprints taken with `PROFILE_TRAITS=neutral` must not move. Every effect must reduce to exactly the old behavior at neutral traits (0.5) and with `scheme` undefined. The other modes, `off` and `extreme`, exist for the harness and tests and are never stored.
- One mechanism per effect, sized from real data, with a named constant and a one-line reason for its size. No arbitrary modifiers, no duplicated state.
- Effects use existing hooks, which are `TeamGameSim.scheme` (pass lean, fourth down) and the composite scaling pattern of home advantage in the game engine, `calcBaseChange` in `src/worker/core/player/developSeason.ts`, the GM knobs in `executive/gm/knobs.ts` and the depth score in `src/worker/core/team/genDepth.ts`.
- Relationships show as words and remembered events, never as a visible score. Hidden numbers may drive them.
- Executive hooks and the code they run draw only from seeded streams, never from `Math.random`, which `eslint.config.js` enforces, because a hook that drew from the shared stream would change the league's results depending on whether the executives were consulted.

## Attributes

| Role  | Attributes (0 to 1, 0.5 the norm)                                                                                                                                     | Archetypes                                                    |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| GM    | winNow, pickValue, riskTolerance, capDiscipline, activity, endowment, candor, positional                                                                              | unchanged                                                     |
| Owner | ambition, patience, frugality, involvement                                                                                                                            | championChaser, businessman, steward, meddler, familyOwner    |
| Coach | development, discipline, talentEvaluation, gameManagement (skills), aggressiveness, youth (style), offense, defense (dormant)                                         | offensiveMind, defensiveMind, teacher, motivator, gameManager |
| OC    | passingKnowledge, rushingKnowledge, qbDevelopment, playDesign, playCalling, personnelUtilization, adaptability                                                        | passArchitect, runDesigner, quarterbackTutor, playCaller      |
| DC    | passRushKnowledge, coverageKnowledge, runDefenseKnowledge, playerDevelopment, playDesign, playCalling, personnelUtilization, adaptability (skills), blitzRate (style) | pressureCaller, coverageTechnician, frontBuilder, teacher     |

A head coach also carries offense and defense, which stopped acting when the coordinators took over the units, plus leadership, staffManagement, adaptability and preparation (skills) and errorTolerance, autonomy, orientation and flexibility (style). These, and the playDesign, playCalling, personnelUtilization and adaptability of both coordinators, are drawn and stored but act on nothing yet and appear on no screen; `docs/coaching-staff.md` says which step gives each one its effect. The knowledge attributes of one coordinator are drawn around a value shared by that person (`KNOWLEDGE_CORRELATION`), so their mean still varies between people about as much as one attribute.

Coach schemes are offense `westCoast | airRaid | spread | proStyle | powerRun`, each with a pass lean in `OFFENSE_PASS_LEAN`, and defense `fourThree | threeFour | nickel`. `SCHEME_DEMAND` says which position groups each scheme leans on. The specs live in `executive/kernel/ownerSpec.ts`, `executive/kernel/coachSpec.ts` and `executive/kernel/coordinatorSpec.ts`.

The user never sees a coach's or owner's true attributes. Coach skills show as 1 to 5 stars with a rank among the people of the same role, from a public estimate whose error shrinks with each season coached, and the graded skills of each role are listed once in `src/common/staffSkills.ts`. Tendencies show as words from the same estimate, the head coach's on fourth downs and playing time and the defensive coordinator's on the blitz. Owner traits show only through what the owner does and says.

## Effects

Coach

- Game. `coachGameEffects`, applied in `src/worker/core/game/loadTeams.ts`, puts the scheme's pass lean into `scheme.passLean`, the head coach's aggressiveness into `scheme.fourthDown` on the scale of the hidden team tendency and the defensive coordinator's blitzRate into the blitz share of the defensive lean. Each unit composite scales by about 1 percent per standard deviation of the coordinator attribute that owns it (`OFFENSE_OWNERS` and `DEFENSE_OWNERS`, with ballSecurity on the mean of passing and rushing knowledge), position ovrs use the mean of the side's knowledge attributes, and the defensive scheme tilts pass rush, run stopping and coverage a little, summing to zero. A missing coordinator leaves that side as rated.
- Penalties. `penaltyFactor`, applied in `loadTeams.ts` to `TeamGameSim.penaltyFactor`, makes a team commit 5 percent fewer of every foul per standard deviation of the head coach's discipline above the norm (`PENALTY_SPREAD_PER_SD`), the part of the NFL spread between teams that goes away with a new head coach (5.3 percent, rounded), as `analysis/calibration-football/check-penalty-spread.ts` measures it. A neutral league and a team without a head coach carry no factor.
- Game management. `coachGameEffects` puts the head coach's gameManagement into `scheme.gameManagement`, counted in standard deviations from 0.5. In the first three quarters a good coach leans toward the fourth downs where going is worth more than usual and away from the rest, so he goes about as often and picks better spots (`FOURTH_DOWN_QUALITY_SLOPE` and `FOURTH_DOWN_VALUE_CENTRE`), and in the first and third quarters he calls about 30 percent fewer timeouts per standard deviation (`EARLY_TIMEOUT_SPREAD`), which keeps them for the end of the half. Both sizes are the whole spread between NFL team seasons net of chance, so they are upper bounds. A neutral league and a team without a head coach skip both.
- Development. A skill adds to the budget coaching effect in `calcBaseChange`, and which skill depends on the player's position (`teamDevelopment` in `coach/training.ts`), since quarterbacks learn from the offensive coordinator (qbDevelopment), DL, LB, CB and S from the defensive coordinator (playerDevelopment) and everyone else from the head coach (development). The team's training plan (focus and intensity, stored on the team) moves positive change toward the focus ratings and trades development against in-season injury rate. The user sets the plan on the Training screen, and AI teams get `aiPlan` in `newPhasePreseason.ts`.
- Depth chart. Youth breaks near ties toward younger or older players in `genDepth.ts`.
- Talent evaluation. A head coach below 0.5 misjudges players when the game orders a roster, the user's team included. `talentErrorOf` in `coach/talent.ts` draws one error per coach, player and season from the `talentEvaluation` stream and `genDepth.ts` adds it to the depth score only, so ratings, trades and contracts never see it. Its standard deviation is 2 rating points (`TALENT_ERROR_OVR`) for each standard deviation the coach sits below 0.5, set by hand so that only players within a few points of each other swap. A coach at 0.5 or better, a neutral or off league and a team with no head coach order as before. A perfect order cannot be improved, so this is the one effect that does not average zero across the league.
- Hiring. Teams rank available head coaches by reputation (`coach/reputation.ts`), which in a drawn league is half the graded skills (development, discipline, talent evaluation and game management) and half the record. A league without coach traits keeps rating development, offense and defense at a 60 percent share, because hiring runs in every league and a change there would change who gets hired in a neutral one, which `pnpm golden` plays.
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

- Staff (`/l/:lid/staff`, Football operations) shows the owner, the head coach and both coordinators, each coach with grades, tendencies and a link to the profile, the owner's objectives for this season with the agreed plan, a Meet button on the owner and head coach, fire beside the head coach, and the meeting history of both.
- Training (`/l/:lid/training`, Football operations) holds the focus and intensity controls with their effects, the development grade of whoever develops quarterbacks, defenders and the other players, the head coach's suggested plan, and last camp's average ovr by position group before and after.
- Office (`/l/:lid/office`) shows the owner's goals for this season with the figures they are measured by, beside the user's tasks.
- GM profile (`/l/:lid/gm/:eid`) lists the meetings with that GM in its Relationship tab, above the shared deal history.
- Coaches (`/l/:lid/coaches`, League menu) lists every team's head coach, offensive coordinator or defensive coordinator, picked by a role filter, with schemes and grades (and the record of a head coach), and the available head coaches.
- Coach profile (`/l/:lid/coach/:eid`) serves head coaches and coordinators, with a header with the portrait in team apparel, career table, record chart, the schemes and tendencies of the role, its grades, and college stints for a head coach.
- Front offices (`/l/:lid/front_offices`, League menu) lists every team's GM with the owner under the team and a Coaching staff column, the head coach over both coordinators and their schemes.

All copy lives in `src/ui/copy.json`, and the rules are in `docs/ux-writing.md`.

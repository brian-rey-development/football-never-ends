import { recordValuedPlay } from "./advancedCredit.ts";
import { doTimeout, drawRunoff } from "./clock.ts";
import type { GameRules, GameSimHost } from "./host.ts";
import { probComplete, probInt, probSack, probScramble } from "./pass.ts";
import { checkPenalties } from "./penaltyCall.ts";
import { getTalentPassOdds } from "./playCalling.ts";
import { probMadeFieldGoal } from "./specialTeams/fieldGoal.ts";
import { probFumble } from "./turnovers.ts";

// Sometimes the ball carrier forgets to go down and scores anyway
const FORGET_TO_GO_DOWN = 0.1;

// The engine's own rules, each bound to the game it plays
export const defaultRules = (sim: GameSimHost): GameRules => ({
	probFumble: (p) => probFumble(sim, p),
	probSack: (qb) => probSack(sim, qb),
	probInt: (qb, defender, airYds, state) =>
		probInt(sim, qb, defender, airYds, state),
	probComplete: (qb, target, defender, airYds, state) =>
		probComplete(sim, qb, target, defender, airYds, state),
	probScramble: (qb) => probScramble(sim, qb),
	probMadeFieldGoal: (kicker, scrimmage, accuracyFactor) =>
		probMadeFieldGoal(sim, kicker, scrimmage, accuracyFactor),
	probForgetToGoDown: () => FORGET_TO_GO_DOWN,
	getTalentPassOdds: () => getTalentPassOdds(sim),
	checkPenalties: (playType, context) => checkPenalties(sim, playType, context),
	doTimeout: (t, call) => doTimeout(sim, t, call),
	drawRunoff: (playType, hurry, keeper, chase) =>
		drawRunoff(sim, playType, hurry, keeper, chase),
	recordValuedPlay: (play) => recordValuedPlay(sim, play),
});

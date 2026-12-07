import {
	DROPBACK_FUMBLE_CHANCE,
	SACK_NFL_SCALE,
	SCRAMBLE_CAP,
	SCRAMBLE_ONSET,
	SCRAMBLE_TAU,
} from "./dropbackRates.ts";
import { DEFENSE_FIT } from "../generated/defenseFit.ts";
import { PLAY_FIT } from "../generated/playFit.ts";
import {
	BLITZ_SACK_FACTOR,
	BLITZ_SHARE,
	BLITZ_YAC_SHIFT,
	TWO_HIGH_AIR_SHIFT,
	TWO_HIGH_SHARE,
} from "./defensiveCall.ts";
import { FRONT_THRESHOLD } from "./defenseFront.ts";
import { GO_DOWN_PAST_FIRST_DOWN } from "./game/goDown.ts";
import { SACK_SECONDS } from "./game/pass.ts";
import { DEEP_RETURN_FOUL_SHIFT } from "./game/penaltyCall.ts";
import { WEAK_LEG, WEAK_LEG_MAX_PENALTY } from "./game/specialTeams/kickoff.ts";
import {
	PIN_SPOT,
	POWER_BASELINE,
	POWER_YARDS,
} from "./game/specialTeams/punt.ts";
import {
	AIR_BASELINE_SHIFT,
	AIR_SHIFT,
	COMPLETION_BASELINE,
	COMPLETION_SPREAD_SCALE,
	COMPLETION_WEIGHTS,
	DEEP_ARM_SHORT_SHARE,
	DEEP_THROW_FULL,
	DEEP_THROW_OFFSET,
	DEEP_THROW_START,
	INTERCEPTION_WEIGHTS,
	MAX_PROB,
	MIN_PROB,
	NEUTRAL,
	MATCHUP_FACTOR_RANGE,
	MAX_INT_PROB,
	MAX_SACK_PROB,
	SACK_PROTECTION_WEIGHT,
	YAC_BASELINE_SHIFT,
	YAC_SHIFT,
} from "./passModel.ts";
import {
	BASELINE_SKILL,
	BLOCKING_WEIGHT,
	BREAKAWAY_SENSITIVITY,
	GOAL_LINE_SHIFT,
	RUNNER_WEIGHT,
	RUN_NEUTRAL,
	STUFF_SENSITIVITY,
	WITHIN_CLASS_SHIFT,
} from "./runModel.ts";

type Method = "fitted" | "hand-tuned" | "measured" | "original";

export type TunedConstant = {
	name: string;
	value: unknown;
	method: Method;
	target: string;
	how: string;
};

const BENCH = "pnpm bench --full, 2000 games";

export const TUNING: readonly TunedConstant[] = [
	{
		name: "NEUTRAL (passModel.ts)",
		value: NEUTRAL,
		method: "measured",
		target: "Every rating term reads as zero for an average league player",
		how: "Mean of the composite ratings the pass model sees, weighted by attempt, over six seeded leagues of 120 games. neutral.test.ts recomputes them and fails when they drift by more than 0.015. The baseline offsets below were re-tuned on the bench after the re-centering.",
	},
	{
		name: "RUN_NEUTRAL (runModel.ts)",
		value: RUN_NEUTRAL,
		method: "measured",
		target: "Run skill reads as the baseline for an average carry",
		how: "Mean runner rushing composite and mean blocking over run-stopping ratio per designed carry, recomputed by neutral.test.ts.",
	},
	{
		name: "AIR_SHIFT",
		value: AIR_SHIFT,
		method: "hand-tuned",
		target:
			"Air yards per attempt by QB deep rating (yds_per_attempt, rating link)",
		how: `Logit shift of the air yards quantile per unit of rating. Set by hand and checked with the QB yards per attempt vs QB ovr link in ${BENCH}, no fitting script.`,
	},
	{
		name: "AIR_BASELINE_SHIFT",
		value: AIR_BASELINE_SHIFT,
		method: "hand-tuned",
		target: "yds_per_attempt, yds_per_completion, explosive_pass_rate",
		how: "Offset set by hand so the league average air yards stays near the nflverse mean once the rating terms are added.",
	},
	{
		name: "COMPLETION_WEIGHTS",
		value: COMPLETION_WEIGHTS,
		method: "hand-tuned",
		target:
			"comp_pct_all and QB completion % vs QB ovr, receiver catch rate vs ovr",
		how: "Logit weight of each rating, set by hand and checked against the rating links and the per-player completion spread in the bench, no fitting script. Coverage and protection were raised from 0.5 and 0.7 so the secondary and the two lines deliver the margin their team rating weights credit them with, measured by src/test/harness/ratingToPoints.test.ts. The completion odds scale as coverage^-1.4, where coverage is the mean of the defender's and the team's pass coverage over their neutral value, and as the line ratio^1.2, where the line ratio is pass blocking over pass rushing over its neutral value.",
	},
	{
		name: "SACK_PROTECTION_WEIGHT, INTERCEPTION_WEIGHTS, MATCHUP_FACTOR_RANGE, MAX_SACK_PROB, MAX_INT_PROB",
		value: {
			SACK_PROTECTION_WEIGHT,
			INTERCEPTION_WEIGHTS,
			MATCHUP_FACTOR_RANGE,
			MAX_SACK_PROB,
			MAX_INT_PROB,
		},
		method: "hand-tuned",
		target:
			"Margin delivered per team rating point of OL, DL and DB, with sack_rate and int_rate unchanged",
		how: "Powers of protection and team coverage over their NEUTRAL values that multiply the original sack and interception formulas. Set by hand with the group shifts of src/test/harness/ratingToPoints.test.ts so each group delivers about its weight in team/ovr.ts. Together with the original formulas the effective exponents are, for the line ratio, -1.75 on the interception chance (-1 from pass rushing over pass blocking and -0.75 here) and about -1.25 on pass blocking and +1.75 on pass rushing in the sack chance (about -0.5 and +1 from the original formula, -0.75 and +0.75 here), and for team pass coverage about +1.95 on the interception chance (about 0.15 from the original formula and 1.8 here). Each factor is held to MATCHUP_FACTOR_RANGE [0.5, 2] and the chances to MAX_SACK_PROB and MAX_INT_PROB (0.5), so an extreme roster cannot multiply a chance by thousands. neutral.test.ts checks that the factors average one over the dropbacks and passes they apply to.",
	},
	{
		name: "COMPLETION_BASELINE, COMPLETION_SPREAD_SCALE",
		value: { COMPLETION_BASELINE, COMPLETION_SPREAD_SCALE },
		method: "measured",
		target:
			"comp_pct_all and the completion rate at every depth, late_pass_outside_state_comp_pct",
		how: "The NFL completion curve is an average over passers, receivers and coverages, and the game's rating terms spread its passes around the curve the same way, which flattened it and pulled it 2 to 4 points under the NFL at every depth. analysis/calibration-football/check-completion-spread.ts plays the full bench and fits a logistic regression of the open field passes outside the last two minutes on the NFL log-odds, which gives the mean (-0.045) and the spread (1.056) of the rating terms. The NFL log-odds are stretched by the spread and the baseline removes the mean, so the average over the game's own passes is the NFL curve. The first measurement, on the old -0.015 baseline, gave 0.035 and 1.07, and a second one with those in place gave 0.045 and 1.056, inside its standard error of about 0.01, so the second is used and the loop stops there.",
	},
	{
		name: "DEEP_THROW_OFFSET, DEEP_ARM_SHORT_SHARE, DEEP_THROW_START, DEEP_THROW_FULL",
		value: {
			DEEP_THROW_OFFSET,
			DEEP_ARM_SHORT_SHARE,
			DEEP_THROW_START,
			DEEP_THROW_FULL,
		},
		method: "hand-tuned",
		target: "comp_pct_10_19, comp_pct_20p",
		how: "Strong deep arms also throw deeper, so the offset removes the double count against the NFL curve. The deep share ramps between the start and full depth. Set by hand.",
	},
	{
		name: "MIN_PROB, MAX_PROB",
		value: { MIN_PROB, MAX_PROB },
		method: "hand-tuned",
		target: "No bench metric, guards the logit against certainty",
		how: "Bounds on the completion probability so extreme ratings never give a sure catch or a sure drop.",
	},
	{
		name: "YAC_SHIFT, YAC_BASELINE_SHIFT",
		value: { YAC_SHIFT, YAC_BASELINE_SHIFT },
		method: "hand-tuned",
		target: "yds_per_completion, explosive_pass_rate",
		how: "Logit shift of the yards after catch quantile per unit of receiver speed and rushing, plus an offset, both set by hand against the league mean in the bench.",
	},
	{
		name: "BASELINE_SKILL, BLOCKING_WEIGHT, RUNNER_WEIGHT",
		value: { BASELINE_SKILL, BLOCKING_WEIGHT, RUNNER_WEIGHT },
		method: "hand-tuned",
		target: "yds_per_carry, RB yards per carry vs rushing composite",
		how: "Run skill is the baseline plus the weighted log of blocking over run defense and the runner's rushing. The baseline is set by hand so yards per carry meets nflverse once the game truncates carries at the field end. The blocking weight was raised from 1 to 1.75, so run skill moves 1.75 log-odds per log unit of the run blocking over run stopping ratio, to have the two lines deliver the margin their team rating weights credit them with. The open-field tables exclude snaps inside the 20, which have their own.",
	},
	{
		name: "STUFF_SENSITIVITY, BREAKAWAY_SENSITIVITY, WITHIN_CLASS_SHIFT, GOAL_LINE_SHIFT",
		value: {
			STUFF_SENSITIVITY,
			BREAKAWAY_SENSITIVITY,
			WITHIN_CLASS_SHIFT,
			GOAL_LINE_SHIFT,
		},
		method: "hand-tuned",
		target:
			"carry_share_le0, carry_share_20p, explosive_run_rate, redzone_td_rate",
		how: "How strongly run skill moves the stuffed and breakaway shares and the draw inside each class. Set by hand, no fitting script.",
	},
	{
		name: "SCRAMBLE_CAP, SCRAMBLE_TAU, SCRAMBLE_ONSET",
		value: { SCRAMBLE_CAP, SCRAMBLE_TAU, SCRAMBLE_ONSET },
		method: "fitted",
		target: "scramble_rate and the per-QB spread qb_scramble_rate",
		how: "Saturating curve of QB ovrs.RB fitted to the nflverse per-QB distribution of 200+ dropback QBs (mean 5.2%, SD 3.0, most mobile 15.7%) over the 0 to 49 ovrs.RB range of generated QBs.",
	},
	{
		name: "SACK_NFL_SCALE",
		value: SACK_NFL_SCALE,
		method: "fitted",
		target: "sack_rate, sack_or_aborted_rate",
		how: "Multiplier on the original sack formula. The original gave 7.2% of dropbacks against 5.8% in nflverse. Setting sackFactor to 1 now means the NFL rate.",
	},
	{
		name: "DROPBACK_FUMBLE_CHANCE",
		value: DROPBACK_FUMBLE_CHANCE,
		method: "fitted",
		target: "aborted_rate",
		how: "Chance a dropback is checked for a QB fumble before the throw. The original 0.75 gave 1.1% aborted dropbacks against 0.8% in nflverse. Setting fumbleFactor to 1 now means the NFL rate.",
	},
	{
		name: "PLAY_FIT sack, scramble and punt yards (playFit.ts)",
		value: {
			sacks: PLAY_FIT.sackYards.n,
			scrambles: PLAY_FIT.scrambleYards.n,
			punts: PLAY_FIT.puntDistance.n,
		},
		method: "fitted",
		target: "sack_rate yardage, explosive scrambles and net punting",
		how: "Quantile tables of nflverse 2023-2025 sack yards, open field scramble yards and gross punt distance from the own 40 or deeper, written by build-play-fit.ts. They replace a uniform -1 to -12 for a sack, a truncated normal with a 1% chance of 0 to 109 more yards for a scramble, and a normal of mean 50 and spread 8 for a punt. A scramble is moved by the blocking matchup of the run model, a punt by the punter's power below.",
	},
	{
		name: "PLAY_FIT kickoff (playFit.ts)",
		value: {
			touchbackRate: PLAY_FIT.kickoff.touchbackRate,
			onsideRecoveryRate: PLAY_FIT.kickoff.onside.recoveryRate,
		},
		method: "fitted",
		target: "Touchback share and landing spot of kickoffs, onside recoveries",
		how: "The 2025 season alone, whose touchback to the 35 is the game's default: the touchback share, the landing spot of the rest counted from the receiving goal line, and the onside landing spot, recovery rate, return and seconds over 2023-2025. A free kick after a safety lands 15 yards shorter, because it comes from the 20.",
	},
	{
		name: "PLAY_FIT returns (playFit.ts)",
		value: {
			kickoff: PLAY_FIT.returns.kickoff.n,
			punt: PLAY_FIT.returns.punt.n,
			interception: PLAY_FIT.returns.interception.n,
			fumbleLost: PLAY_FIT.returns.fumbleLost.n,
		},
		method: "fitted",
		target: "Return yards and return touchdowns of every kind",
		how: "One model for every return: the nflverse yards of that kind, with a punt's fair catch, downed ball or ball out of bounds counted as a return of no yards because the game returns every punt that is not a touchback. A kick or punt returner moves the draw by the same open field shift as yards after the catch (YAC_SHIFT), a defender returning a turnover draws the NFL table as it is. They replace three truncated normals each with a breakaway chance of 0 to 109 uniform yards.",
	},
	{
		name: "PLAY_FIT fumbleLostRate (playFit.ts)",
		value: PLAY_FIT.fumbleLostRate,
		method: "fitted",
		target: "Fumbles lost by context",
		how: "Share of nflverse fumbles the defense recovered, by what the ball carrier was doing: a dropback (sacks and aborted snaps), a catch, a run or a return. It replaces a coin flip for every fumble.",
	},
	{
		name: "PLAY_FIT seconds (playFit.ts)",
		value: {
			puntPerReturnYard: PLAY_FIT.seconds.punt.perReturnYard,
			kickoffPerReturnYard: PLAY_FIT.seconds.kickoffReturn.perReturnYard,
		},
		method: "fitted",
		target:
			"Game clock used by punts, kickoff returns, field goals and onside kicks",
		how: "The clock stops after a kick changes possession, so the nflverse seconds between a kick and the next snap of the quarter are the kick's own. Punts and kickoff returns are fitted by least squares as a base table plus seconds per yard returned, field goals and onside kicks as a table. They replace uniform draws of 5 to 9, 4 to 6 and 2 to 5 seconds and 8 yards a second of return.",
	},
	{
		name: "DEFENSE_FIT (defenseFit.ts)",
		value: DEFENSE_FIT,
		method: "fitted",
		target:
			"Sack rate per dropback and open field run classes by down and distance",
		how: "build-defense-fit.ts counts nflverse 2023-2025 dropbacks and open field carries in six classes of down and distance (defenseClasses.ts). sackRatio is the class's sack rate over the overall one, from 0.75 on first down to 1.61 on third and seven or more, and the defense's call carries it, so a sack is as likely as in the NFL in each class while SACK_NFL_SCALE keeps the overall rate. frontSpread (0.245) is how much run skill a light front adds to a carry and a heavy one takes away, and frontCenter is the center of each class's ordered choice of fronts (defenseFront.ts). They are fitted together by maximum likelihood of the class's stuffed, normal and breakaway carries under runClassShares, measured from the skill that fits every carry with no front: the spread is the one that does best over all six classes with each class's center at its own best. A wider spread reaches third and short (23.9 percent stuffed) and third and long (18.1 percent breakaways), and it also spreads first and second down carries into both ends, which the NFL does not show, so the fit settles at 0.245. Third and short then takes a heavy front on every snap (center -8, the edge of the search) and still stuffs 21.6 percent against 23.9, and third and seven or more mostly a light one, 16.2 percent breakaways against 18.1. The run model's own shape is what stops it, since one skill cannot lower both the stuffed and the breakaway share that first down shows",
	},
	{
		name: "BLITZ_SHARE, BLITZ_SACK_FACTOR, BLITZ_YAC_SHIFT (defensiveCall.ts)",
		value: { BLITZ_SHARE, BLITZ_SACK_FACTOR, BLITZ_YAC_SHIFT },
		method: "hand-tuned",
		target:
			"Blitz share, sacks and yards after the catch against the blitz, and how far a coordinator's scheme moves them",
		how: "nflverse play-by-play has no blitz or count of pass rushers; those fields are in the participation and FTN charting files, which the calibration cache does not hold. So the league blitz share (27 percent), the extra sacks of a blitzed dropback (30 percent) and the log-odds shift of the yards after a catch against one (+0.2) are set by hand from public charting summaries. They change no league rate, because the sack factor is divided by the league mix's mean and the other dropbacks take the opposite yards shift, so they only spread the calls and let a scheme move its own rates. DEFENSE_CALL_LEAN in src/worker/core/executive/kernel/coachSpec.ts, the log-odds each scheme adds to a blitz, a lighter front and a two-high shell, and BLITZ_LEAN_PER_AGGRESSIVENESS in coach/effects.ts (+0.2 per standard deviation) are set by hand for the same reason.",
	},
	{
		name: "TWO_HIGH_SHARE, TWO_HIGH_AIR_SHIFT (defensiveCall.ts)",
		value: { TWO_HIGH_SHARE, TWO_HIGH_AIR_SHIFT },
		method: "hand-tuned",
		target: "Air yards against a two-high shell and a one-high shell",
		how: "nflverse play-by-play records no coverage shell, so half of the snaps get two deep safeties and the air yards quantile moves by -0.2 in log-odds against them, set by hand. A one-high shell takes the opposite shift, so the fitted air yards tables stay the league's.",
	},
	{
		name: "FRONT_THRESHOLD (defenseFront.ts)",
		value: { FRONT_THRESHOLD },
		method: "hand-tuned",
		target:
			"How often the defense plays a base front against a heavy or a light one",
		how: "nflverse play-by-play has no count of defenders in the box, so the cut of the ordered choice between a heavy, a base and a light front is set by hand at one unit of the logistic latent either side of the class's center, which gives a base front on 46 percent of snaps at a center of zero. The spread and the centers are fitted against it (DEFENSE_FIT).",
	},
	{
		name: "SACK_SECONDS (pass.ts)",
		value: SACK_SECONDS,
		method: "original",
		target: "Game clock of a sack",
		how: "The clock runs on after a sack, so nflverse holds no time for the play itself, and the original 3 to 8 seconds stay.",
	},
	{
		name: "WEAK_LEG, WEAK_LEG_MAX_PENALTY (kickoff.ts), POWER_BASELINE, POWER_YARDS (punt.ts)",
		value: { WEAK_LEG, WEAK_LEG_MAX_PENALTY, POWER_BASELINE, POWER_YARDS },
		method: "original",
		target:
			"How much a kicker's and a punter's power rating moves the fitted distance",
		how: "nflverse has no rating of a kicker's leg to fit a link against, so the original yards per rating point stay on top of the fitted tables.",
	},
	{
		name: "PIN_SPOT (punt.ts)",
		value: PIN_SPOT,
		method: "original",
		target: "Where a punt aimed short of the end zone is downed",
		how: "The game's choice to pin the returner between the 1 and the 19 when a full punt would reach the end zone. Fitting it needs a model of the aim, which no task has built.",
	},
	{
		name: "GO_DOWN_PAST_FIRST_DOWN (goDown.ts), DEEP_RETURN_FOUL_SHIFT (penaltyCall.ts)",
		value: { GO_DOWN_PAST_FIRST_DOWN, DEEP_RETURN_FOUL_SHIFT },
		method: "original",
		target: "Rules of the game's own play, not NFL rates",
		how: "How far past the marker a runner who means to kneel out the clock goes before he slides, and how far up a kickoff return a foul drawn too deep moves. nflverse records neither choice.",
	},
];

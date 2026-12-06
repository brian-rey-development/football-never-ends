// Chooses how finely the fourth-down tables split the time of the game by the held-out likelihood of the decisions of one season under the tables fitted on the other two, summed over the three. Prints each candidate's score for the choice to go and for the choice of a field goal over a punt. situation.ts holds the choice, as fourthDownPhase and FOURTH_DOWN_PHASE_COUNT.
import {
	PHASE_EARLY,
	PHASE_FINAL_MINUTES,
	PHASE_HALF_END_FIRST,
	PHASE_HALF_END_LAST,
	PHASE_LATE_END,
	PHASE_LATE_GAME_OPEN,
	PHASE_LATE_MIDDLE,
	type TimePhase,
} from "@fne/football/sim";
import type { Table } from "./counts.ts";
import { readDecisions, type Decision } from "./fourthDownDecisions.ts";
import {
	cellOf,
	goCounts,
	kickCounts,
	rateIn,
	smoothGo,
	smoothKick,
	type PhaseOf,
} from "./fourthDownTables.ts";

const SCORE_DECIMALS = 1;

type Candidate = { name: string; count: number; phaseOf: PhaseOf };

const LATE: Partial<Record<TimePhase, number>> = {
	[PHASE_LATE_MIDDLE]: 2,
	[PHASE_LATE_END]: 2,
};

const base = (phase: TimePhase, halfEnd: (p: TimePhase) => number) => {
	if (phase === PHASE_HALF_END_FIRST || phase === PHASE_HALF_END_LAST) {
		return halfEnd(phase);
	}
	if (phase === PHASE_EARLY || phase === PHASE_LATE_GAME_OPEN) {
		return phase;
	}
	return phase === PHASE_FINAL_MINUTES ? 2 : (LATE[phase] ?? 2);
};

const CANDIDATES: Candidate[] = [
	{
		name: "end of the half folded into the early phase (the table before)",
		count: 3,
		phaseOf: (p) => base(p, () => PHASE_EARLY),
	},
	{
		name: "one phase for the last two minutes of the half",
		count: 4,
		phaseOf: (p) => base(p, () => 3),
	},
	{
		name: "two phases for the last two minutes of the half",
		count: 5,
		phaseOf: (p) => base(p, (x) => (x === PHASE_HALF_END_FIRST ? 3 : 4)),
	},
	{
		name: "the last five minutes of the game split in three, the end of the half folded",
		count: 5,
		phaseOf: (p) => (p === 5 || p === 6 ? PHASE_EARLY : p),
	},
	{
		name: "the last five minutes split in three and the last two minutes of the half in two",
		count: 7,
		phaseOf: (p) => p,
	},
];

const logLikelihood = (
	test: readonly Decision[],
	phaseOf: PhaseOf,
	go: Table,
	kick: Table,
) =>
	test.reduce(
		(sum, d) => {
			const cell = cellOf(d, phaseOf);
			const pGo = rateIn(go, cell);
			const pFg = rateIn(kick, cell);
			return {
				go: sum.go + Math.log(d.choice === "go" ? pGo : 1 - pGo),
				kick:
					d.choice === "go"
						? sum.kick
						: sum.kick + Math.log(d.choice === "fieldGoal" ? pFg : 1 - pFg),
			};
		},
		{ go: 0, kick: 0 },
	);

const score = (candidate: Candidate, decisions: readonly Decision[]) => {
	const seasons = [...new Set(decisions.map((d) => d.season))];
	const total = { go: 0, kick: 0, halfEndGo: 0, halfEndKick: 0 };
	for (const held of seasons) {
		const train = decisions.filter((d) => d.season !== held);
		const test = decisions.filter((d) => d.season === held);
		const go = smoothGo(goCounts(train, candidate.phaseOf), candidate.count);
		const kick = smoothKick(
			kickCounts(train, candidate.phaseOf),
			candidate.count,
		);
		const all = logLikelihood(test, candidate.phaseOf, go, kick);
		const half = logLikelihood(
			test.filter(
				(d) =>
					d.timePhase === PHASE_HALF_END_FIRST ||
					d.timePhase === PHASE_HALF_END_LAST,
			),
			candidate.phaseOf,
			go,
			kick,
		);
		total.go += all.go;
		total.kick += all.kick;
		total.halfEndGo += half.go;
		total.halfEndKick += half.kick;
	}
	return total;
};

const main = async () => {
	const decisions = await readDecisions();
	const halfEnd = decisions.filter(
		(d) =>
			d.timePhase === PHASE_HALF_END_FIRST ||
			d.timePhase === PHASE_HALF_END_LAST,
	);
	console.log(
		`${decisions.length} fourth downs, ${halfEnd.length} in the last two minutes of the half`,
	);
	for (const candidate of CANDIDATES) {
		const s = score(candidate, decisions);
		console.log(
			`${candidate.name}: go ${s.go.toFixed(SCORE_DECIMALS)} (half end ${s.halfEndGo.toFixed(SCORE_DECIMALS)}), kick ${s.kick.toFixed(SCORE_DECIMALS)} (half end ${s.halfEndKick.toFixed(SCORE_DECIMALS)})`,
		);
	}
};

await main();

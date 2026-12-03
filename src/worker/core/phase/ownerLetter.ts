import type { OwnerMood } from "../../../common/types/messages.ts";
import {
	missedSentence,
	objectiveSentences,
	type ObjectiveFact,
	type Pick,
} from "../executive/owner/index.ts";

export type { ObjectiveFact, Pick };

export type JobStanding =
	| "grace"
	| "godMode"
	| "lastChance"
	| "warning"
	| "shaky"
	| "safe"
	| "secure";

export type Trend = "up" | "down" | "same";

export type LetterFacts = {
	record: string;
	previous: { record: string; trend: Trend } | undefined;
	// "missed the playoffs", "lost in the conference semifinals", "won the championship"
	playoffs: string;
	madePlayoffs: boolean;
	champion: boolean;
	profit: string | undefined;
	profitAmount: number;
	expectedProfit: string;
	expectedAmount: number;
	deltas: OwnerMood;
	// What the owner asked for this season, empty when he set nothing
	objectives: ObjectiveFact[];
	standing: JobStanding;
	graceEnds: number;
};

type Tone = "thrilled" | "pleased" | "unhappy" | "angry" | "furious";

// A barely winning record scores near zero in the owner's mood, so only a clear winning record (about 11 wins in 17) meets his goal
const WINS_GOAL = 0.05;
const ANGRY_TOTAL = -0.1;
const FURIOUS_TOTAL = -0.25;

const objectiveAsked = (f: LetterFacts, kind: ObjectiveFact["kind"]) =>
	f.objectives.some((o) => o.kind === kind);

const objectiveMissed = (f: LetterFacts, kind: ObjectiveFact["kind"]) =>
	f.objectives.find((o) => o.kind === kind)?.met === false;

const goalMissed = (
	f: LetterFacts,
	kind: ObjectiveFact["kind"],
	fallback: boolean | undefined,
) => (objectiveAsked(f, kind) ? objectiveMissed(f, kind) : fallback);

const moneyMissed = (f: LetterFacts) =>
	f.profit === undefined ? undefined : f.profitAmount < f.expectedAmount;

// An objective the owner set stands for the goal it is about, and the mood decides the goals he did not set. A goal he did not set and the mood cannot judge is left undefined.
const missedGoals = (f: LetterFacts) => ({
	wins: goalMissed(f, "wins", f.deltas.wins < WINS_GOAL),
	playoffs: goalMissed(f, "playoffRounds", f.deltas.playoffs < 0),
	money: goalMissed(f, "profit", moneyMissed(f)),
	payroll: goalMissed(f, "payroll", undefined),
	youngStarts: goalMissed(f, "youngStarts", undefined),
	keepPlayer: goalMissed(f, "keepPlayer", undefined),
});

const toneOf = (f: LetterFacts): Tone => {
	const missed = Object.values(missedGoals(f)).filter((m) => m !== undefined);
	const count = missed.filter(Boolean).length;
	const goals = missed.length;
	const total = f.deltas.wins + f.deltas.playoffs + f.deltas.money;
	if (f.champion) {
		return "thrilled";
	}
	if (count === goals || total < FURIOUS_TOTAL) {
		return "furious";
	}
	if (count >= 2 || total < ANGRY_TOTAL) {
		return "angry";
	}
	return count === 1 ? "unhappy" : "pleased";
};

const UPSET = new Set<Tone>(["unhappy", "angry", "furious"]);

const REACTION: Record<Tone, string[]> = {
	thrilled: [
		"I couldn't be prouder of this team.",
		"This is the season I bought this team for.",
	],
	pleased: ["That's the kind of season I expect.", "Good work this year."],
	unhappy: ["I expected more this year.", "That season wasn't good enough."],
	angry: [
		"I'm not happy with this team.",
		"This season was a letdown and you know it.",
	],
	furious: [
		"This season was a disaster.",
		"We missed every goal I set and I'm out of patience.",
		"I'm furious about this season.",
	],
};

const TREND_TEXT: Record<Trend, (record: string) => string> = {
	up: (record) => ` up from ${record} last year`,
	down: (record) => ` down from ${record} last year`,
	same: () => " for the second year in a row",
};

const recordSentence = (f: LetterFacts, pick: Pick) => {
	const trend = f.previous
		? TREND_TEXT[f.previous.trend](f.previous.record)
		: "";
	return `${pick(["We went", "We finished"])} ${f.record}${trend} and ${f.playoffs}.`;
};

const moneyOptions = (f: LetterFacts): string[] => {
	const { profit: p, expectedProfit: e } = f;
	if (f.profitAmount < 0) {
		return [
			`We lost ${p} when I asked for a ${e} profit.`,
			`We ended ${p} in the red against my ${e} target.`,
		];
	}
	return f.profitAmount >= f.expectedAmount
		? [
				`We made ${p} and beat my ${e} target.`,
				`Profit came in at ${p} above my ${e} target.`,
			]
		: [
				`We made ${p} when I asked for ${e}.`,
				`Profit came in at ${p} below my ${e} target.`,
			];
};

const listText = (items: readonly string[]) =>
	items.length < 2
		? (items[0] ?? "")
		: `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const objectiveOf = (f: LetterFacts, kind: ObjectiveFact["kind"]) =>
	f.objectives.find((o) => o.kind === kind);

const payrollDemand = (f: LetterFacts) =>
	`a payroll under ${objectiveOf(f, "payroll")?.targetText}`;

const playoffDemand = (f: LetterFacts) =>
	objectiveOf(f, "playoffRounds")?.titleGame
		? "a trip to the title game"
		: "a playoff spot";

const profitDemand = (f: LetterFacts) =>
	`a ${objectiveOf(f, "profit")?.targetText ?? f.expectedProfit} profit`;

const youngStartsDemand = (f: LetterFacts) =>
	`${objectiveOf(f, "youngStarts")?.targetText} starts for players 24 or younger`;

const demandsOf = (f: LetterFacts) => {
	const missed = missedGoals(f);
	return [
		...(missed.wins ? ["more wins"] : []),
		...(missed.playoffs ? [playoffDemand(f)] : []),
		...(missed.money ? [profitDemand(f)] : []),
		...(missed.payroll ? [payrollDemand(f)] : []),
		...(missed.youngStarts ? [youngStartsDemand(f)] : []),
	];
};

const JOB_OPTIONS: Record<JobStanding, (f: LetterFacts) => string[]> = {
	grace: (f) => [
		`You're new so this season doesn't count against you but from ${f.graceEnds} on it will`,
		`I'll give you this one because you're new but from ${f.graceEnds} on I won't`,
	],
	godMode: () => ["With god mode on none of this counts against you"],
	lastChance: () => [
		"one more year like this and you're fired",
		"another season like this one will be your last",
	],
	warning: () => [
		"two more seasons like this and you're out",
		"keep this up and I'll find someone who can do the job",
	],
	shaky: () => ["you're on thin ice", "you haven't won me over yet"],
	safe: () => ["your job is safe for now", "you're in no danger yet"],
	secure: () => ["you have my full backing", "your job is as safe as it gets"],
};

// After a season the owner is upset about, a safe job reads as a reprieve instead of a reassurance
const UPSET_JOB: Partial<Record<JobStanding, string[]>> = {
	safe: [
		"you keep your job for now but my patience is gone",
		"you still have a job but don't mistake that for my approval",
	],
	secure: [
		"you've earned some credit with me but this season burned a lot of it",
	],
};

const REPRIEVE = new Set<Tone>(["angry", "furious"]);

const jobOptions = (f: LetterFacts, tone: Tone) =>
	(REPRIEVE.has(tone) ? UPSET_JOB[f.standing] : undefined) ??
	JOB_OPTIONS[f.standing](f);

const capitalized = (text: string) =>
	`${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const DEMAND_LEAD: Record<Tone, string[]> = {
	thrilled: ["Next season I want"],
	pleased: ["Next season I want"],
	unhappy: ["Next season I want", "Next year I need"],
	angry: ["Next season I expect", "Next season I want to see"],
	furious: ["Next season I expect", "Next season I demand"],
};

const outlookSentences = (f: LetterFacts, tone: Tone, pick: Pick) => {
	const demands = listText(demandsOf(f));
	const job = `${capitalized(pick(jobOptions(f, tone)))}.`;
	if (demands !== "") {
		return `${pick(DEMAND_LEAD[tone])} ${demands}. ${job}`;
	}
	return UPSET.has(tone)
		? job
		: `${pick(["Keep this up.", "Do it again next season."])} ${job}`;
};

const firstWord = (text: string) => text.split(" ")[0] ?? "";

// Written after the playoffs from the season's numbers, in a mood that follows how many of the owner's goals the season missed, with varied wording so it doesn't read the same every year
export const ownerLetter = (f: LetterFacts, pick: Pick): string[] => {
	const tone = toneOf(f);
	const money = f.profit === undefined ? "" : pick(moneyOptions(f));
	const record = recordSentence(f, pick);
	const season = [pick(REACTION[tone]), record, money]
		.filter((text) => text !== "")
		.join(" ");
	const outlook = outlookSentences(f, tone, pick);
	const asked = objectiveSentences(f.objectives, pick, {
		before: firstWord(money === "" ? record : money),
		after: firstWord(outlook),
	});
	return [season, ...(asked.length > 0 ? [asked.join(" ")] : []), outlook];
};

const firingReason = (mood: OwnerMood) => {
	const field = mood.wins < 0 || mood.playoffs < 0;
	if (field && mood.money < 0) {
		return "too many seasons of losing on the field and on the books";
	}
	if (mood.money < 0) {
		return "too many seasons of losing money";
	}
	return field
		? "too many seasons without a competitive team"
		: "looking at your whole tenure";
};

export const firedLetter = (
	f: LetterFacts,
	mood: OwnerMood,
	pick: Pick,
): string[] => [
	recordSentence(f, pick),
	`After ${firingReason(mood)} ${pick(["I'm letting you go", "I've had enough and you're fired", "you're fired"])}.`,
	...missedSentence(f.objectives, pick),
];

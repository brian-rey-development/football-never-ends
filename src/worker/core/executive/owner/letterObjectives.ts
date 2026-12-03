import type { OwnerObjective } from "../../../../common/executiveTypes.ts";

export type Pick = <T>(items: readonly T[]) => T;

// One judged objective with the numbers and the text the letter quotes. For wins, rounds and young starts target and actual are counts, for the payroll they are thousands of dollars and for the profit millions, which the text fields carry for a loss as a positive amount. A team that missed the playoffs has actual rounds of -1. A keepPlayer goal has no figures, only met and the player's name.
export type ObjectiveFact = {
	kind: OwnerObjective["kind"];
	met: boolean;
	target: number;
	actual: number;
	targetText: string;
	actualText: string;
	// The playoff spot the owner asks for once an agreed rebuild is over
	afterRebuild?: boolean;
	// The round goal is reaching the title game
	titleGame?: boolean;
	name?: string;
};

// Three wins is a sixth of a 17 game season, past which a miss stops being a near thing
const FAR_WINS = 3;
// Two playoff rounds is the difference between a first game and a conference final
const FAR_ROUNDS = 2;
// A payroll five percent over its ceiling is more than a rounding error on a big contract
const FAR_PAYROLL = 0.05;

type Verdict = { text: string; met: boolean };

type Severity = "met" | "near" | "far";

const capitalized = (text: string) =>
	`${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const listText = (items: readonly string[]) => items.join(" and ");

const playoffWins = (count: number) =>
	count === 1 ? "1 playoff win" : `${count} playoff wins`;

const askedText = (o: ObjectiveFact) => {
	if (o.kind === "wins") {
		return `${o.target} wins`;
	}
	if (o.titleGame) {
		return "a trip to the title game";
	}
	if (o.target === 0) {
		return o.afterRebuild
			? "a playoff spot now that the rebuild is over"
			: "a playoff spot";
	}
	return o.target === 1 ? "a playoff win" : playoffWins(o.target);
};

const winsVerdict = (o: ObjectiveFact): string => {
	if (o.met) {
		return `got ${o.actual}`;
	}
	return o.target - o.actual >= FAR_WINS
		? `managed only ${o.actual}`
		: `got only ${o.actual}`;
};

const titleGameVerdict = (o: ObjectiveFact): string => {
	if (o.met) {
		return o.actual > o.target ? "won the title" : "got to the title game";
	}
	return o.actual < 0 ? "never got in" : "went out before the title game";
};

const playoffVerdict = (o: ObjectiveFact): string => {
	if (o.titleGame) {
		return titleGameVerdict(o);
	}
	if (o.target === 0) {
		return o.met ? "made it" : "never got in";
	}
	if (o.met) {
		return `won ${playoffWins(o.actual)}`;
	}
	if (o.actual < 0) {
		return "never got in";
	}
	return o.actual === 0 ? "won none" : `won only ${playoffWins(o.actual)}`;
};

const verdictOf = (o: ObjectiveFact): Verdict => ({
	text: o.kind === "wins" ? winsVerdict(o) : playoffVerdict(o),
	met: o.met,
});

// Results that go the same way read as a list and a turn reads as a contrast
const verdictsText = (verdicts: readonly Verdict[]) =>
	verdicts
		.map((v, i) => {
			const before = verdicts[i - 1];
			if (before === undefined) {
				return v.text;
			}
			return `${before.met === v.met ? "and" : "but"} ${v.text}`;
		})
		.join(" ");

// A playoff miss is one step whatever the team got, so only wins and several rounds short make a season a bad one
const isFarMiss = (o: ObjectiveFact) =>
	!o.met &&
	(o.kind === "wins"
		? o.target - o.actual >= FAR_WINS
		: o.target - o.actual >= FAR_ROUNDS);

const isFar = (field: readonly ObjectiveFact[]) => field.some(isFarMiss);

const severityOf = (field: readonly ObjectiveFact[]): Severity => {
	if (field.every((o) => o.met)) {
		return "met";
	}
	return isFar(field) ? "far" : "near";
};

// Every lead starts with I or My and the payroll with Payroll or The, so the sentences never begin like the money line before them or the outlook after
const leadOptions = (
	severity: Severity,
	asked: string,
	verdicts: string,
): string[] => {
	if (severity === "met") {
		return [
			`I asked for ${asked} and we ${verdicts}`,
			`My targets were ${asked} and we ${verdicts}`,
		];
	}
	if (severity === "near") {
		return [
			`I asked for ${asked} but we ${verdicts}`,
			`I wanted ${asked} but we ${verdicts}`,
		];
	}
	return [
		`I asked for ${asked} and we ${verdicts} so we weren't close`,
		`My targets were ${asked} and we ${verdicts} which is far from what I wanted`,
	];
};

const payrollClauses = (o: ObjectiveFact): string[] => {
	const { actualText: a, targetText: t } = o;
	if (o.met) {
		return [
			`payroll stayed at ${a} under the ${t} I set`,
			`the payroll held at ${a} against the ${t} ceiling I set`,
		];
	}
	return o.actual > o.target * (1 + FAR_PAYROLL)
		? [
				`payroll went well over the ${t} I set and ended at ${a}`,
				`the payroll ended at ${a} and I told you ${t} was the limit`,
			]
		: [
				`payroll ended at ${a} over the ${t} I set`,
				`the payroll finished at ${a} against the ${t} ceiling I set`,
			];
};

// A payroll that held after a bad season is a small mercy and one that broke after a good one is a complaint
const connector = (fieldMet: boolean, payrollMet: boolean) => {
	if (fieldMet === payrollMet) {
		return "while";
	}
	return payrollMet ? "though" : "but";
};

const fieldSentence = (field: readonly ObjectiveFact[], pick: Pick) =>
	pick(
		leadOptions(
			severityOf(field),
			listText(field.map(askedText)),
			verdictsText(field.map(verdictOf)),
		),
	);

const withPayroll = (
	lead: string,
	field: readonly ObjectiveFact[],
	payroll: ObjectiveFact,
	pick: Pick,
): string[] => {
	const clause = pick(payrollClauses(payroll));
	// A far miss already runs long, so the payroll gets its own sentence
	const apart = isFar(field) || pick(["joined", "apart"]) === "apart";
	if (apart) {
		return [`${lead}.`, `${capitalized(clause)}.`];
	}
	const fieldMet = field.every((o) => o.met);
	return [`${lead} ${connector(fieldMet, payroll.met)} ${clause}.`];
};

const startWord = (sentence: string) => sentence.split(" ")[0] ?? "";

// Picks among the options that do not start with a word to avoid, and from all of them when none is left
const distinct = (
	options: readonly string[],
	avoid: readonly string[],
	pick: Pick,
) => {
	const free = options.filter((o) => !avoid.includes(startWord(o)));
	return pick(free.length > 0 ? free : options);
};

const profitOptions = (o: ObjectiveFact): string[] => {
	const { actualText: a, targetText: t } = o;
	if (o.met) {
		return [
			`Profit reached ${a} and cleared the ${t} I asked for.`,
			`The books closed at ${a} in profit above the ${t} I set.`,
			`Earnings of ${a} cleared the ${t} profit I wanted.`,
		];
	}
	return o.actual < 0
		? [
				`We lost ${a} when I asked for at least ${t} in profit.`,
				`The books closed ${a} in the red against the ${t} I set.`,
				`Earnings were a ${a} loss when I wanted ${t} in profit.`,
			]
		: [
				`Profit was only ${a} when I asked for at least ${t}.`,
				`The books closed at ${a} in profit short of the ${t} I set.`,
				`Earnings of ${a} fell short of the ${t} profit I wanted.`,
			];
};

const youngStartsOptions = (o: ObjectiveFact): string[] => {
	const { actualText: a, targetText: t } = o;
	if (o.met) {
		return [
			`Players 24 or younger got ${a} starts and I asked for ${t}.`,
			`Young players made ${a} starts which clears the ${t} I wanted.`,
			`Starts for players 24 or younger reached ${a} past the ${t} I set.`,
		];
	}
	return [
		`Players 24 or younger got only ${a} starts when I asked for ${t}.`,
		`Young players made just ${a} starts and I wanted ${t}.`,
		`Starts for players 24 or younger came to ${a} short of the ${t} I set.`,
	];
};

const keepPlayerOptions = (o: ObjectiveFact): string[] => {
	const name = o.name ?? "the player";
	return o.met
		? [
				`${name} is still with us and the fans are glad of it.`,
				`Keeping ${name} mattered to the fans and you did it.`,
			]
		: [
				`${name} is gone and the fans haven't forgotten it.`,
				`I asked you to keep ${name} and you didn't.`,
			];
};

const extraOptions = (o: ObjectiveFact): string[] => {
	switch (o.kind) {
		case "profit":
			return profitOptions(o);
		case "youngStarts":
			return youngStartsOptions(o);
		case "keepPlayer":
			return keepPlayerOptions(o);
		default:
			return [];
	}
};

// Each goal beyond the field and the payroll gets a sentence of its own, never starting like the sentence before it or the one the letter goes on with
const extraSentences = (
	extras: readonly ObjectiveFact[],
	before: string,
	after: string,
	pick: Pick,
): string[] => {
	const sentences: string[] = [];
	extras.forEach((o, i) => {
		const previous = sentences.at(-1);
		const avoid = [
			previous === undefined ? before : startWord(previous),
			...(i === extras.length - 1 ? [after] : []),
		];
		sentences.push(distinct(extraOptions(o), avoid, pick));
	});
	return sentences;
};

const EXTRA_KINDS: ReadonlySet<OwnerObjective["kind"]> = new Set([
	"profit",
	"youngStarts",
	"keepPlayer",
]);
const FIELD_KINDS: ReadonlySet<OwnerObjective["kind"]> = new Set([
	"wins",
	"playoffRounds",
]);

const mainSentences = (
	field: readonly ObjectiveFact[],
	payroll: ObjectiveFact | undefined,
	pick: Pick,
): string[] => {
	if (field.length === 0) {
		return payroll ? [`${capitalized(pick(payrollClauses(payroll)))}.`] : [];
	}
	const lead = fieldSentence(field, pick);
	return payroll ? withPayroll(lead, field, payroll, pick) : [`${lead}.`];
};

// The judged objectives in one sentence or two, then a sentence for each of the other goals, worded by whether they were met and by how far they were missed. The record is the letter's first paragraph's to state, so these name the targets and the shortfall. before and after are the first words of the sentences on either side, so the paragraph does not start two in a row alike.
export const objectiveSentences = (
	objectives: readonly ObjectiveFact[],
	pick: Pick,
	neighbors: { before: string; after: string } = { before: "", after: "" },
): string[] => {
	const field = objectives.filter((o) => FIELD_KINDS.has(o.kind));
	const payroll = objectives.find((o) => o.kind === "payroll");
	const extras = objectives.filter((o) => EXTRA_KINDS.has(o.kind));
	const main = mainSentences(field, payroll, pick);
	const lastMain = main.at(-1);
	const before =
		lastMain === undefined ? neighbors.before : startWord(lastMain);
	return [...main, ...extraSentences(extras, before, neighbors.after, pick)];
};

const missedName = (o: ObjectiveFact): string => {
	switch (o.kind) {
		case "wins":
			return `the ${o.targetText} wins`;
		case "playoffRounds":
			return o.titleGame ? "the trip to the title game" : "the playoff goal";
		case "payroll":
			return "the payroll ceiling";
		case "profit":
			return "the profit target";
		case "youngStarts":
			return "the starts for young players";
		case "keepPlayer":
			return `keeping ${o.name ?? "the player"}`;
	}
};

// What a fired GM missed, so the letter can say it. Empty when every goal was met.
export const missedSentence = (
	objectives: readonly ObjectiveFact[],
	pick: Pick,
): string[] => {
	const missed = objectives.filter((o) => !o.met).map(missedName);
	if (missed.length === 0) {
		return [];
	}
	const list = listText(missed);
	return [
		pick([
			`You also fell short on ${list}.`,
			`You even came up short on ${list}.`,
		]),
	];
};

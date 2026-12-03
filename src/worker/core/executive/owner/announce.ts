import { choice } from "../../../../common/random.ts";
import { escapeHtml } from "../../../../common/escapeHtml.ts";
import { cleanGmName } from "../../../../common/userGm.ts";
import type {
	OwnerObjective,
	OwnerPlanTerm,
} from "../../../../common/executiveTypes.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import { deliverMessage } from "../../../util/deliverMessage.ts";
import { loadStaffContext } from "../kernel/staffContext.ts";
import type { Pick } from "./letterObjectives.ts";
import { activePlanTerm } from "./plan.ts";
import { ownerWatchesUser, userTeamSeason } from "./userSeason.ts";

const THOUSANDS_PER_MILLION = 1000;
const SUBJECT = "Goals for the season";

const millions = (amount: number) => helpers.formatCurrency(amount, "M");

// Payroll is kept in thousands of dollars
const thousands = (amount: number) => millions(amount / THOUSANDS_PER_MILLION);

const listText = (items: readonly string[]) =>
	items.length < 2
		? (items[0] ?? "")
		: `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const roundsClause = (
	o: Extract<OwnerObjective, { kind: "playoffRounds" }>,
) => {
	if (o.target === 0) {
		return o.afterRebuild
			? "make the playoffs now that the rebuild is over"
			: "make the playoffs";
	}
	return o.target === 1
		? "win a playoff game"
		: `win ${o.target} playoff games`;
};

// Each goal completes "I expect you to", in the owner's voice
const clauseOf = (o: OwnerObjective): string => {
	switch (o.kind) {
		case "wins":
			return `win at least ${o.target} games`;
		case "playoffRounds":
			return roundsClause(o);
		case "payroll":
			return `keep the payroll under ${thousands(o.target)}`;
		case "profit":
			return `clear ${millions(o.target)} in profit`;
		case "youngStarts":
			return `give players 24 or younger at least ${o.target} starts`;
		case "keepPlayer":
			return `keep the fan favorite ${escapeHtml(o.name)} on the team through the season`;
	}
};

const planSentences = (term: OwnerPlanTerm, season: number, pick: Pick) => {
	if (term.direction === "contend") {
		return [
			pick([
				"We agreed you would contend, so I want a team that wins now.",
				"We agreed to go for it, so I'm not asking for patience.",
			]),
		];
	}
	const left = term.through - season;
	const ends =
		left === 0
			? "This is the last season of the rebuild."
			: `We agreed to rebuild through ${term.through}.`;
	return [
		ends,
		"While we rebuild I won't hold a missed playoff spot against you.",
	];
};

const closing = (term: OwnerPlanTerm | undefined, pick: Pick) =>
	term?.direction === "rebuild"
		? pick([
				"Show me the young players are getting better.",
				"I want to see the roster getting younger and better.",
			])
		: pick([
				"Meet every one of these and I won't be looking for another GM.",
				"Hit all of them and your job is safe this year.",
			]);

// The owner's letter when the regular season opens, from the goals he set and the plan he agreed to
export const goalsLetter = (
	objectives: readonly OwnerObjective[],
	term: OwnerPlanTerm | undefined,
	season: number,
	pick: Pick = choice,
): string[] => {
	const clauses = listText(objectives.map(clauseOf));
	const goals = pick([
		`This season I expect you to ${clauses}.`,
		`Here is what I expect this season. You will ${clauses}.`,
	]);
	return [
		...(term ? [planSentences(term, season, pick).join(" ")] : []),
		goals,
		closing(term, pick),
	];
};

const greeting = () => {
	const name = cleanGmName(g.get("gmFirstName"));
	return name === "" ? "" : `<p>${escapeHtml(name)},</p>`;
};

const html = (texts: readonly string[]) =>
	texts.map((text) => `<p>${text}</p>`).join("");

// Right after the objectives are set, the owner tells the user what he expects. Only an owner who watches the user and set goals writes.
export const announceGoals = async () => {
	if (!ownerWatchesUser()) {
		return;
	}
	const objectives = (await userTeamSeason())?.ownerObjectives;
	if (!objectives?.length) {
		return;
	}
	const tid = g.get("userTid");
	const season = g.get("season");
	const { owner } = (await loadStaffContext()).forTeam(tid);
	const term = await activePlanTerm(tid, season);
	await deliverMessage({
		read: false,
		from: owner ? `${owner.firstName} ${owner.lastName}` : "The Owner",
		year: season,
		text: greeting() + html(goalsLetter(objectives, term, season)),
		subject: SUBJECT,
		tid,
	});
};

import helpers from "../../util/helpers.ts";
import g from "../../util/g.ts";
import type { Team } from "../../../common/types/team.ts";
import {
	DEFAULT_PLAY_THROUGH_INJURIES,
	DEFAULT_TEAM_COLORS,
} from "../../../common/constants.ts";
import genRandomJersey from "./genRandomJersey.ts";
import isValidJersey from "./isValidJersey.ts";
import defaultBudgetLevel from "../finances/defaultBudgetLevel.ts";

type TeamInit = Pick<Team, "tid" | "cid" | "did"> &
	Pick<Team, "region" | "name" | "abbrev"> &
	Partial<Team> & { popRank?: number };

const genEmptyDepth = (): NonNullable<Team["depth"]> => ({
	QB: [],
	RB: [],
	WR: [],
	TE: [],
	OL: [],
	DL: [],
	LB: [],
	CB: [],
	S: [],
	K: [],
	P: [],
	KR: [],
	PR: [],
});

// popRank is set whenever budget is not, see the contract of generate
const genDefaultBudget = (popRank: number | undefined): Team["budget"] => {
	const rank = popRank as number;
	return {
		coaching: defaultBudgetLevel(rank),
		facilities: defaultBudgetLevel(rank),
		health: defaultBudgetLevel(rank),
		scouting: defaultBudgetLevel(rank),
		ticketPrice: helpers.defaultTicketPrice(popRank),
	};
};

const genIdentity = (tm: TeamInit) => ({
	tid: tm.tid,
	cid: tm.cid,
	did: tm.did,
	region: tm.region,
	name: tm.name,
	abbrev: tm.abbrev,

	// imgURL is always a string, imgURLSmall is undefined if not present
	imgURL: tm.imgURL ?? "",
	imgURLSmall: tm.imgURLSmall === "" ? undefined : tm.imgURLSmall,
	colors: tm.colors ?? DEFAULT_TEAM_COLORS,
});

const genSettings = (tm: TeamInit) => ({
	pop: tm.pop ?? 0,
	stadiumCapacity: tm.stadiumCapacity ?? g.get("defaultStadiumCapacity"),
	retiredJerseyNumbers: tm.retiredJerseyNumbers ?? [],
	adjustForInflation: tm.adjustForInflation ?? true,
	disabled: tm.disabled ?? false,
	keepRosterSorted: tm.keepRosterSorted ?? true,
	autoTicketPrice: tm.autoTicketPrice ?? true,
	playThroughInjuries: tm.playThroughInjuries ?? DEFAULT_PLAY_THROUGH_INJURIES,
});

const budgetLevels = ({
	coaching,
	facilities,
	health,
	scouting,
}: Team["budget"]) => ({ coaching, facilities, health, scouting });

const genBaseTeam = (
	tm: TeamInit,
	strategy: Team["strategy"],
	budget: Team["budget"],
	jersey: string,
): Team => ({
	...genIdentity(tm),
	budget,
	initialBudget: tm.initialBudget ?? budgetLevels(budget),
	strategy,
	depth: tm.depth ?? genEmptyDepth(),
	jersey,
	...genSettings(tm),
});

const OPTIONAL_KEYS = [
	"firstSeasonAfterExpansion",
	"srID",
	"draftLottery",
] as const;

const pickDefined = (tm: TeamInit) =>
	Object.fromEntries(
		OPTIONAL_KEYS.filter((key) => tm[key] !== undefined).map((key) => [
			key,
			tm[key],
		]),
	);

/**
 * Create a new team object.
 *
 * @memberOf core.team
 * @param {Object} tm Team metadata object, likely from core.league.create.
 * @return {Object} Team object to insert in the database.
 */
const generate = (tm: TeamInit): Team => {
	const strategy = Object.hasOwn(tm, "strategy")
		? (tm.strategy as Team["strategy"])
		: "rebuilding";
	const budget = tm.budget ?? genDefaultBudget(tm.popRank);
	const jersey = isValidJersey(tm.jersey) ? tm.jersey : genRandomJersey();

	return Object.assign(
		genBaseTeam(tm, strategy, budget, jersey),
		pickDefined(tm),
	);
};

export default generate;

import { PHASE } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import { copy } from "../../copy.ts";

export {
	isNeed,
	missingStarters,
	rosterNeeds,
	starterGrade,
} from "@fne/football";

export const ALL_POSITIONS = "all";

// The contract rules a signing has to pass, in thousands of dollars like contract amounts
export type CapRules = {
	space: number;
	minContract: number;
	noCap: boolean;
	minimumOnly: boolean;
};

// A dollar of slack, so a player asking exactly the cap space or the minimum is not ruled out by rounding
const SLACK = 1;

export const canAfford = (asking: number, rules: CapRules) => {
	if (asking <= rules.minContract + SLACK) {
		return true;
	}
	if (rules.minimumOnly) {
		return false;
	}
	return rules.noCap || asking <= rules.space + SLACK;
};

// The cap and roster a signing is judged against: cap space and the open roster spots, with the cap rules that decide who the user may sign
export type CapContext = CapRules & { spots: number };

export const spaceAfter = (asking: number, rules: CapRules) =>
	rules.space - asking;

// What the contract exceeds the cap space by, and zero when it fits or is a minimum contract
export const shortfall = (asking: number, rules: CapRules) =>
	canAfford(asking, rules) ? 0 : Math.max(0, asking - rules.space);

export type MarketFilters = { pos: string; affordable: boolean; query: string };

export const INITIAL_FILTERS: MarketFilters = {
	pos: ALL_POSITIONS,
	affordable: false,
	query: "",
};

// Position and name, the filters every list of free agents shares
export const matchesSearch = (
	p: Pick<MarketPlayer, "pos" | "name">,
	filters: MarketFilters,
) =>
	(filters.pos === ALL_POSITIONS || p.pos === filters.pos) &&
	p.name.toLowerCase().includes(filters.query.trim().toLowerCase());

export const matchesFilters = (
	p: MarketPlayer,
	filters: MarketFilters,
	rules: CapRules,
) =>
	matchesSearch(p, filters) &&
	(!filters.affordable || canAfford(p.asking, rules));

// From the playoffs through the preseason the market is an offseason one; in the regular season it also holds the pickups since
export const signingsLabel = (phase: Phase) =>
	phase >= PHASE.PLAYOFFS || phase <= PHASE.PRESEASON
		? copy.freeAgents.offseason.current
		: copy.freeAgents.offseason.since;

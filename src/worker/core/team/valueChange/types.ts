import type { PlayerInjury } from "@fne/football";
import type { DraftPick } from "../../../../common/types/draft.ts";
import type { PositionGroup } from "../../../../common/executiveTypes.ts";
import type { TradePickValues } from "../../../../common/types/trade.ts";
import type { TeamTraits } from "../../executive/index.ts";
import type { createTeamPerception } from "../../player/teamPerception.ts";
import type {
	getFirstRoundSlotProbsCached,
	ProjectedTeam,
} from "../pickProbsCache.ts";

export type Perceive = ReturnType<typeof createTeamPerception>;

export type Asset =
	| {
			type: "player";
			value: number;
			contractValue: number;
			injury: PlayerInjury;
			age: number;
			justDrafted: boolean;
			positionGroup: PositionGroup | undefined;
			draftedByGm: boolean;
	  }
	| {
			type: "pick";
			value: number;
			contractValue: number;
			injury: PlayerInjury;
			age: number;
			dp: DraftPick;
			draftPick: number;
			draftYear: number;
	  };

export type PickNumber =
	| {
			// Draft order is already set
			type: "known";
			pick: number;
	  }
	| {
			type: "projected";
			futureDraft: boolean;

			// Projected position of the team in the order going into the draft, where 1 is the worst team. This accounts for the effect of this trade on the team
			slot: number;

			// How much this trade changed slot, which is usually 0
			tradeShift: number;

			// How much we should adjust slot by, to account for uncertainty in the future. This is not necessarily an integer
			bias: number;

			// When trading with the user, we intentionally value draft picks differently. This is how much to adjust the pick by, after accounting for the draft lottery or anything else that determines which pick a slot gets. It's applied to the pick rather than the slot because otherwise a draft lottery would weaken it. This is not necessarily an integer
			userTradeShift: number;
	  };

export type ProjectedPickNumber = Extract<PickNumber, { type: "projected" }>;

export type PickAsset = Extract<Asset, { type: "pick" }>;

export type PlayerAssetInputs = {
	pidsAdd: number[];
	pidsRemove: number[];
	perceive: Perceive;
	riskAversion: number;
	teamTraits: TeamTraits | undefined;
	tid: number;
	tradingPartnerTid?: number;
};

export type PickContext = {
	cache: ValueChangeCache;
	rookieSalaries: number[];
	pidsAdd: number[];
	pidsRemove: number[];
	tid: number;
	tradingPartnerTid?: number;
};

export type PickEstimates = {
	estPicks: Record<number, number>;

	// The season whose settings are used to project the draft order. For a future draft that is next season, because settings for next season can already be different than this season (like in the offseason after teams are added or removed, and the playoffs change to match). There is no way to know about settings after that.
	season: number;
	wps: {
		tid: number;
		wp: number;

		// Same team, in the format needed for getFirstRoundSlotProbs
		projectedTeam: ProjectedTeam;
	}[];

	// Filled in only when needed, since it's slow
	firstRoundSlotProbs?: ReturnType<typeof getFirstRoundSlotProbsCached>;
};

export type ValueChangeCache = PickEstimates & {
	estValues: TradePickValues;
	future: PickEstimates;

	// See ValueChangeCalculator
	quick: boolean;

	// How the whole league sees every player, for ranking teams. Estimated with position ovrs because team ovr needs them.
	consensus: Perceive;

	// Filled in only when needed
	currentFirstRoundPickProbs?: Promise<Map<number, number[]> | undefined>;

	teamOvrs: {
		tid: number;
		ovr: number;
	}[];
};

export type ToUpdate = {
	draft: boolean;

	// false - no update. "all" - update all teams. number[] = update only these specific teams
	teams: false | "all" | number[];
};

export type TeamOvr = ValueChangeCache["teamOvrs"][number];

export type Side = "add" | "remove";

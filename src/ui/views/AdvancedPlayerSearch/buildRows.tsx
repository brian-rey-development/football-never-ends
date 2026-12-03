import { PLAYER } from "../../../common/constants.ts";
import { scoutedOvrCell, scoutedPotCell } from "../../../common/ratingRange.ts";
import { wrappedAgeAtDeath } from "../../components/AgeAtDeath.tsx";
import {
	wrappedContractAmount,
	wrappedContractExp,
} from "../../components/contract.tsx";
import type { DataTableRow } from "../../components/DataTable/index.tsx";
import { wrappedPlayerNameLabels } from "../../components/PlayerNameLabels.tsx";
import { wrappedTeamAbbrevLink } from "../../components/TeamAbbrevLink.tsx";
import { helpers } from "../../util/helpers.ts";
import type { View, WorkerApi } from "@fne/contract";
import type { getFilterInfo } from "./filterEditing.ts";

type Player = Awaited<
	ReturnType<WorkerApi["main"]["advancedPlayerSearch"]>
>[number];
type FilterInfo = ReturnType<typeof getFilterInfo>;

export type RowsContext = {
	challengeNoRatings: boolean;
	currentSeasonOnly: boolean;
	playoffs: View<"advancedPlayerSearch">["playoffs"];
	singleSeason: View<"advancedPlayerSearch">["singleSeason"];
	statType: string;
	extraInfos: FilterInfo[];
};

const formatSeasonRange = (seasonStart: number, seasonEnd: number) => {
	if (seasonStart === seasonEnd) {
		return String(seasonEnd);
	}

	return `${seasonStart}-${seasonEnd}`;
};

const contractExpCell = (p: Player, currentSeasonOnly: boolean) => {
	// exp is only undefined for a range of seasons, which is never currentSeasonOnly
	const { exp } = p.contract;
	return p.contract.amount > 0 && currentSeasonOnly && exp !== undefined
		? wrappedContractExp({
				draft: p.draft,
				contract: { ...p.contract, exp },
			})
		: null;
};

const extraCell = (
	p: Player,
	info: FilterInfo,
	showRatings: boolean,
	ctx: RowsContext,
) => {
	const value = info.getValue(p, ctx.singleSeason);
	if (info.category === "bio") {
		return value;
	} else if (info.category === "ratings") {
		return showRatings ? value : null;
	} else {
		return helpers.roundStat(value, info.key, ctx.statType === "totals");
	}
};

const nameCell = (p: Player) =>
	wrappedPlayerNameLabels({
		pid: p.pid,
		injury: p.injury,
		season: p.ratings.season,
		skills: p.ratings.skills,
		jerseyNumber: p.stats.jerseyNumber,
		defaultWatch: p.watch,
		firstName: p.firstName,
		firstNameShort: p.firstNameShort,
		lastName: p.lastName,
	});

const playerCells = (p: Player, ctx: RowsContext) => {
	const showRatings = !ctx.challengeNoRatings || p.tid === PLAYER.RETIRED;

	return [
		nameCell(p),
		p.ratings.pos,
		wrappedTeamAbbrevLink({
			tid: p.stats.tid,
			abbrev: p.stats.abbrev,
			season: p.stats.seasonEnd ?? p.stats.season,
		}),
		ctx.singleSeason === "totals"
			? wrappedAgeAtDeath(p.age, p.ageAtDeath)
			: p.age,
		p.contract.amount > 0 ? wrappedContractAmount(p) : null,
		contractExpCell(p, ctx.currentSeasonOnly),
		p.stats.seasonStart !== undefined && p.stats.seasonEnd !== undefined
			? formatSeasonRange(p.stats.seasonStart, p.stats.seasonEnd)
			: p.ratings.season,
		showRatings ? scoutedOvrCell(p.ratings) : null,
		showRatings ? scoutedPotCell(p.ratings) : null,
		...ctx.extraInfos.map((info) => extraCell(p, info, showRatings, ctx)),
	];
};

export const buildPlayerRows = (
	players: Player[] | undefined,
	ctx: RowsContext,
): DataTableRow<"player">[] | undefined =>
	players?.map((p, i) => ({
		key: i,
		metadata: {
			type: "player",
			pid: p.pid,
			season: p.ratings.season,
			playoffs: ctx.playoffs,
		},
		data: playerCells(p, ctx),
	}));

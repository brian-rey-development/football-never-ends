import { PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import { getValueStatsRow } from "../../core/player/checkJerseyNumberRetirement.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { col, playerValue, tidAndSeasonToAbbrev } from "./shared.ts";
import type { SpecBuilder } from "./types.ts";

const parsePick = (arg: string) => {
	if (arg === "undrafted") {
		return { round: 0, pick: 0 };
	}

	const parts = arg.split("-");
	const round = parts[0] !== undefined ? Number.parseInt(parts[0]) : Number.NaN;
	const pick = parts[1] !== undefined ? Number.parseInt(parts[1]) : Number.NaN;

	if (Number.isNaN(round) || Number.isNaN(pick)) {
		throw new Error("Invalid pick");
	}
	return { round, pick };
};

const pickTitle = (arg: string) =>
	arg === "undrafted"
		? "Best Undrafted Players"
		: `Best Players Drafted at Pick ${arg}`;

const draftedAt = (p: Player, round: number, pick: number) =>
	p.tid !== PLAYER.UNDRAFTED &&
	p.draft.round === round &&
	p.draft.pick === pick;

export const atPick: SpecBuilder = (arg) => {
	if (arg === undefined) {
		throw new Error("Pick must be specified in the URL");
	}

	const { round, pick } = parsePick(arg);
	return {
		title: pickTitle(arg),
		description: `<a href="${helpers.leagueUrl([
			"frivolities",
			"draft_position",
		])}">Other picks</a>`,
		extraCols: [],
		filter: (p) => draftedAt(p, round, pick),
		getValue: playerValue,
	};
};

const draftTeamValue = (sign: 1 | -1) => (p: Player) => {
	const value = playerValue(p).value;

	return {
		value: sign * value,
		extra: { tid: p.draft.tid, season: p.draft.year },
	};
};

export const busts: SpecBuilder = () => ({
	title: "Biggest Busts",
	description:
		"These are the players drafted with a top 5 pick who had the worst careers.",
	extraCols: [col(["most", "extra"], "Team")],
	filter: (p) =>
		p.draft.round === 1 &&
		p.draft.pick <= 5 &&
		g.get("season") - p.draft.year >= 5 &&
		p.draft.year >= g.get("startingSeason") - 3,
	getValue: draftTeamValue(-1),
	after: tidAndSeasonToAbbrev,
});

export const steals: SpecBuilder = () => ({
	title: "Biggest Steals",
	description:
		"These are the undrafted players or 5th+ round picks who had the best careers.",
	extraCols: [col(["most", "extra"], "Team")],
	filter: (p) => p.draft.round === 0 || p.draft.round >= 5,
	getValue: draftTeamValue(1),
	after: tidAndSeasonToAbbrev,
});

const rookieValue = (p: Player) => {
	// Always exists, because of the filter
	const row = p.stats[0]!;
	const value = getValueStatsRow(row);

	const rookieRatings = p.ratings.find((row2) => row2.season === row?.season);
	return {
		value,
		ovrRow: rookieRatings,
		extra: {
			tid: row.tid,
			bestSeasonOverride: row.season,
			age: row.season - p.born.year,
		},
	};
};

export const rookies: SpecBuilder = () => ({
	title: "Best Rookies",
	description: "These are the players who had the best rookie seasons.",
	extraCols: [
		col(["most", "extra", "bestSeasonOverride"], "Season"),
		col(["most", "extra", "age"], "Age"),
		col(["most", "extra", "ovr"], "Rookie Ovr"),
	],
	filter: (p) => p.stats.length > 1 && p.stats[0]?.season === p.draft.year + 1,
	getValue: rookieValue,
	after: tidAndSeasonToAbbrev,
});

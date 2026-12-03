import { isCollegePlayer } from "../../../common/isCollegePlayer.ts";
import type { Player } from "../../../common/types/player.ts";
import { orderBy } from "../../../common/utils.ts";
import { formatAll } from "../../core/player/format/index.ts";
import { loadUserScoutingLevel } from "../../core/scouting/estimate/levels.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import addFirstNameShort from "../../util/addFirstNameShort.ts";
import {
	CAREER_SUMMARY_STATS,
	extraStats,
	processPlayersHallOfFame,
} from "../../util/processPlayersHallOfFame.ts";
import { userOvr } from "./shared.ts";
import type { Most, MostQuery, PlayersAll } from "./types.ts";

const LIMIT = 100;

const withShownOvr = (p: Player, most: Most): Most => {
	const { ovrRow, ...rest } = most;
	return ovrRow
		? { ...rest, extra: { ...rest.extra, ovr: userOvr(p, ovrRow) } }
		: rest;
};

const getRows = (p: Player, { filter, getValue }: MostQuery) => {
	if (isCollegePlayer(p)) {
		return [];
	}

	if (filter !== undefined && !filter(p)) {
		return [];
	}

	const most = getValue(p);
	if (most === undefined) {
		return [];
	}

	return Array.isArray(most) ? most : [most];
};

const insertRanked = (playersAll: PlayersAll, p: Player, row: Most) => {
	const lastValue = playersAll.at(-1)?.most.value;
	if (
		playersAll.length >= LIMIT &&
		lastValue !== undefined &&
		row.value <= lastValue
	) {
		// Not good enough for the top LIMIT. Ties go to whoever was already in the list, like they would with a stable sort.
		return playersAll;
	}

	playersAll.push({
		...p,
		most: row,
	});
	playersAll.sort((a, b) => b.most.value - a.most.value);
	return playersAll.slice(0, LIMIT);
};

const collectTopPlayers = async (query: MostQuery) => {
	let playersAll: PlayersAll = [];

	for await (const { value: p } of idb.league
		.transaction("players")
		.store.index("draft.year, retiredYear")
		.iterate(IDBKeyRange.bound([-Infinity], [g.get("season") - 1, Infinity]))) {
		for (const row of getRows(p, query)) {
			playersAll = insertRanked(playersAll, p, row);
		}
	}

	return playersAll;
};

const FORMAT_OPTIONS = {
	attrs: [
		"pid",
		"firstName",
		"lastName",
		"draft",
		"retiredYear",
		"statsTids",
		"hof",
		"born",
		"diedYear",
		"jerseyNumber",
		"awards",
	],
	ratings: ["season", "ovr", "pos"],
	stats: ["season", "abbrev", "tid", ...CAREER_SUMMARY_STATS, ...extraStats],
	fuzz: true,
	mergeStats: "totOnly",
} satisfies Parameters<typeof formatAll>[1];

const formatTopPlayers = async (playersAll: PlayersAll) => {
	const playersFiltered = await formatAll(playersAll, FORMAT_OPTIONS);

	// Match up most by index rather than pid, since a player can appear multiple times with different most values. This is safe because with no season or seasonRange, player.formatAll returns every player
	if (playersFiltered.length !== playersAll.length) {
		throw new Error("player.formatAll filtered out some players");
	}
	return playersFiltered.map((p, i) => ({
		...p,
		most: playersAll[i]!.most,
	}));
};

type FormattedPlayers = Awaited<ReturnType<typeof formatTopPlayers>>;

const rankOrdered = async (
	players: FormattedPlayers,
	after: MostQuery["after"],
) => {
	const ranked = [];
	for (const [i, p] of players.entries()) {
		ranked.push({
			...p,
			rank: i + 1,
			most: after ? await after(p.most) : p.most,
		});
	}
	return ranked;
};

const rankPlayers = async (
	players: FormattedPlayers,
	{ after, sortParams }: MostQuery,
) => {
	const ordered = sortParams ? orderBy(players, ...sortParams) : players;
	const ranked = await rankOrdered(ordered, after);
	const processedPlayers = addFirstNameShort(processPlayersHallOfFame(ranked));

	for (const p of processedPlayers) {
		const bestSeasonOverride = p.most?.extra?.bestSeasonOverride;
		if (bestSeasonOverride !== undefined) {
			p.awards = p.awards.filter((row) => row.season === bestSeasonOverride);
		}
	}

	return processedPlayers;
};

export const getMostXPlayers = async (query: MostQuery) => {
	await loadUserScoutingLevel();
	const playersAll = (await collectTopPlayers(query)).map((p) => ({
		...p,
		most: withShownOvr(p, p.most),
	}));
	const players = await formatTopPlayers(playersAll);

	return {
		players: await rankPlayers(players, query),
		stats: CAREER_SUMMARY_STATS,
	};
};

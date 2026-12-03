import { PHASE } from "../../../common/constants.ts";
import getWinner from "../../../common/getWinner.ts";
import type { HeadToHead } from "../../../common/types/game.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";

type GameInput = {
	t0: number;
	t1: number;
	ptsFor: number;
	ptsAgainst: number;
	winner: ReturnType<typeof getWinner>;
};

type RegularRecord = HeadToHead["regularSeason"][number][number];
type PlayoffRecord = HeadToHead["playoffs"][number][number];

const blankRegularRecord = (): RegularRecord => ({
	won: 0,
	lost: 0,
	tied: 0,
	otl: 0,
	otw: 0,
	pts: 0,
	oppPts: 0,
});

const tallyRegularResult = (
	record: RegularRecord,
	winner: GameInput["winner"],
	overtimeLoss: boolean,
) => {
	if (winner === -1) {
		record.tied += 1;
	} else if (winner === 0) {
		record[overtimeLoss ? "otw" : "won"] += 1;
	} else {
		record[overtimeLoss ? "otl" : "lost"] += 1;
	}
};

const addRegularSeasonGame = (
	headToHead: HeadToHead,
	{ t0, t1, ptsFor, ptsAgainst, winner }: GameInput,
	overtimeLoss: boolean,
) => {
	const rows = (headToHead.regularSeason[t0] ??= {});
	const record = (rows[t1] ??= blankRegularRecord());
	tallyRegularResult(record, winner, overtimeLoss);
	record.pts += ptsFor;
	record.oppPts += ptsAgainst;
};

type PlayoffRows = HeadToHead["playoffs"][number];

const blankPlayoffRecord = (round: number): PlayoffRecord => ({
	round,
	result: undefined,
	won: 0,
	lost: 0,
	pts: 0,
	oppPts: 0,
});

const findOrCreatePlayoffRecord = (
	rows: PlayoffRows,
	t1: number,
	playoffRound: number | undefined,
) => {
	if (rows[t1] || playoffRound === undefined) {
		return rows[t1];
	}
	const record = blankPlayoffRecord(playoffRound);
	rows[t1] = record;
	return record;
};

// Returns false when there is no playoff series to attribute the game to. In some weird cases (like game in schedule still after playoffs end) this can happen. Maybe would be better to make this a hard error and prevent this from ever happening, but headToHead is just not that important of a feature.
const addPlayoffGame = (
	headToHead: HeadToHead,
	{ t0, t1, ptsFor, ptsAgainst, winner }: GameInput,
	playoffRound: number | undefined,
	seriesResult: "won" | "lost" | undefined,
) => {
	const rows = (headToHead.playoffs[t0] ??= {});
	const record = findOrCreatePlayoffRecord(rows, t1, playoffRound);
	if (!record) {
		return false;
	}

	record[winner === 0 ? "won" : "lost"] += 1;
	record.pts += ptsFor;
	record.oppPts += ptsAgainst;

	record.result = seriesResult ?? record.result;
	return true;
};

const getSeriesResult = (
	seriesWinner: number | undefined,
	tids: [number, number],
	i: 0 | 1,
	j: 0 | 1,
) => {
	if (seriesWinner === tids[i]) {
		return "won";
	}
	if (seriesWinner === tids[j]) {
		return "lost";
	}
	return undefined;
};

type AddGameArgs = {
	tids: [number, number];
	pts: [number, number];
	sPts: [number, number] | undefined;
	overtime: boolean;
	playoffRound?: number;
	seriesWinner?: number;
	season?: number;
	playoffs?: boolean;
};

const getGameInput = ({ tids, pts, sPts }: AddGameArgs) => {
	const i: 0 | 1 = tids[0] <= tids[1] ? 0 : 1;
	const j: 0 | 1 = i === 0 ? 1 : 0;
	const t0 = tids[i];
	const t1 = tids[j];

	// All-Star Game
	if (t0 < 0 || t1 < 0) {
		return undefined;
	}

	const ptsFor = pts[i];
	const ptsAgainst = pts[j];
	const winner = getWinner([
		{ pts: ptsFor, sPts: sPts?.[i] },
		{ pts: ptsAgainst, sPts: sPts?.[j] },
	]);
	return { game: { t0, t1, ptsFor, ptsAgainst, winner }, i, j };
};

const loadHeadToHead = async (season: number): Promise<HeadToHead> =>
	(await idb.cache.headToHeads.get(season)) ?? {
		season,
		regularSeason: {},
		playoffs: {},
	};

type ResolvedArgs = AddGameArgs & { season: number; playoffs: boolean };

// Returns false when the game is not recorded
const applyGame = (
	headToHead: HeadToHead,
	args: ResolvedArgs,
	{ game, i, j }: NonNullable<ReturnType<typeof getGameInput>>,
) => {
	if (!args.playoffs) {
		const overtimeLoss = args.overtime && g.get("otl", args.season);
		addRegularSeasonGame(headToHead, game, overtimeLoss);
		return true;
	}
	const seriesResult = getSeriesResult(args.seriesWinner, args.tids, i, j);
	return addPlayoffGame(headToHead, game, args.playoffRound, seriesResult);
};

const addGame = async (rawArgs: AddGameArgs) => {
	const args: ResolvedArgs = {
		...rawArgs,
		season: rawArgs.season ?? g.get("season"),
		playoffs: rawArgs.playoffs ?? g.get("phase") === PHASE.PLAYOFFS,
	};
	const headToHead = await loadHeadToHead(args.season);

	const input = getGameInput(args);
	if (!input || !applyGame(headToHead, args, input)) {
		return;
	}

	await idb.cache.headToHeads.put(headToHead);
};

export default addGame;

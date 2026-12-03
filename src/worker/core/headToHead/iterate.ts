import type { HeadToHead } from "../../../common/types/game.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";

const blankInfo = (tid: number, tid2: number, season: number) => ({
	tid,
	tid2,
	season,
	won: 0,
	lost: 0,
	tied: 0,
	otl: 0,
	pts: 0,
	oppPts: 0,
	seriesWon: 0,
	seriesLost: 0,
	finalsWon: 0,
	finalsLost: 0,
});

type Info = ReturnType<typeof blankInfo>;
type IterateType = "regularSeason" | "playoffs" | "combined";
type IterateOptions = {
	tid: number | "all";
	type: IterateType;
	season: number | "all";
};

const includesRegularSeason = (type: IterateType) =>
	type === "regularSeason" || type === "combined";

const includesPlayoffs = (type: IterateType) =>
	type === "playoffs" || type === "combined";

type Score = {
	won: number;
	lost: number;
	otl?: number;
	pts: number;
	oppPts: number;
};

const addScore = (info: Info, score: Score) => {
	info.won += score.won;
	info.lost += score.lost;
	info.otl += score.otl ?? 0;
	info.pts += score.pts;
	info.oppPts += score.oppPts;
};

// The first tid of a pair is the one the record is stored under, so the other row sees it flipped
const findRecord = <T>(
	table: Record<number, Record<number, T> | undefined>,
	tid: number,
	tid2: number,
) => {
	const rowIsFirstTid = tid < tid2;
	const record = rowIsFirstTid ? table[tid]?.[tid2] : table[tid2]?.[tid];
	return { record, rowIsFirstTid };
};

type RegularRecord = HeadToHead["regularSeason"][number][number];
type PlayoffRecord = HeadToHead["playoffs"][number][number];

const orientRegular = (r: RegularRecord, flip: boolean): Score =>
	flip
		? {
				won: r.lost + r.otl,
				lost: r.won,
				otl: r.otw,
				pts: r.oppPts,
				oppPts: r.pts,
			}
		: {
				won: r.won + r.otw,
				lost: r.lost,
				otl: r.otl,
				pts: r.pts,
				oppPts: r.oppPts,
			};

const orientPlayoff = (r: PlayoffRecord, flip: boolean): Score =>
	flip
		? { won: r.lost, lost: r.won, pts: r.oppPts, oppPts: r.pts }
		: { won: r.won, lost: r.lost, pts: r.pts, oppPts: r.oppPts };

const flipResult = (result: PlayoffRecord["result"]) => {
	if (result === undefined) {
		return undefined;
	}
	return result === "won" ? "lost" : "won";
};

const addRegularSeasonRecord = (
	info: Info,
	headToHead: HeadToHead,
	tid: number,
	tid2: number,
) => {
	const { record, rowIsFirstTid } = findRecord(
		headToHead.regularSeason,
		tid,
		tid2,
	);
	if (!record) {
		return false;
	}

	info.tied += record.tied;
	addScore(info, orientRegular(record, rowIsFirstTid));
	return true;
};

const addSeriesOutcome = (
	info: Info,
	outcome: "won" | "lost" | undefined,
	isFinals: boolean,
) => {
	if (outcome === "won") {
		info.seriesWon += 1;
		info.finalsWon += isFinals ? 1 : 0;
	} else if (outcome === "lost") {
		info.seriesLost += 1;
		info.finalsLost += isFinals ? 1 : 0;
	}
};

const addPlayoffRecord = (
	info: Info,
	headToHead: HeadToHead,
	tid: number,
	tid2: number,
	numPlayoffRounds: number,
) => {
	const { record, rowIsFirstTid } = findRecord(headToHead.playoffs, tid, tid2);
	if (!record) {
		return false;
	}

	addScore(info, orientPlayoff(record, rowIsFirstTid));
	const outcome = rowIsFirstTid ? flipResult(record.result) : record.result;
	addSeriesOutcome(info, outcome, numPlayoffRounds - 1 === record.round);
	return true;
};

const collectInfo = (
	headToHead: HeadToHead,
	tid: number,
	tid2: number,
	type: IterateType,
) => {
	const numPlayoffRounds = g.get(
		"numGamesPlayoffSeries",
		headToHead.season,
	).length;
	const info = blankInfo(tid, tid2, headToHead.season);
	const regular =
		includesRegularSeason(type) &&
		addRegularSeasonRecord(info, headToHead, tid, tid2);
	const playoffs =
		includesPlayoffs(type) &&
		addPlayoffRecord(info, headToHead, tid, tid2, numPlayoffRounds);
	return regular || playoffs ? info : undefined;
};

const processHeadToHeadTeam = (
	headToHead: HeadToHead,
	tid2: number,
	type: IterateType,
	cb: (info: Info) => void,
) => {
	for (let tid = 0; tid < g.get("numTeams"); tid++) {
		const info =
			tid === tid2 ? undefined : collectInfo(headToHead, tid, tid2, type);
		if (info) {
			cb(info);
		}
	}
};

const processHeadToHead = (
	headToHead: HeadToHead,
	options: IterateOptions,
	cb: (info: Info) => void,
) => {
	if (options.tid === "all") {
		for (let tid2 = 0; tid2 < g.get("numTeams"); tid2++) {
			processHeadToHeadTeam(headToHead, tid2, options.type, cb);
		}
	} else {
		processHeadToHeadTeam(headToHead, options.tid, options.type, cb);
	}
};

const processStoredSeasons = async (
	options: IterateOptions,
	currentSeason: number,
	cb: (info: Info) => void,
) => {
	const key =
		options.season === "all" ? undefined : IDBKeyRange.only(options.season);

	for await (const { value: headToHead } of idb.league
		.transaction("headToHeads")
		.store.iterate(key)) {
		// We'll do this later, from cache
		if (headToHead.season !== currentSeason) {
			processHeadToHead(headToHead, options, cb);
		}
	}
};

const iterate2 = async (options: IterateOptions, cb: (info: Info) => void) => {
	const currentSeason = g.get("season");
	await processStoredSeasons(options, currentSeason, cb);

	if (options.season === "all" || options.season === currentSeason) {
		const headToHead = await idb.cache.headToHeads.get(currentSeason);
		if (headToHead) {
			processHeadToHead(headToHead, options, cb);
		}
	}
};

export default iterate2;

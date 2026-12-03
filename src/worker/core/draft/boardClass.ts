import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import college from "../college/index.ts";
import { getConsensusValue } from "../player/teamPerception.ts";
import updateOvrMeanStd from "../player/updateOvrMeanStd.ts";

// About two drafts of players, deeper than anyone will rank
const CLASS_DEPTH = 400;
const RETURNING = "return";

export type BoardClass = {
	inCollege: boolean;
	// Still available, best first by public opinion
	available: Player[];
	drafted: Player[];
};

// The draft the board plans for: this season's until it is made, then next season's
export const boardDraftYear = () =>
	g.get("phase") > PHASE.DRAFT ? g.get("season") + 1 : g.get("season");

// The public board while the class is still in college, without the players expected to go back
const collegeClass = async (draftYear: number): Promise<Player[]> => {
	const board = await college.draftBoard();
	if (board.season !== draftYear) {
		return [];
	}
	const leaving = board.entries
		.filter((entry) => entry.standing !== RETURNING)
		.slice(0, CLASS_DEPTH);
	const rows = await college.userPlayers.getAll(leaving.map((e) => e.p.pid));
	const byPid = new Map(rows.map((p) => [p.pid, p]));
	return leaving.flatMap((e) => {
		const p = byPid.get(e.p.pid);
		return p ? [college.asProspect(p)] : [];
	});
};

const proClass = async (draftYear: number) => {
	const players = await idb.cache.players.indexGetAll(
		"playersByDraftYearRetiredYear",
		[[draftYear], [draftYear, Infinity]],
	);
	await updateOvrMeanStd();
	const values = new Map(players.map((p) => [p.pid, getConsensusValue(p)]));
	const available = players
		.filter((p) => p.tid === PLAYER.UNDRAFTED)
		.sort((a, b) => values.get(b.pid)! - values.get(a.pid)!)
		.slice(0, CLASS_DEPTH);
	const drafted = players.filter(
		(p) => p.tid >= 0 && p.draft.year === draftYear && p.draft.round > 0,
	);
	return { available, drafted };
};

export const loadBoardClass = async (
	draftYear: number,
): Promise<BoardClass> => {
	if (college.draft.classComesFromCollege(draftYear)) {
		return {
			inCollege: true,
			available: await collegeClass(draftYear),
			drafted: [],
		};
	}
	return { inCollege: false, ...(await proClass(draftYear)) };
};

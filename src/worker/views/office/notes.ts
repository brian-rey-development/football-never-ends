import formatScoreWithShootout from "../../../common/formatScoreWithShootout.ts";
import type { DraftPick } from "../../../common/types/draft.ts";
import type { Game } from "../../../common/types/game.ts";
import type { Player } from "../../../common/types/player.ts";
import type { TeamSeason } from "../../../common/types/team.ts";
import type { OfficeNote } from "../../../common/officeTypes.ts";
import { idb } from "../../db/idb.ts";
import helpers from "../../util/helpers.ts";
import { getTeamInfoBySeason } from "../../util/getTeamInfoBySeason.ts";
import type { FlaggedCollegePlayer } from "../../../common/collegeFlaggedTypes.ts";
import { flaggedCollegeRows } from "../collegeFlagged.ts";
import { pickDesc } from "../../util/pickDesc.ts";

const slugAt = async (tid: number, season: number) =>
	`${(await getTeamInfoBySeason(tid, season))?.abbrev ?? tid}_${tid}`;

const playerNote = (p: Player): OfficeNote => ({
	key: `player-${p.pid}`,
	kind: "player",
	title: `${p.firstName} ${p.lastName}`,
	sub: p.ratings.at(-1)?.pos ?? "",
	note: p.note ?? "",
	link: ["player", p.pid],
});

// A player still in college is told apart by his program and class, and opens his college page
const collegeNote = (p: FlaggedCollegePlayer): OfficeNote => ({
	key: `player-${p.pid}`,
	kind: "player",
	title: `${p.firstName} ${p.lastName}`,
	sub: [p.pos, p.program.abbrev, p.classLabel].join(", "),
	note: p.note ?? "",
	link: ["college_player", p.pid],
});

const teamSeasonNote = async (ts: TeamSeason): Promise<OfficeNote> => ({
	key: `teamSeason-${ts.tid}-${ts.season}`,
	kind: "teamSeason",
	title: `${ts.season} ${ts.region} ${ts.name}`,
	sub: helpers.formatRecord(ts),
	note: ts.note ?? "",
	link: ["roster", await slugAt(ts.tid, ts.season), ts.season],
});

const draftPickNote = async (dp: DraftPick): Promise<OfficeNote> => ({
	key: `draftPick-${dp.dpid}`,
	kind: "draftPick",
	title: await pickDesc(dp, "short"),
	sub: "Draft pick",
	note: dp.note ?? "",
	link: ["draft_picks"],
});

const gameNote = async (game: Game): Promise<OfficeNote> => {
	const [home, away] = game.teams;
	const homeInfo = await getTeamInfoBySeason(home.tid, game.season);
	const awayInfo = await getTeamInfoBySeason(away.tid, game.season);
	return {
		key: `game-${game.gid}`,
		kind: "game",
		title: `${awayInfo?.abbrev ?? away.tid} at ${homeInfo?.abbrev ?? home.tid}, ${game.season}`,
		sub: formatScoreWithShootout(home, away),
		note: game.note ?? "",
		link: [
			"game_log",
			await slugAt(home.tid, game.season),
			game.season,
			game.gid,
		],
	};
};

// Every note the user has written, wherever it lives, so the office is the one place to read them back
export const officeNotes = async (): Promise<OfficeNote[]> => {
	const [players, teamSeasons, draftPicks, games] = await Promise.all([
		idb.merged.players.getAll({ note: true }),
		idb.merged.teamSeasons.getAll({ note: true }),
		idb.merged.draftPicks.getAll({ note: true }),
		idb.merged.games.getAll({ note: true }),
	]);
	return [
		...players.map(playerNote),
		...(await flaggedCollegeRows("note")).map(collegeNote),
		...(await Promise.all(teamSeasons.map(teamSeasonNote))),
		...(await Promise.all(draftPicks.map(draftPickNote))),
		...(await Promise.all(games.map(gameNote))),
	];
};

export const countNotes = async () => {
	const counts = await Promise.all([
		idb.merged.players.getAll({ note: true }),
		idb.merged.teamSeasons.getAll({ note: true }),
		idb.merged.draftPicks.getAll({ note: true }),
		idb.merged.games.getAll({ note: true }),
	]);
	const college = await flaggedCollegeRows("note");
	return counts.reduce((sum, rows) => sum + rows.length, college.length);
};

import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import { posRatings } from "../../common/posRatings.ts";
import type { PlayerStatAttr } from "../../common/types/playerFormat.ts";
import type { RatingKey } from "@fne/football";
import { defineView } from "../util/defineView.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import type { RouteParams } from "@fne/contract";
import helpers from "../util/helpers.ts";
import { validateTeam } from "../util/processInputs.ts";
import { validateSeasonType } from "../util/processInputs.ts";
import { getFootballDepth } from "./footballDepth/index.ts";
import { formatAll } from "../core/player/format/index.ts";
import getDepthPlayers from "../core/team/getDepthPlayers.ts";

const processInputs = (params: RouteParams<"depth">) => {
	// Fix broken links
	if (params.team === "FA" || params.team === "FA_-1") {
		// https://stackoverflow.com/a/59923262/786644
		const returnValue = {
			redirectUrl: helpers.leagueUrl(["free_agents"]),
		};
		return returnValue;
	}

	if (params.team === "DP" || params.team === "DP_-2") {
		// https://stackoverflow.com/a/59923262/786644
		const returnValue = {
			redirectUrl: helpers.leagueUrl(["draft_scouting"]),
		};
		return returnValue;
	}

	const tid = validateTeam(params.team);
	const DEFAULT_POS = "QB";

	const pos = params.pos ?? DEFAULT_POS;

	return { playoffs: validateSeasonType(params.playoffs), pos, tid };
};

const defenseStats: PlayerStatAttr[] = [
	"defTckSolo",
	"defTckAst",
	"defTck",
	"defTckLoss",
	"defSk",
	"defSft",
	"defPssDef",
	"defInt",
	"defIntYds",
	"defIntTD",
	"defIntLng",
	"defFmbFrc",
	"defFmbRec",
	"defFmbYds",
	"defFmbTD",
];
const stats: Record<string, PlayerStatAttr[]> = {
	QB: [
		"pssCmp",
		"pss",
		"cmpPct",
		"pssYds",
		"pssTD",
		"pssInt",
		"pssSk",
		"pssSkYds",
		"qbRat",
		"fmbLost",
	],
	RB: [
		"rus",
		"rusYds",
		"rusYdsPerAtt",
		"rusLng",
		"rusTD",
		"tgt",
		"rec",
		"recYds",
		"recYdsPerRec",
		"recTD",
		"recLng",
		"fmbLost",
	],
	WR: ["tgt", "rec", "recYds", "recYdsPerRec", "recTD", "recLng", "fmbLost"],
	TE: ["tgt", "rec", "recYds", "recYdsPerRec", "recTD", "recLng", "fmbLost"],
	OL: ["pbw", "pba", "pbwr", "rbw", "rba", "rbwr", "skAlw", "skAlwPct"],
	DL: defenseStats,
	LB: defenseStats,
	CB: defenseStats,
	S: defenseStats,
	K: [
		"fg",
		"fga",
		"fgPct",
		"fgLng",
		"xp",
		"xpa",
		"xpPct",
		"kickingPts",
		"ko",
		"koYds",
		"koYdsPerAtt",
		"koTB",
		"koTBPct",
		"ok",
		"okRec",
		"okRecPct",
	],
	P: [
		"pnt",
		"pntYdsPerAtt",
		"pntLng",
		"pntTB",
		"pntTBPct",
		"pntIn20",
		"pntIn20Pct",
		"pntBlk",
	],
	KR: ["kr", "krYds", "krYdsPerAtt", "krLng", "krTD"],
	PR: ["pr", "prYds", "prYdsPerAtt", "prLng", "prTD"],
};

export default defineView({
	id: "depth",
	processInputs,
	load: async ({
		inputs: { playoffs, pos, tid },
		updateEvents,
		prevInputs,
	}) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("gameSim") ||
			updateEvents.has("playerMovement") ||
			updateEvents.has("gameAttributes") ||
			updateEvents.has("team") ||
			pos !== prevInputs?.pos ||
			playoffs !== prevInputs?.playoffs ||
			tid !== prevInputs?.tid
		) {
			const pos2 = pos;

			const editable = tid === g.get("userTid") && !g.get("spectator");
			const ratings: RatingKey[] = [
				...(["hgt", "stre", "spd", "endu"] as const),
				...posRatings(pos2),
			];
			const playersAll = await idb.cache.players.indexGetAll(
				"playersByTid",
				tid,
			);
			const players = addFirstNameShort(
				await formatAll(playersAll, {
					attrs: ["pid", "firstName", "lastName", "age", "injury", "watch"],
					ratings: ["skills", "pos", "ovr", "pot", "ovrs", "pots", ...ratings],
					seasonType: playoffs,
					stats: [...stats[pos2]!, "jerseyNumber"],
					season: g.get("season"),
					showNoStats: true,
					showRookies: true,
					fuzz: true,
				}),
			);

			// Sort players based on current depth chart
			const t = await idb.cache.teams.get(tid);

			if (!t || !t.depth) {
				throw new Error("Missing depth");
			}

			const depthPlayers = getDepthPlayers(t.depth, players);

			const stats2: string[] = stats[pos2] ?? [];

			const players2 = depthPlayers[pos2] ?? [];

			let multiplePositionsWarning: string | undefined;

			return {
				editable,
				footballDepth: await getFootballDepth(tid, pos2),
				keepRosterSorted: t.keepRosterSorted,
				multiplePositionsWarning,
				pos: pos2,
				players: players2,
				playoffs,
				ratings,
				stats: stats2,
				tid,
			};
		}
	},
});

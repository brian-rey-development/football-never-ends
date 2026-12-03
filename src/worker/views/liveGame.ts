import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import {
	makeAbbrevsUnique,
	setTeamInfo,
	type TeamSeasonOverride,
} from "./gameLog.ts";
import type { AllStars } from "../../common/types/allStar.ts";
import type { Game } from "../../common/types/game.ts";
import { defineView, viewContext } from "../util/defineView.ts";
import { PHASE } from "../../common/constants.ts";
import { STARTING_NUM_TIMEOUTS } from "@fne/football";
import { formatClock } from "../../common/formatClock.ts";
import { getPeriodName } from "../../common/getPeriodName.ts";
import type { RouteParams } from "@fne/contract";
import {
	type PlayByPlayEvent,
	type PlayByPlayEventOutput,
	type PlayByPlayEventScore,
	type TeamNum,
	isAllStarTid,
} from "@fne/football";

// A saved game with the fields the live playback fills in as it goes
type LiveSimTeam = Game["teams"][number] & {
	abbrev: string;
	region: string;
	name: string;
	colors: [string, string, string];
	won: number;
	lost: number;
	ptsQtrs: number[];
	timeouts: number;
};

type LiveSimBoxScore = Omit<Game, "teams"> & {
	teams: [LiveSimTeam, LiveSimTeam];
	shootout?: boolean;
	overtime: string;
	quarter: string;
	quarterShort: string;
	time: string;
	gameOver: boolean;
	numPeriods: number;
	possession: TeamNum | undefined;
	scoringSummary: PlayByPlayEventScore[];
	exhibition?: boolean;
};
import { updateRecordForGameResult } from "../../common/updateRecordForGameResult.ts";
import { loadPictures, type PlayerPictures } from "../util/playerPictures.ts";
import playerStats from "../core/player/stats.ts";
import teamStats from "../core/team/stats.ts";

const processInputs = (params: RouteParams<"liveGame">, ctxBBGM: unknown) => {
	const { fromAction, gidOneGame, playByPlay } = viewContext<{
		fromAction?: boolean;
		gidOneGame?: number;
		playByPlay?: PlayByPlayEvent<PlayByPlayEventOutput>[];
	}>(ctxBBGM);
	const obj: {
		fromAction: boolean;
		gid?: number;
		playByPlay?: PlayByPlayEvent<PlayByPlayEventOutput>[];
	} = {
		fromAction: !!fromAction,
	};

	if (playByPlay !== undefined) {
		obj.gid = gidOneGame;
		obj.playByPlay = playByPlay;
	}

	return obj;
};

export const boxScoreToLiveSim = async ({
	allStars,
	boxScore,
	confetti,
	playByPlay,
	teamSeasonOverrides,
	pictures,
}: {
	pictures?: PlayerPictures;
	allStars: AllStars | undefined;
	boxScore: Game;
	confetti: boolean;
	playByPlay: PlayByPlayEvent<PlayByPlayEventOutput>[];
	teamSeasonOverrides?: [TeamSeasonOverride, TeamSeasonOverride];
}) => {
	const otl = g.get("otl", "current");

	// Stats to set to 0
	const resetStatsPlayer = [...playerStats.raw];
	if (playerStats.byPos) {
		resetStatsPlayer.push(...playerStats.byPos);
	}
	const resetStatsTeam = [...teamStats.raw];
	if (teamStats.byPos) {
		resetStatsTeam.push(...teamStats.byPos);
	}

	// The fields the type adds are all set below, before the box score leaves this function
	const initialBoxScore = boxScore as LiveSimBoxScore;

	initialBoxScore.overtime = "";
	initialBoxScore.quarter = "";

	// Initialize quarterShort so there is something to display immediately
	initialBoxScore.quarterShort =
		initialBoxScore.numPeriods === 0
			? "OT"
			: `${getPeriodName(initialBoxScore.numPeriods, true)}1`;

	const clock = g.get("quarterLength");
	initialBoxScore.time = formatClock(clock);
	initialBoxScore.gameOver = false;
	delete initialBoxScore.shootout;

	for (const i of [0, 1] as const) {
		const t = initialBoxScore.teams[i];

		// Fix records, taking out result of this game
		updateRecordForGameResult(t, initialBoxScore, otl, -1);

		await setTeamInfo(
			t,
			i,
			allStars,
			initialBoxScore,
			teamSeasonOverrides?.[i],
		);
		t.ptsQtrs = [];

		for (const stat of resetStatsTeam) {
			if (Object.hasOwn(t, stat)) {
				Object.assign(t, { [stat]: 0 });
			}
		}

		// Special reset of shootout stats to undefined, since that is used in the UI to identify if we're in a shootout yet
		delete t.sPts;
		delete t.sAtt;

		for (const p of t.players) {
			// Fix for players who were hurt this game - don't show right away! And handle players playing through an injury who were injured again.
			if (p.injury.newThisGame) {
				p.injury = p.injuryAtStart
					? {
							...p.injuryAtStart,
							playingThrough: true,
						}
					: {
							type: "Healthy",
							gamesRemaining: 0,
						};
			}

			for (const stat of resetStatsPlayer) {
				if (Object.hasOwn(p, stat)) {
					Object.assign(p, { [stat]: 0 });
				}
			}
		}
	}
	makeAbbrevsUnique(initialBoxScore.teams);

	// Build up scoringSummary from events, to handle deleting a score due to penalty
	initialBoxScore.scoringSummary = [];

	initialBoxScore.teams[0].timeouts = STARTING_NUM_TIMEOUTS;
	initialBoxScore.teams[1].timeouts = STARTING_NUM_TIMEOUTS;

	return {
		confetti,
		events: playByPlay,
		initialBoxScore,
		otl,
		pictures,
		quarterLength: g.get("quarterLength"),
	};
};

export default defineView({
	id: "liveGame",
	processInputs,
	load: async ({ inputs, updateEvents }) => {
		const redirectToMenu = {
			redirectUrl: helpers.leagueUrl(["daily_schedule"]),
		};

		if (updateEvents.has("firstRun") && !inputs.fromAction) {
			return redirectToMenu;
		}

		if (
			inputs.gid !== undefined &&
			inputs.playByPlay !== undefined &&
			inputs.playByPlay.length > 0
		) {
			const boxScoreRaw = await idb.merged.games.get(inputs.gid);

			if (!boxScoreRaw) {
				throw new Error("Invalid gid");
			}

			// Copy because boxScoreToLiveSim modifies the box score
			const boxScore = helpers.deepCopy(boxScoreRaw);

			const allStarGame = isAllStarTid(boxScore.teams[0].tid);
			let allStars;

			if (allStarGame) {
				allStars = await idb.cache.allStars.get(g.get("season"));

				if (!allStars) {
					return redirectToMenu;
				}
			}

			let confetti = false;
			if (
				boxScore.playoffs &&
				boxScore.numGamesToWinSeries !== undefined &&
				g.get("phase") >= PHASE.PLAYOFFS
			) {
				const playoffSeries = await idb.cache.playoffSeries.get(
					g.get("season"),
				);
				if (playoffSeries) {
					const finalRound = playoffSeries.series.at(-1);
					if (finalRound?.length === 1) {
						const finalMatchup = finalRound[0]!;
						if (
							(finalMatchup.home.tid === boxScore.teams[0].tid &&
								finalMatchup.away?.tid === boxScore.teams[1].tid) ||
							(finalMatchup.home.tid === boxScore.teams[1].tid &&
								finalMatchup.away?.tid === boxScore.teams[0].tid)
						) {
							const maxWon = Math.max(
								finalMatchup.home.won,
								finalMatchup.away?.won ?? 0,
							);
							if (maxWon >= boxScore.numGamesToWinSeries) {
								confetti = true;
							}
						}
					}
				}
			}

			return boxScoreToLiveSim({
				allStars,
				boxScore,
				confetti,
				playByPlay: inputs.playByPlay,
				pictures: await loadPictures(boxScore.teams),
			});
		}
	},
});

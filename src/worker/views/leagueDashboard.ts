import type { PlayerInjury } from "@fne/football";
import type { FaceConfig } from "facesjs";
import { withUserGm } from "../core/league/userGm.ts";
import { PHASE, PLAYER } from "../../common/constants.ts";
import { updateOfficeDesk } from "./office/desk.ts";
import { updateOwnerGoals } from "./office/ownerGoals.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import type { Game } from "../../common/types/game.ts";
import type { Player } from "../../common/types/player.ts";
import { defineView, type ViewArgs } from "../util/defineView.ts";
import { processEvents } from "./news.ts";
import { getMaxPlayoffSeed } from "./standings.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import {
	ORDER_TEAMS_SEASON_ATTRS,
	ORDER_TEAMS_STATS,
	orderTeams,
} from "../util/orderTeams.ts";
import { getNumericStat } from "../../common/statValue.ts";
import { getUpcomingInfo } from "./schedule.ts";
import { getProcessedGames } from "../util/getProcessedGames.ts";
import { orderBy } from "../../common/utils.ts";
import {
	postseasonPath,
	type PostseasonPath,
} from "../../common/postseasonPath.ts";
import { augmentPlayIns, augmentSeries } from "../util/augmentPlayoffs.ts";
import { formatAll } from "../core/player/format/index.ts";
import { loadUserScoutingLevel } from "../core/scouting/estimate/levels.ts";
import { getPlayoffsByConf } from "../core/season/getPlayoffsByConf.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";
import getPayroll from "../core/team/getPayroll.ts";

const updateInbox = async ({ updateEvents }: ViewArgs) => {
	if (updateEvents.has("firstRun") || updateEvents.has("newPhase")) {
		const messages = await idb.merged.messages.getAll({ limit: 2 });
		messages.reverse();
		return {
			messages: messages.map((message) => ({
				mid: message.mid,
				read: message.read,
				year: message.year,
				from: message.from,
			})),
		};
	}
};

const updateTeam = async ({ updateEvents }: ViewArgs) => {
	if (
		updateEvents.has("firstRun") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("playerMovement") ||
		updateEvents.has("newPhase")
	) {
		const t = await idb.cache.teams.get(g.get("userTid"));
		const latestSeason = await idb.cache.teamSeasons.indexGet(
			"teamSeasonsBySeasonTid",
			[g.get("season"), g.get("userTid")],
		);

		const playoffRoundsWon = latestSeason?.playoffRoundsWon ?? -1;
		const playoffsByConf = await getPlayoffsByConf(g.get("season"));
		const numPlayoffRounds = g.get("numGamesPlayoffSeries", "current").length;
		const roundsWonText = helpers.upperCaseFirstLetter(
			helpers.roundsWonText({
				playoffRoundsWon,
				numPlayoffRounds,
				playoffsByConf,
			}),
		);

		return {
			region: t?.region ?? "",
			name: t?.name ?? "",
			won: latestSeason?.won ?? 0,
			lost: latestSeason?.lost ?? 0,
			tied: latestSeason?.tied ?? 0,
			otl: latestSeason?.otl ?? 0,
			cash: latestSeason ? latestSeason.cash : 0,
			playoffRoundsWon,
			roundsWonText,
		};
	}
};

const updatePayroll = async ({ updateEvents }: ViewArgs) => {
	if (updateEvents.has("firstRun") || updateEvents.has("playerMovement")) {
		const payroll = await getPayroll(g.get("userTid"));
		return {
			payroll, // [millions of dollars]
		};
	}
};

const updateTeams = async ({ updateEvents }: ViewArgs) => {
	if (
		updateEvents.has("firstRun") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("playerMovement") ||
		updateEvents.has("newPhase")
	) {
		const stats = [
			"ptsPerGame",
			"oppPtsPerGame",
			"pssYdsPerGame",
			"rusYdsPerGame",
		] as const;
		const statNames = ["Points", "Allowed", "PssYds", "RusYds"];
		const teams = await getFormattedAll({
			attrs: ["tid"],
			seasonAttrs: [...ORDER_TEAMS_SEASON_ATTRS, "att", "revenue", "profit"],
			stats: ["pts", "oppPts", "gp", ...stats] as const,
			season: g.get("season"),
			showNoStats: true,
		});
		const t = teams.find((t2) => t2.tid === g.get("userTid"));
		const cid = t !== undefined ? t.seasonAttrs.cid : undefined;
		let att = 0;
		let rank = 1;
		let revenue = 0;
		let profit = 0;
		let teamStats: {
			name: string;
			rank: number;
			stat: string;
			value: number;
			// The league average, over every team, and how many teams the rank is among
			avg: number;
			count: number;
		}[] = [];

		const playoffsByConf = await getPlayoffsByConf(g.get("season"));
		const teamsRank = await orderTeams(
			teams.filter(
				(t) => playoffsByConf === false || t.seasonAttrs.cid === cid,
			),
			teams,
		);

		for (const t2 of teamsRank) {
			if (playoffsByConf === false || t2.seasonAttrs.cid === cid) {
				if (t2.tid === g.get("userTid")) {
					teamStats = stats.map((stat, i) => {
						return {
							name: statNames[i]!,
							rank: 0,
							stat,
							value: t2.stats[stat],
							avg:
								teams.reduce((sum, team) => sum + team.stats[stat], 0) /
								Math.max(teams.length, 1),
							count: teams.length,
						};
					});
					att = t2.seasonAttrs.att;
					revenue = t2.seasonAttrs.revenue;
					profit = t2.seasonAttrs.profit;
					break;
				} else {
					rank += 1;
				}
			}
		}

		for (const stat of stats) {
			teams.sort((a, b) => b.stats[stat] - a.stats[stat]);

			for (const [j, t] of teams.entries()) {
				if (t.tid === g.get("userTid")) {
					const entry = teamStats.find((teamStat) => teamStat.stat === stat);

					if (entry) {
						entry.rank = j + 1;

						if (stat.startsWith("opp")) {
							entry.rank = teams.length + 1 - entry.rank;
						}
					}

					break;
				}
			}
		}

		return {
			att,
			rank,
			revenue,
			profit,
			teamStats,
		};
	}
};

const updatePlayers = async ({ updateEvents }: ViewArgs) => {
	if (
		updateEvents.has("firstRun") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("playerMovement") ||
		updateEvents.has("newPhase")
	) {
		const startersStats = ["gp", "keyStats", "av"] as const;
		const leaderStats = ["pssYds", "rusYds", "recYds"] as const;
		const playersAll = await idb.cache.players.indexGetAll("playersByTid", [
			PLAYER.FREE_AGENT,
			Infinity,
		]);

		// League leaders
		const leaderPlayers = await formatAll(playersAll, {
			attrs: ["pid", "firstName", "lastName", "abbrev", "tid"],
			stats: leaderStats,
			season: g.get("season"),
			showNoStats: true,
			showRookies: true,
			mergeStats: "totOnly",
		});

		const leagueLeaders: {
			abbrev: string;
			firstName: string;
			lastName: string;
			pid: number;
			stat: string;
			tid: number;
			value: number;
		}[] = [];

		for (const stat of leaderStats) {
			if (leaderPlayers[0]) {
				leaderPlayers.sort(
					(a, b) =>
						(getNumericStat(b.stats[stat]) ?? 0) -
						(getNumericStat(a.stats[stat]) ?? 0),
				);
				leagueLeaders.push({
					abbrev: leaderPlayers[0].abbrev,
					firstName: leaderPlayers[0].firstName,
					lastName: leaderPlayers[0].lastName,
					pid: leaderPlayers[0].pid,
					stat,
					tid: leaderPlayers[0].tid,
					value: getNumericStat(leaderPlayers[0].stats[stat]) ?? 0,
				});
			} else {
				leagueLeaders.push({
					abbrev: g.get("teamInfoCache")[g.get("userTid")]!.abbrev,
					firstName: "",
					lastName: "",
					pid: 0,
					stat,
					tid: g.get("userTid"),
					value: 0,
				});
			}
		}

		const userPlayers = addFirstNameShort(
			await formatAll(
				playersAll.filter((p) => p.tid === g.get("userTid")),
				{
					attrs: [
						"pid",
						"firstName",
						"lastName",
						"age",
						"contract",
						"draft",
						"rosterOrder",
						"injury",
						"watch",
						"jerseyNumber",
						"awards",
						"face",
						"imgURL",
					],
					ratings: ["ovr", "pot", "dovr", "dpot", "skills", "pos"],
					stats: [...startersStats, ...leaderStats, "yearsWithTeam"],
					season: g.get("season"),
					showNoStats: true,
					showRookies: true,
					fuzz: true,
					tid: g.get("userTid"),
				},
			),
		);
		for (const p of userPlayers) {
			p.awards = p.awards.filter(
				(award: Player["awards"][number]) => award.season === g.get("season"),
			);
		}

		// Team leaders
		const teamLeaders: {
			firstName: string;
			firstNameShort: string;
			lastName: string;
			pid: number;
			stat: string;
			value: number;
			face?: FaceConfig;
			imgURL?: string;
			jerseyNumber?: string;
		}[] = [];

		for (const stat of leaderStats) {
			if (userPlayers[0]) {
				userPlayers.sort(
					(a, b) =>
						(getNumericStat(b.stats[stat]) ?? 0) -
						(getNumericStat(a.stats[stat]) ?? 0),
				);
				teamLeaders.push({
					firstName: userPlayers[0].firstName,
					firstNameShort: userPlayers[0].firstNameShort,
					lastName: userPlayers[0].lastName,
					pid: userPlayers[0].pid,
					stat,
					value: getNumericStat(userPlayers[0].stats[stat]) ?? 0,
					face: userPlayers[0].face,
					imgURL: userPlayers[0].imgURL,
					jerseyNumber: userPlayers[0].jerseyNumber,
				});
			} else {
				teamLeaders.push({
					firstName: "",
					firstNameShort: "",
					lastName: "",
					pid: 0,
					stat,
					value: 0,
				});
			}
		}

		// Roster
		// Find starters or top 5 players
		let starters;
		if (!starters) {
			// Football - too many starters, just show top 5. Also fallback for hockey depth chart missing
			userPlayers.sort((a, b) => b.ratings.ovr - a.ratings.ovr);
			starters = userPlayers.slice(0, 5);
		}

		return {
			leagueLeaders: addFirstNameShort(leagueLeaders),
			teamLeaders,
			starters,
			startersStats,
		};
	}
};

const updatePlayoffs = async ({ updateEvents }: ViewArgs) => {
	if (
		updateEvents.has("firstRun") ||
		(g.get("phase") >= PHASE.PLAYOFFS && updateEvents.has("gameSim")) ||
		(updateEvents.has("newPhase") &&
			(g.get("phase") === PHASE.PLAYOFFS || g.get("phase") === PHASE.PRESEASON))
	) {
		const playoffSeries = await idb.merged.playoffSeries.get(g.get("season"));
		let foundSeries;
		let seriesTitle = "";
		let showPlayoffSeries = false;
		let numGamesToWinSeries = 4;
		let postseason: PostseasonPath | undefined;

		if (playoffSeries !== undefined && playoffSeries.series.length > 0) {
			const series = await augmentSeries(playoffSeries.series);

			// Find the latest playoff series with the user's team in it

			let found = false;

			const playoffsByConf = await getPlayoffsByConf(g.get("season"));
			const numPlayoffRounds = g.get("numGamesPlayoffSeries", "current").length;
			postseason = postseasonPath(playoffSeries.series, g.get("userTid"), {
				names: Array.from({ length: numPlayoffRounds }, (_, rnd) =>
					helpers.upperCaseFirstLetter(
						helpers.playoffRoundName(rnd, numPlayoffRounds, playoffsByConf),
					),
				),
				toWin: helpers.numGamesToWinRound,
			});

			// This is needed since currentRound is -1 for a play-in
			const lastRound =
				playoffSeries.currentRound >= 0 ? playoffSeries.currentRound : 0;

			for (let rnd = lastRound; rnd >= 0; rnd--) {
				const roundSeries = series[rnd];
				if (roundSeries) {
					for (const [i, { away, home }] of roundSeries.entries()) {
						if (
							home.tid === g.get("userTid") ||
							(away && away.tid === g.get("userTid") && !away.pendingPlayIn)
						) {
							foundSeries = roundSeries[i];
							found = true;
							showPlayoffSeries = true;

							seriesTitle = helpers.upperCaseFirstLetter(
								helpers.playoffRoundName(rnd, numPlayoffRounds, playoffsByConf),
							);
							numGamesToWinSeries = helpers.numGamesToWinRound(rnd);
							break;
						}
					}

					if (found) {
						break;
					}
				}
			}

			if (!found && playoffSeries.playIns) {
				const playIns = await augmentPlayIns(playoffSeries.playIns);
				for (const playIn of playIns) {
					for (let i = playIn.length - 1; i >= 0; i--) {
						const { away, home } = playIn[i]!;
						if (
							home.tid === g.get("userTid") ||
							away.tid === g.get("userTid")
						) {
							foundSeries = playIn[i];
							found = true;
							showPlayoffSeries = true;

							seriesTitle = "Play-in tournament";

							numGamesToWinSeries = helpers.numGamesToWinRound(-1);
							break;
						}
					}

					if (found) {
						break;
					}
				}
			}
		}

		return {
			numGamesToWinSeries,
			postseason,
			series: foundSeries,
			seriesTitle,
			showPlayoffSeries,
		};
	}
};

const updateStandings = async ({ updateEvents }: ViewArgs) => {
	if (updateEvents.has("firstRun") || updateEvents.has("gameSim")) {
		const teams = await getFormattedAll({
			attrs: ["tid"],
			seasonAttrs: [
				...ORDER_TEAMS_SEASON_ATTRS,
				"abbrev",
				"region",
				"name",
				"clinchedPlayoffs",
				"imgURL",
				"imgURLSmall",
			],
			stats: ORDER_TEAMS_STATS,
			season: g.get("season"),
			showNoStats: true,
		});

		// Find user's conference
		const userTid = g.get("userTid");
		const cid = teams.find((t) => t.tid === userTid)?.seasonAttrs.cid;

		const playoffsByConf = await getPlayoffsByConf(g.get("season"));

		let confOrAllTeams = (
			await orderTeams(
				teams.filter((t) => !playoffsByConf || t.seasonAttrs.cid === cid),
				teams,
			)
		).map((t) => ({
			...t,
			rank: 0,
			gb: 0,
		}));

		const pointsFormula = g.get("pointsFormula", "current");
		const usePts = pointsFormula !== "";

		let rank = 1;
		for (const t of confOrAllTeams) {
			if (!playoffsByConf || t.seasonAttrs.cid === cid) {
				t.rank = rank;
				if (!usePts) {
					t.gb =
						rank === 1
							? 0
							: helpers.gb(confOrAllTeams[0]!.seasonAttrs, t.seasonAttrs);
				}

				rank += 1;
			}
		}

		const confSize = confOrAllTeams.length;

		// Keep only up to 16 teams or else it looks ugly, and always keep userTid
		const NUM_TEAMS_TO_SHOW = 16;
		let seenUserTid = false;
		confOrAllTeams = confOrAllTeams.filter((t) => {
			if (t.tid === userTid) {
				seenUserTid = true;
				return true;
			}

			if (seenUserTid) {
				return t.rank <= NUM_TEAMS_TO_SHOW;
			} else {
				return t.rank < NUM_TEAMS_TO_SHOW;
			}
		});

		const { maxPlayoffSeed, maxPlayoffSeedNoPlayIn } = await getMaxPlayoffSeed(
			g.get("season"),
			playoffsByConf,
		);

		const did = teams.find((t) => t.tid === userTid)?.seasonAttrs.did;

		return {
			confName: g.get("confs").find((conf) => conf.cid === cid)?.name,
			divName: g.get("divs").find((div) => div.did === did)?.name,
			confSize,
			confOrAllTeams,
			maxPlayoffSeed,
			maxPlayoffSeedNoPlayIn,
			playoffsByConf,
			pointsFormula,
			usePts,
		};
	}
};

const updateNewsFeed = async ({ updateEvents }: ViewArgs) => {
	if (
		updateEvents.has("firstRun") ||
		updateEvents.has("playerMovement") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("newPhase")
	) {
		const NUM_EVENTS = 8;

		// Load all events from this season, and last season too if more are needed
		const eventsAll = await idb.merged.events.getAll({
			season: g.get("season"),
		});
		eventsAll.reverse();

		const events = await processEvents(eventsAll, {
			limit: NUM_EVENTS,
			wire: true,
		});
		if (events.length < NUM_EVENTS) {
			const eventsAll2 = await idb.merged.events.getAll({
				season: g.get("season") - 1,
			});
			eventsAll2.reverse();
			const events2 = await processEvents(eventsAll2, {
				limit: NUM_EVENTS - events.length,
				wire: true,
			});
			events.push(...events2);
		}

		const teams = (
			await getFormattedAll({
				seasonAttrs: [
					"abbrev",
					"colors",
					"jersey",
					"imgURL",
					"imgURLSmall",
					"region",
					"name",
				],
				season: g.get("season"),
				addDummySeason: true,
			})
		).map((t) => t.seasonAttrs);

		return {
			events,
			teams: withUserGm(teams, g.get("season")),
		};
	}
};

// Football's overview leads with the next game and the latest results, the same data the schedule page reads
type UpcomingInfo = Awaited<ReturnType<typeof getUpcomingInfo>>;

type GameInjury = {
	pid: number;
	name: string;
	tid: number;
	pos: string;
	gamesRemaining: number;
	face?: FaceConfig;
	imgURL?: string;
	jerseyNumber?: string;
};

type FootballSchedule = UpcomingInfo & {
	completed: Game[];
	injuries: GameInjury[];
};

const INJURY_REPORT_PER_TEAM = 3;

const injuryOf = (
	p: {
		pid: number;
		name: string;
		ratings: { pos: string };
		injury: PlayerInjury;
		face?: FaceConfig;
		imgURL?: string;
		jerseyNumber?: string;
	},
	tid: number,
): GameInjury => ({
	pid: p.pid,
	name: p.name,
	tid,
	pos: p.ratings.pos,
	gamesRemaining: p.injury.gamesRemaining,
	face: p.face,
	imgURL: p.imgURL,
	jerseyNumber: p.jerseyNumber,
});

// Injuries are public, so both teams show. Players are ranked by the rating the user's scouts would give them
const injuredPlayersOf = async (tid: number): Promise<GameInjury[]> => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const injured = await formatAll(
		players.filter((p) => p.injury.gamesRemaining > 0),
		{
			attrs: ["pid", "name", "injury", "tid", "face", "imgURL", "jerseyNumber"],
			ratings: ["ovr", "pos"],
			season: g.get("season"),
			fuzz: true,
			tid,
		},
	);
	return orderBy(injured, (p) => p.ratings.ovr, "desc")
		.slice(0, INJURY_REPORT_PER_TEAM)
		.map((p) => injuryOf(p, tid));
};

const nextGameInjuries = async (
	upcoming: UpcomingInfo["upcoming"],
	userTid: number,
): Promise<GameInjury[]> => {
	const next = upcoming.find((game) =>
		game.teams.some((team) => team.tid === userTid),
	);
	const tids = (next?.teams ?? []).map((team) => team.tid);
	await loadUserScoutingLevel();
	return (await Promise.all(tids.map(injuredPlayersOf))).flat();
};

const loadFootballSchedule = async (): Promise<FootballSchedule> => {
	const tid = g.get("userTid");
	const info = await getUpcomingInfo(tid);
	return {
		...info,
		injuries: await nextGameInjuries(info.upcoming, tid),
		completed: await getProcessedGames({
			tid,
			season: g.get("season"),
			includeAllStarGame: true,
		}),
	};
};

const updateFootballSchedule = async ({
	updateEvents,
}: ViewArgs): Promise<{ footballSchedule: FootballSchedule } | undefined> => {
	if (
		updateEvents.has("firstRun") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("playerMovement") ||
		updateEvents.has("newPhase")
	) {
		return { footballSchedule: await loadFootballSchedule() };
	}
};

export default defineView({
	id: "leagueDashboard",
	load: async (args) => {
		// Woo TypeScript, gotta break this up into 3 parts or it just says fuck it and calls it any
		const part1 = Object.assign(
			{},
			await updateInbox(args),
			await updateTeam(args),
			await updatePayroll(args),
		);
		const part2 = Object.assign(
			{},
			await updateTeams(args),
			await updateNewsFeed(args),
		);
		const part3 = Object.assign(
			{},
			await updatePlayers(args),
			await updatePlayoffs(args),
			await updateStandings(args),
		);
		const part4 = Object.assign(
			{},
			await updateFootballSchedule(args),
			await updateOfficeDesk(args),
			await updateOwnerGoals(args),
		);

		// Object.assign is only typed for up to three sources
		return Object.assign({}, part1, part2, Object.assign({}, part3, part4));
	},
});

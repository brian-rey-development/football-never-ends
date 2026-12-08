import {
	trackedResolver,
	type FieldEngine,
} from "../core/game/fieldResolver/tracked.ts";
import {
	DEFAULT_PLAY_THROUGH_INJURIES,
	DEFAULT_STADIUM_CAPACITY,
	EXHIBITION_GAME_SETTINGS,
	PHASE,
} from "../../common/constants.ts";
import { assertDefined, orderBy } from "../../common/utils.ts";
import { last } from "@fne/kernel";
import type { Conditions } from "../../common/types/env.ts";
import type { GameAttributesLeague } from "../../common/types/gameAttributes.ts";
import type { Team } from "../../common/types/team.ts";
import type {
	ExhibitionGameAttributes,
	ExhibitionTeam,
} from "../../common/exhibitionTypes.ts";
import { GameSim, type Coached, type TeamGameSim } from "@fne/football/sim";
import type { SheetCall } from "../../common/liveCall.ts";
import {
	createLiveSession,
	type LiveSession,
} from "../core/game/liveSession.ts";
import { processTeam } from "../core/game/loadTeams.ts";
import { gameSimToBoxScore } from "../core/game/writeGameStats.ts";
import connectLeague from "../db/connectLeague.ts";
import { idb } from "../db/idb.ts";
import { getPlayersActiveSeason } from "../db/merged/players.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import local from "../util/local.ts";
import { toUI } from "../util/toUI.ts";
import { boxScoreToLiveSim } from "../views/liveGame.ts";
import { picturesOf } from "../util/playerPictures.ts";
import { getPlayoffsByConfFromSettings } from "../core/season/getPlayoffsByConf.ts";
import { unwrapGameAttribute } from "../../common/unwrapGameAttribute.ts";
import { randInt } from "../../common/random.ts";
import { defaultGameAttributes } from "../../common/defaultGameAttributes.ts";
import { gameSimSettings } from "../core/game/gameSimSettings.ts";
import { runGameSim, toGameSimTeam } from "../core/game/getGameResult.ts";
import type { GameResults } from "../core/game/types.ts";
import { exhibitionRng } from "../core/game/gameRng.ts";
import addStatsRow from "../core/player/addStatsRow.ts";
import develop from "../core/player/develop.ts";
import updateValues from "../core/player/updateValues.ts";
import genDepth from "../core/team/genDepth.ts";
import ovr from "../core/team/ovr.ts";

export const getLeagues = async () => {
	const leagues = await idb.meta.getAll("leagues");
	return leagues
		.map((league) => ({
			lid: league.lid,
			name: league.name,
		}))
		.reverse();
};

export const getSeasons = async (lid: number) => {
	const league = await connectLeague(lid);
	const store = league.transaction("gameAttributes").store;
	const season = await store.get("season");
	const startingSeason = await store.get("startingSeason");

	league.close();

	// League database might be missing or corrupted, in which case it can't be used
	if (
		!season ||
		typeof season.value !== "number" ||
		!startingSeason ||
		typeof startingSeason.value !== "number"
	) {
		return;
	}

	return {
		seasonStart: startingSeason.value,
		seasonEnd: season.value,
	};
};

type ExhibitionTeamWithPop = ExhibitionTeam & {
	pop: number;
};

const getSeasonInfoLeague = async ({
	lid,
	season,
	pidOffset,
}: {
	lid: number;
	season: number;
	pidOffset: number;
}) => {
	const league = await connectLeague(lid);

	const getGameAttribute = async <T extends keyof GameAttributesLeague>(
		key: T,
	): Promise<GameAttributesLeague[T]> => {
		const value =
			(await gameAttributesStore.get(key))?.value ?? defaultGameAttributes[key];
		return unwrapGameAttribute(
			{
				[key]: value,
			},
			key,
		);
	};

	const gameAttributes: Partial<GameAttributesLeague> = {};
	const gameAttributesStore = league.transaction("gameAttributes").store;
	for (const key of EXHIBITION_GAME_SETTINGS) {
		const value = await getGameAttribute(key);
		Object.assign(gameAttributes, { [key]: value });
	}

	const numGamesPlayoffSeries = await getGameAttribute("numGamesPlayoffSeries");
	const currentSeason = await getGameAttribute("season");
	const currentPhase = await getGameAttribute("phase");
	const confs = await getGameAttribute("confs");
	const playoffsByConf = await getGameAttribute("playoffsByConf");

	const isCurrentOngoingSeason =
		season === currentSeason && currentPhase < PHASE.DRAFT;

	const teams = await league.transaction("teams").store.getAll();
	const teamSeasons = await league
		.transaction("teamSeasons")
		.store.index("season, tid")
		.getAll(IDBKeyRange.bound([season], [season, ""]));

	let pid = pidOffset;

	// g.season might not be set yet (fresh worker), but it's needed by addStatsRow and player.updateValues below
	g.setWithoutSavingToDB("season", season);

	const players = (await getPlayersActiveSeason(league, season)).filter((p) => {
		// Keep players who ended the season on this team. Not perfect, will miss released players. Second check is for players added to the team in God Mode during the playoffs.
		let seasonStats =
			p.stats.findLast((row) => row.season === season && !row.playoffs) ??
			p.stats.findLast((row) => row.season === season);
		if (isCurrentOngoingSeason && (!seasonStats || seasonStats.tid !== p.tid)) {
			// For current season, use p.tid as source of truth, to handle players who may not have a stats row yet
			addStatsRow(p, season, false);
			seasonStats = p.stats.at(-1);
		}
		if (!seasonStats) {
			return false;
		}
		p.stats = [seasonStats];

		// Also filter ratings here, why  not
		const seasonRatings = p.ratings.findLast((row) => row.season === season);
		if (!seasonRatings) {
			return false;
		}
		p.ratings = [seasonRatings];

		return true;
	});
	// stats always has one row, from the filter above
	const playersByTid = Map.groupBy(players, (p) => p.stats[0]!.tid);

	const playoffSeries = await league
		.transaction("playoffSeries")
		.store.get(season);

	const exhibitionTeams: ExhibitionTeamWithPop[] = await Promise.all(
		teamSeasons.map(async (teamSeason) => {
			const tid = teamSeason.tid;
			const t = teams[tid]!;

			let roundsWonText;
			if (season === currentSeason && currentPhase < PHASE.PLAYOFFS) {
				roundsWonText = "";
			} else {
				roundsWonText = helpers.roundsWonText({
					playoffRoundsWon: teamSeason.playoffRoundsWon,
					numPlayoffRounds: numGamesPlayoffSeries.length,
					// Not in a league, so this can't use getPlayoffsByConf
					playoffsByConf:
						playoffSeries?.byConf ??
						getPlayoffsByConfFromSettings({
							confs,
							playoffsByConf,
						}),
					showMissedPlayoffs: true,
				});
			}

			const translatePids: Record<number, number> = {};

			const teamPlayers = playersByTid.get(tid) ?? [];
			for (const p of teamPlayers) {
				translatePids[p.pid] = pid;
				p.pid = pid;
				pid += 1;

				// Reset to default, because we don't know what it should be
				if (!isCurrentOngoingSeason) {
					p.injury = {
						type: "Healthy",
						gamesRemaining: 0,
					};
				}
			}

			if (!isCurrentOngoingSeason) {
				// Update player values, since it will be needed for either depth chart or rosterOrder
				g.setWithoutSavingToDB("numActiveTeams", 2);
				local.playerOvrMean = 48;
				local.playerOvrStd = 10;
				local.playerOvrMeanStdStale = false;
				for (const p of teamPlayers) {
					develop(p, 0, false, 1);
					await updateValues(p);
				}
			}

			const translateDepthPids = (depth: Team["depth"]) => {
				if (!depth) {
					return;
				}

				for (const [key, pids] of Object.entries(depth)) {
					depth[key as keyof typeof depth] = pids.flatMap(
						(pid) => translatePids[pid] ?? [],
					);
				}

				return depth;
			};

			return {
				abbrev: teamSeason.abbrev ?? t.abbrev,
				imgURL: teamSeason.imgURL ?? t.imgURL,
				imgURLSmall: teamSeason.imgURLSmall ?? t.imgURLSmall,
				region: teamSeason.region ?? t.region,
				name: teamSeason.name ?? t.name,
				pop: teamSeason.pop ?? t.pop,
				colors: teamSeason.colors ?? t.colors,
				jersey: teamSeason.jersey ?? t.jersey,
				stadiumCapacity: teamSeason.stadiumCapacity ?? t.stadiumCapacity,
				tid,
				season,
				seasonInfo: {
					won: teamSeason.won,
					lost: teamSeason.lost,
					tied: teamSeason.tied,
					otl: teamSeason.otl,
					roundsWonText,
				},
				ovr: 0,
				ovrHealthy: 0,
				players: teamPlayers,

				// If current season, use current depth. Otherwise, auto generate later.
				depth: isCurrentOngoingSeason ? translateDepthPids(t.depth) : undefined,
			};
		}),
	);

	league.close();

	return {
		gameAttributes,
		teams: exhibitionTeams,
	};
};

export const getSeasonInfo = async (options: {
	type: "league";
	lid: number;
	season: number;
	pidOffset: number;
}) => {
	const { gameAttributes, teams } = await getSeasonInfoLeague(options);

	if (!local.exhibitionGamePlayers) {
		local.exhibitionGamePlayers = {};

		// Some value here is needed for ratingsStatsPopoverInfo and game sim
		g.setWithoutSavingToDB("season", 0);
		g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		g.setWithoutSavingToDB("numActiveTeams", 2);
	}

	for (const t of teams) {
		t.players = orderBy(t.players, (p) => last(p.ratings).ovr, "desc");
		const ovrPlayers = t.players.map((p) => ({
			pid: p.pid,
			injury: p.injury,
			value: p.value,
			ratings: {
				ovr: last(p.ratings).ovr,
				ovrs: last(p.ratings).ovrs,
				pos: last(p.ratings).pos,
			},
		}));
		t.ovr = ovr(ovrPlayers, {
			accountForInjuredPlayers: {
				numDaysInFuture: 0,
				playThroughInjuries: DEFAULT_PLAY_THROUGH_INJURIES,
			},
		});
		t.ovrHealthy = ovr(ovrPlayers);

		for (const p of t.players) {
			local.exhibitionGamePlayers[p.pid] = p;
		}
	}

	return {
		gameAttributes,
		teams,
	};
};

// Depth charts from the current season can be missing players, such as ones who were released

type ExhibitionGamePhase =
	| (typeof PHASE)["REGULAR_SEASON"]
	| (typeof PHASE)["PLAYOFFS"];

// The coached game that is waiting for its next call, only while its exhibition is on screen
let waiting: LiveSession | undefined;
// Numbers each coached game, so a sheet can only answer the game that drew it
let sessions = 0;

type LiveOptions = Parameters<typeof createLiveSession>[0];

// The box score is zeroed for playback, which must not reach the game still being played. It also lists only who has played, and at the first call most of the roster has not
const rosterForPlayback = (live: GameResults["team"]) => {
	const team = structuredClone(live);
	for (const p of [...team[0].player, ...team[1].player]) {
		p.stat.gp = 1;
	}
	return team;
};

const startCoached = (session: LiveSession) => {
	waiting = session;
	const { tracks, point } = session.take();
	const result = session.sim.result() as GameResults;
	const team = rosterForPlayback(result.team);
	return { result: { ...result, team }, fieldTracks: tracks, point };
};

const playThrough = (options: LiveOptions, engine?: FieldEngine) => {
	const field = engine && trackedResolver(options.gid, engine);
	const sim = new GameSim({ ...options, resolver: field?.resolver });
	const result = runGameSim(sim);
	return { result, fieldTracks: field?.tracks, point: undefined };
};

const playExhibition = (
	options: LiveOptions,
	engine: FieldEngine | undefined,
	coached: Coached | undefined,
) => {
	waiting = undefined;
	return engine && coached
		? startCoached(
				createLiveSession(options, engine, {
					coached,
					session: ++sessions,
				}),
			)
		: playThrough(options, engine);
};

export const callExhibitionPlay = ({
	call,
	session,
}: {
	call: SheetCall;
	session: number;
}) => {
	if (!waiting) {
		throw new Error("This exhibition is no longer waiting for a call");
	}
	return waiting.call(call, session);
};

export const simExhibitionGame = async (
	{
		neutralSite,
		healInjuries,
		gameAttributes,
		phase,
		teams,
		engine,
		coached,
	}: {
		neutralSite: boolean;
		healInjuries: boolean;
		gameAttributes: ExhibitionGameAttributes;
		phase: ExhibitionGamePhase;
		teams: [ExhibitionTeam, ExhibitionTeam];
		// Left out, the game is sampled as league games are
		engine?: FieldEngine;
		// With a field engine, the game stops for these calls
		coached?: Coached;
	},
	conditions: Conditions,
) => {
	g.setWithoutSavingToDB("phase", phase);
	g.setWithoutSavingToDB("userTids", [0, 1]);
	g.setWithoutSavingToDB("userTid", 0);

	const settingsCannotChange = ["budget", "spectator", "otl"] as const;

	for (const key of settingsCannotChange) {
		g.setWithoutSavingToDB(key, defaultGameAttributes[key]);
	}

	// An exhibition game has no college world, whatever league the worker had open before
	g.setWithoutSavingToDB("collegeLeague", false);
	for (const key of EXHIBITION_GAME_SETTINGS) {
		g.setWithoutSavingToDB(key, gameAttributes[key]);
	}

	const [team0, team1] = await Promise.all(
		teams.map(async (t, tid) => {
			const players = healInjuries
				? t.players.map((p) => ({
						...p,
						injury: { type: "Healthy", gamesRemaining: 0 },
					}))
				: t.players;

			let depth: Team["depth"];
			if (t.depth) {
				depth = t.depth;
			} else {
				depth = await genDepth(players);
			}

			return processTeam(
				{
					tid,
					playThroughInjuries: DEFAULT_PLAY_THROUGH_INJURIES,
					depth,
				},
				{
					won: t.seasonInfo?.won ?? 0,
					lost: t.seasonInfo?.lost ?? 0,
					tied: t.seasonInfo?.tied ?? 0,
					otl: t.seasonInfo?.otl ?? 0,
					cid: 0,
					did: 0,
				},
				players,
			);
		}),
	);
	const teamsProcessed: [TeamGameSim, TeamGameSim] = [
		toGameSimTeam(team0!),
		toGameSimTeam(team1!),
	];

	// Box score components use gid as their React key, so each exhibition game needs a different one
	const gid = randInt(0, 1000000000);

	const { result, fieldTracks, point } = playExhibition(
		{
			gid,
			day: -1,
			teams: teamsProcessed,
			doPlayByPlay: true,
			homeCourtFactor: 1,
			neutralSite,
			allStarGame: false,
			baseInjuryRate: g.get("injuryRate"),
			settings: gameSimSettings(),
			rng: exhibitionRng(gid),
		},
		engine,
		coached,
	);

	// Hacky way to skip playoff database access in gameSimToBoxScore
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);

	const { gameStats: boxScore } = await gameSimToBoxScore(
		result,
		DEFAULT_STADIUM_CAPACITY,
	);

	// doPlayByPlay is on, so the game always has its events
	const { playByPlay } = result;
	assertDefined(playByPlay);
	const liveSim = await boxScoreToLiveSim({
		allStars: undefined,
		confetti: false,
		boxScore,
		playByPlay,
		teamSeasonOverrides: teams,
		// Exhibition players come from another league or real rosters, so their faces travel with the teams instead of the cache
		pictures: picturesOf(teams.flatMap((t) => t.players)),
	});
	for (const i of [0, 1] as const) {
		liveSim.initialBoxScore.teams[i].season = teams[i].season;
	}

	liveSim.initialBoxScore.exhibition = true;

	await toUI(
		"realtimeUpdate",
		[
			[],
			"/exhibition/game",
			{
				liveSim,
				fieldTracks,
				point,
			},
		],
		conditions,
	);
};

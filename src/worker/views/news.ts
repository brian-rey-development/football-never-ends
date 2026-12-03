import { withUserGm } from "../core/league/userGm.ts";
import { loadCollegeWire } from "./collegeWire/index.ts";
import g from "../util/g.ts";
import type { EventBBGM, LogEventType } from "../../common/types/events.ts";
import type { Game } from "../../common/types/game.ts";
import { defineView } from "../util/defineView.ts";
import { idb } from "../db/idb.ts";
import type { FaceConfig } from "facesjs";
import { formatEventText } from "../util/formatEventText.ts";
import type { RouteParams } from "@fne/contract";
import { validateTeam } from "../util/processInputs.ts";
import { validateSeason } from "../util/processInputs.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";

const processInputs = (params: RouteParams<"news">) => {
	const season = validateSeason(params.season);
	let level: "all" | "normal" | "big" | "college";
	if (params.level === "college") {
		level = "college";
	} else if (params.level === "all") {
		level = "all";
	} else if (params.level === "normal") {
		level = "normal";
	} else {
		level = "big";
	}

	const order: "oldest" | "newest" =
		params.order === "oldest" ? "oldest" : "newest";

	return {
		level,
		order,
		season,
		team: validateTeam(params.team, ["all", "watch"]),
	};
};

// The record each team carried out of the game, as a scoreboard prints it under the name
export const recordAfter = (teams: Game["teams"], tid: number) => {
	const t = teams.find((team) => team.tid === tid);
	if (t?.won === undefined || t.lost === undefined) {
		return undefined;
	}
	return t.tied ? `${t.won}-${t.lost}-${t.tied}` : `${t.won}-${t.lost}`;
};

// A full week of games, so the scores strip covers the latest round
const RESULTS_SHOWN = 16;

const IGNORE_EVENT_TYPES = ["retiredList", "newTeam"];

const getTid = (event: { tids?: number[]; type: LogEventType }) => {
	if (!event.tids || event.tids.length === 0 || event.tids[0]! < 0) {
		return;
	}

	if (event.type === "playoffs") {
		// First team is winning team
		return event.tids[0];
	}

	if (event.tids.length !== 1) {
		return;
	}

	return event.tids[0];
};

type WireAsset =
	| { pid: number; name: string; pos?: string }
	| { round: number; season: number | string; originalTid: number };

type TradeAsset = NonNullable<
	Extract<EventBBGM, { type: "trade" }>["teams"]
>[number]["assets"][number];

// The position a traded player played when the deal was made, so a story can say "QB Charles Mahan"
const wireAsset = async (asset: TradeAsset): Promise<WireAsset> => {
	if (!("pid" in asset)) {
		const { round, season, originalTid } = asset;
		return { round, season, originalTid };
	}
	const p = await idb.merged.players.get(asset.pid);
	const pos = (p?.ratings[asset.ratingsIndex] ?? p?.ratings.at(-1))?.pos;
	return { pid: asset.pid, name: asset.name, pos };
};

// What each side of a trade received, in the order the trade lists them, so a story can say who got what
const tradeSides = (event: EventBBGM) =>
	event.type === "trade" && event.teams
		? Promise.all(
				event.teams.map(async ({ assets }, i) => ({
					tid: event.tids[i]!,
					assets: await Promise.all(assets.map(wireAsset)),
				})),
			)
		: Promise.resolve(undefined);

const wireFacts = async (event: EventBBGM) => ({
	contract: "contract" in event ? event.contract : undefined,
	trade: await tradeSides(event),
});

export const getWatchPids = async () => {
	const watchPlayers = await idb.merged.players.getAll({ watch: true });
	return new Set(watchPlayers.map((p) => p.pid));
};

export const processEvents = async (
	eventsAll: EventBBGM[],
	{
		level = "big",
		limit = Infinity,
		tid,
		watchOnly,
		wire,
	}: {
		level?: "all" | "big" | "normal";
		limit?: number;
		tid?: number;
		watchOnly?: boolean;
		wire?: boolean;
	} = {},
) => {
	const watchPids = watchOnly ? await getWatchPids() : undefined;

	let numKept = 0;
	const events = eventsAll
		.filter((event) => {
			if (tid !== undefined && !event.tids?.includes(tid)) {
				return false;
			}

			if (
				watchPids &&
				(!event.pids || !event.pids.some((pid) => watchPids.has(pid)))
			) {
				return false;
			}

			return !IGNORE_EVENT_TYPES.includes(event.type);
		})
		.map((event) => {
			if (
				event.score !== undefined &&
				event.tids &&
				event.tids.includes(g.get("userTid"))
			) {
				const bonus =
					event.type === "madePlayoffs" || event.type === "draft" ? 20 : 10;
				return {
					...event,
					score: event.score + bonus,
				};
			}

			return event;
		})
		.filter((event) => {
			let keep = true;
			if (level === "big") {
				if (event.score === undefined || event.score < 20) {
					keep = false;
				}
			} else if (level === "normal") {
				if (event.score === undefined || event.score < 10) {
					keep = false;
				}
			}

			if (numKept >= limit) {
				keep = false;
			}

			if (keep) {
				numKept += 1;
			}

			return keep;
		});

	const events2 = [];
	for (const event of events) {
		events2.push({
			eid: event.eid,
			type: event.type,
			text: await formatEventText(event),
			pids: event.pids,
			tids: event.tids,
			season: event.season,
			score: event.score,
			wire: wire ? await wireFacts(event) : undefined,
		});
	}

	const eventsWithPlayers = events2.map((event) => {
		let p:
			| undefined
			| {
					imgURL?: string;
					name?: string;
					pos?: string;
					face?: FaceConfig;
					jerseyNumber?: string;
			  };
		return {
			...event,
			tid: getTid(event),
			p,
		};
	});

	for (const event of eventsWithPlayers) {
		if (event.pids && event.pids.length > 0) {
			const player = await idb.merged.players.get(event.pids[0]);
			if (player) {
				event.p = {
					name: wire ? `${player.firstName} ${player.lastName}` : undefined,
					pos: wire ? player.ratings.at(-1)?.pos : undefined,
					imgURL: player.imgURL,
					face: player.imgURL ? undefined : player.face,
					jerseyNumber: player.jerseyNumber,
				};
			}
		}
	}

	return eventsWithPlayers;
};

export default defineView({
	id: "news",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		const { level, order, season } = inputs;
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("playerMovement") ||
			updateEvents.has("gameSim") ||
			updateEvents.has("newPhase") ||
			(level === "college" && updateEvents.has("collegeWorld")) ||
			prevInputs?.season !== season ||
			prevInputs?.level !== level ||
			prevInputs?.team !== inputs.team ||
			prevInputs?.order !== order
		) {
			const [eventsAll, games] = await Promise.all([
				idb.merged.events.getAll({ season }),
				inputs.team !== "watch" ? idb.merged.games.getAll({ season }) : [],
			]);

			if (order === "newest") {
				eventsAll.reverse();
			}

			// The college desk reads the college world, so the pro events are not processed for it
			const college = level === "college";
			const events = college
				? []
				: await processEvents(eventsAll, {
						level,
						wire: true,
						tid: typeof inputs.team === "number" ? inputs.team : undefined,
						watchOnly: inputs.team === "watch",
					});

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
					season,
					addDummySeason: true,
				})
			).map((t) => t.seasonAttrs);
			const wireTeams = withUserGm(teams, season);

			const tid = inputs.team;
			const results = games
				.filter(
					({ won, lost }) =>
						won.tid >= 0 &&
						lost.tid >= 0 &&
						(typeof tid !== "number" || won.tid === tid || lost.tid === tid),
				)
				.sort((a, b) => (b.day ?? 0) - (a.day ?? 0) || b.gid - a.gid)
				.slice(0, RESULTS_SHOWN)
				.map(({ gid, won, lost, playoffs, overtimes, teams }) => ({
					gid,
					won: { ...won, record: recordAfter(teams, won.tid) },
					lost: { ...lost, record: recordAfter(teams, lost.tid) },
					playoffs,
					overtimes,
				}));

			return {
				results,
				events,
				level,
				order,
				season,
				team: inputs.team,
				teams: wireTeams,
				college: college ? await loadCollegeWire(season) : undefined,
				collegeLeague: g.get("collegeLeague"),
			};
		}
	},
});

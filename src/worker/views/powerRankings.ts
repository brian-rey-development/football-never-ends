import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import type { TeamFiltered } from "../../common/types/team.ts";
import { defineView, type ViewArgs } from "../util/defineView.ts";
import { getTeamOdds, isTeamOddsAvailable } from "../core/team/getTeamOdds.ts";
import { NOT_REAL_POSITIONS } from "../../common/constants.ts";
import { POSITIONS } from "@fne/football";
import hasTies from "../core/season/hasTies.ts";
import { around, scoutedSpread } from "./scoutedSpread.ts";
import { getActualPlayThroughInjuries } from "../core/game/playThroughInjuries.ts";
import { PHASE } from "../../common/constants.ts";
import type { RouteParams } from "@fne/contract";
import { validatePlayoffs, validateSeason } from "../util/processInputs.ts";
import { loadAbbrevs } from "../core/player/format/index.ts";
import { createFormatter } from "../core/player/format/index.ts";
import avgAge from "../core/team/avgAge.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";
import teamOvr from "../core/team/ovr.ts";

const processInputs = (params: RouteParams<"powerRankings">) => {
	return {
		playoffs: validatePlayoffs(
			params.playoffs,
			g.get("phase") === PHASE.PLAYOFFS ? "playoffs" : "regularSeason",
		),
		season: validateSeason(params.season),
	};
};

const otherToRanks = (
	teams: {
		powerRankings: {
			other: Record<string, number>;
			otherCurrent: Record<string, number>;
		};
	}[],
) => {
	if (!teams[0]) {
		return;
	}

	for (const field of ["other", "otherCurrent"] as const) {
		for (const key of Object.keys(teams[0].powerRankings[field])) {
			const values = teams.map((t) => t.powerRankings[field][key]!);
			const sorted = values.toSorted((a, b) => b - a);
			const ranks = values.map((value) => sorted.indexOf(value) + 1);
			for (const [t, rank] of Iterator.zip([teams, ranks], {
				mode: "strict",
			})) {
				t.powerRankings[field][key] = rank;
			}
		}
	}
};

export const addPowerRankingsStuffToTeams = async <
	T extends TeamFiltered<
		["playThroughInjuries", "tid"],
		["lastTen"],
		["gp", "mov"],
		number
	>,
>(
	teams: T[],
	season: number,
	playoffs: "regularSeason" | "playoffs",
) => {
	const currentSeason = g.get("season") === season;

	const formatOptions = {
		attrs: ["tid", "injury", "age", "pid"],
		ratings: ["ovr", "pos", "ovrs", ...(["ovrRange"] as const)],
		stats: ["season", "tid", "gp", "min"],
		season,
		showNoStats: currentSeason,
		showRookies: currentSeason,
		fuzz: true,
	} as const;
	const abbrevs = await loadAbbrevs(formatOptions);
	const formattersByTid = new Map(
		teams.map((t) => [
			t.tid,
			createFormatter({ ...formatOptions, tid: t.tid }, abbrevs),
		]),
	);

	// Read each player once and format them for every team they were on, rather than reading players separately for each team. In the current season, that's their current team. In past seasons, it's every team they have stats for that season.
	const rows = (
		await idb.merged.players.getAll(
			currentSeason ? { tid: [0, Infinity] } : { activeSeason: season },
			{
				map: (pRaw) => {
					const tids = currentSeason
						? [pRaw.tid]
						: new Set(
								pRaw.stats
									.filter((row) => row.season === season)
									.map((row) => row.tid),
							);

					const playerRows = [];
					for (const tid of tids) {
						const p = formattersByTid.get(tid)?.(pRaw);
						if (p) {
							playerRows.push({ tid, p });
						}
					}
					return playerRows;
				},
			},
		)
	).flat();
	const rowsByTid = Map.groupBy(rows, (row) => row.tid);

	// Calculate team ovr ratings
	const teamsWithRankings = teams.map((t) => {
		// Sorted by pid so ties in team.ovr are broken the same way regardless of which index the players were read from
		const teamPlayers = (rowsByTid.get(t.tid) ?? [])
			.map((row) => row.p)
			.sort((a, b) => a.pid - b.pid);

		const playThroughInjuries = getActualPlayThroughInjuries(t);

		const ovr = teamOvr(teamPlayers, {
			playoffs: playoffs === "playoffs",
		});
		const ovrCurrent = teamOvr(teamPlayers, {
			accountForInjuredPlayers: {
				numDaysInFuture: 0,
				playThroughInjuries,
			},
			playoffs: playoffs === "playoffs",
		});

		const spread = scoutedSpread(teamPlayers);

		// Calculate score

		// Start with MOV, scaled for games played
		let score = (t.stats.mov * t.stats.gp) / g.get("numGames", season);

		// Add estimated MOV from ovr (0/100 to -30/30)
		const estimatedMOV = ovr * 0.6 - 30;
		score += estimatedMOV;
		let winsLastTen = Number.parseInt(t.seasonAttrs.lastTen.split("-")[0]!);

		if (Number.isNaN(winsLastTen)) {
			winsLastTen = 0;
		}

		// Modulate point differential by recent record: +10 for 10-0 in last 10 and -10 for 0-10
		score += -10 + 2 * winsLastTen;

		const other: Record<string, number> = {};
		const otherCurrent: Record<string, number> = {};
		for (const pos of POSITIONS) {
			if (NOT_REAL_POSITIONS.has(pos)) {
				continue;
			}
			other[pos] = teamOvr(teamPlayers, {
				playoffs: playoffs === "playoffs",
				onlyPos: pos,
			});
			otherCurrent[pos] = teamOvr(teamPlayers, {
				accountForInjuredPlayers: {
					numDaysInFuture: 0,
					playThroughInjuries,
				},
				playoffs: playoffs === "playoffs",
				onlyPos: pos,
			});
		}

		return {
			...t,
			powerRankings: {
				score,
				ovr,
				ovrCurrent,
				ovrRange: around(ovr, spread),
				other,
				otherCurrent,
				avgAge: avgAge(teamPlayers),

				// Placeholder
				rank: -1,
			},
		};
	});

	otherToRanks(teamsWithRankings);

	teamsWithRankings.sort(
		(a, b) => b.powerRankings.score - a.powerRankings.score,
	);

	for (const [i, t] of teamsWithRankings.entries()) {
		t.powerRankings.rank = i + 1;
	}

	return teamsWithRankings;
};

type Args = ViewArgs<typeof processInputs>;

// Both the rankings and the odds of the current season change when games are played or rosters change
const isCurrentSeasonChanged = ({ inputs: { season }, updateEvents }: Args) =>
	season === g.get("season") &&
	(updateEvents.has("gameSim") || updateEvents.has("playerMovement"));

const updateTeams = async (args: Args) => {
	const {
		inputs: { playoffs, season },
		prevInputs,
	} = args;
	if (
		isCurrentSeasonChanged(args) ||
		season !== prevInputs?.season ||
		playoffs !== prevInputs?.playoffs
	) {
		const teams = await getFormattedAll({
			attrs: ["tid", "playThroughInjuries"],
			seasonAttrs: [
				"won",
				"lost",
				"tied",
				"otl",
				"lastTen",
				"abbrev",
				"region",
				"name",
				"cid",
				"did",
				"imgURL",
				"imgURLSmall",
			],
			stats: ["gp", "mov", "pts", "oppPts"],
			season,
			showNoStats: true,
		});

		const teamsWithRankings = await addPowerRankingsStuffToTeams(
			teams,
			season,
			playoffs,
		);

		let ties = false;
		let otl = false;
		for (const t of teams) {
			if (t.seasonAttrs.tied > 0) {
				ties = true;
			}
			if (t.seasonAttrs.otl > 0) {
				otl = true;
			}
			if (ties && otl) {
				break;
			}
		}

		return {
			confs: g.get("confs", season),
			divs: g.get("divs", season),
			playoffs,
			season,
			teams: teamsWithRankings,
			ties: hasTies(season) || ties,
			otl: g.get("otl", season) || otl,
		};
	}
};

// Separate from updateTeams, because the odds don't depend on the playoffs input and they are slow to compute
const updateTeamOdds = async (args: Args) => {
	const {
		inputs: { season },
		prevInputs,
	} = args;
	if (isCurrentSeasonChanged(args) || season !== prevInputs?.season) {
		const teamOddsAvailable = isTeamOddsAvailable(season);
		return {
			teamOdds: teamOddsAvailable ? await getTeamOdds() : undefined,
			teamOddsAvailable,
		};
	}
};

export default defineView({
	id: "powerRankings",
	processInputs,
	load: async (args) => {
		return Object.assign(
			{},
			await updateTeams(args),
			await updateTeamOdds(args),
		);
	},
});

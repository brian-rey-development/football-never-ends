import { clamp } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import achievement from "../../util/achievement.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import logEvent from "../../util/logEvent.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { PhaseReturn } from "../../../common/types/phase.ts";
import type { PlayoffSeries } from "../../../common/types/playoffs.ts";
import type { TeamSeason } from "../../../common/types/team.ts";
import assessPayrollMinLuxury from "../finances/assessPayrollMinLuxury.ts";
import { formatAll } from "../player/format/index.ts";
import genPlayoffSeries from "../season/genPlayoffSeries.ts";
import newSchedulePlayoffsDay from "../season/newSchedulePlayoffsDay.ts";
import avgAge from "../team/avgAge.ts";
import genStatsRow from "../team/genStatsRow.ts";
import ovr from "../team/ovr.ts";
import updateClinchedPlayoffs from "../team/updateClinchedPlayoffs.ts";

const madePlayoffsText = (tid: number, type: string) => {
	const season = g.get("season");
	const info = g.get("teamInfoCache")[tid];
	const roster = helpers.leagueUrl([
		"roster",
		`${info?.abbrev}_${tid}`,
		season,
	]);
	const playoffs = helpers.leagueUrl(["playoffs", season]);
	return `The <a href="${roster}">${info?.name}</a> made the <a href="${playoffs}">${type}</a>.`;
};

const logMadePlayoff = (tid: number, type: string, conditions: Conditions) => {
	logEvent(
		{
			type: "madePlayoffs",
			text: madePlayoffsText(tid, type),
			showNotification: tid === g.get("userTid"),
			tids: [tid],
			score: 0,
		},
		conditions,
	);
};

const logMadePlayoffs = (
	tidPlayoffs: number[],
	tidPlayIn: number[],
	conditions: Conditions,
) => {
	for (const tid of tidPlayoffs) {
		logMadePlayoff(tid, "playoffs", conditions);
	}
	for (const tid of tidPlayIn) {
		logMadePlayoff(tid, "play-in tournament", conditions);
	}
};

// Average age and team ovr, cache now that season is over
const cacheTeamAgeAndOvr = async (teamSeason: TeamSeason) => {
	const playersRaw = await idb.cache.players.indexGetAll(
		"playersByTid",
		teamSeason.tid,
	);
	const players = await formatAll(playersRaw, {
		attrs: ["age", "injury", "value"],
		fuzz: true,
		stats: ["gp", "min"],
		ratings: ["ovr", "pos", "ovrs"],
		season: g.get("season"),
		tid: teamSeason.tid,
	});
	teamSeason.avgAge = avgAge(players);
	teamSeason.ovrEnd = ovr(players);
};

const HYPE_CHANGE = 0.05;

const adjustPlayoffHype = (
	teamSeason: TeamSeason,
	madeIt: boolean,
	inPlayoffs: boolean,
) => {
	if (madeIt) {
		// Play-in teams have not made the playoffs yet, technically
		if (inPlayoffs) {
			teamSeason.playoffRoundsWon = 0;
		}
		// More hype for making the playoffs
		teamSeason.hype += HYPE_CHANGE;
	} else {
		// Less hype for missing the playoffs
		teamSeason.hype -= HYPE_CHANGE;
	}
	teamSeason.hype = clamp(teamSeason.hype, 0, 1);
};

const loadSeasonTeamSeasons = () =>
	idb.cache.teamSeasons.indexGetAll("teamSeasonsBySeasonTid", [
		[g.get("season")],
		[g.get("season"), "Z"],
	]);

// Add row to team stats and team season attributes
const updateTeamsForPlayoffs = async (
	tidPlayoffs: number[],
	tidPlayIn: number[],
) => {
	const teamSeasons = await loadSeasonTeamSeasons();
	const tidAll = new Set([...tidPlayoffs, ...tidPlayIn]);

	const teamStatsToSave = [];
	for (const teamSeason of teamSeasons) {
		const madeIt = tidAll.has(teamSeason.tid);
		if (madeIt) {
			teamStatsToSave.push(genStatsRow(teamSeason.tid, true));
		}
		adjustPlayoffHype(teamSeason, madeIt, tidPlayoffs.includes(teamSeason.tid));

		await cacheTeamAgeAndOvr(teamSeason);
	}
	await idb.cache.teamStats.addAll(teamStatsToSave);
	await idb.cache.teamSeasons.putAll(teamSeasons);
};

const savePlayoffSeries = async (
	series: Awaited<ReturnType<typeof genPlayoffSeries>>,
) => {
	const { byConf, playIns } = series;
	const playoffSeries: PlayoffSeries = {
		byConf,
		season: g.get("season"),
		currentRound: playIns ? -1 : 0,
		series: series.series,
	};
	if (playIns) {
		playoffSeries.playIns = playIns;
	}
	await idb.cache.playoffSeries.put(playoffSeries);
};

const setUpPlayoffs = async (conditions: Conditions) => {
	await achievement.check("afterRegularSeason", conditions);

	// In case this was somehow set already
	local.playingUntilEndOfRound = false;

	// Set playoff matchups
	const generated = await genPlayoffSeries();
	const { tidPlayIn, tidPlayoffs } = generated;
	logMadePlayoffs(tidPlayoffs, tidPlayIn, conditions);
	await savePlayoffSeries(generated);

	await updateTeamsForPlayoffs(tidPlayoffs, tidPlayIn);
};

// Don't redirect if we're viewing a live game now
const playoffsRedirect = (liveGameSim: boolean) =>
	liveGameSim
		? undefined
		: { url: helpers.leagueUrl(["playoffs"]), text: "View playoff bracket" };

const newPhasePlayoffs = async (
	conditions: Conditions,
	liveGameSim: boolean = false,
): Promise<PhaseReturn> => {
	await setUpPlayoffs(conditions);

	await assessPayrollMinLuxury();
	await newSchedulePlayoffsDay();

	// Update clinchedPlayoffs with final values
	await updateClinchedPlayoffs(true, conditions);

	return {
		redirect: playoffsRedirect(liveGameSim),
		updateEvents: ["teamFinances"],
	};
};

export default newPhasePlayoffs;

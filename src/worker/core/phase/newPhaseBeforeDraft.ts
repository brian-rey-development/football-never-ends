import { clamp, last } from "@fne/kernel";
import { clearPaidReleasedContracts } from "../contract/index.ts";
import { PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import achievement from "../../util/achievement.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import logEvent from "../../util/logEvent.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { PhaseReturn } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import { doExpand, doRelocate } from "./relocateExpand.ts";
import addAward from "../player/addAward.ts";
import { updateColaAfterPlayoffs } from "../draft/cola.ts";
import { randInt, shuffle, truncGauss } from "../../../common/random.ts";
import { playerLink } from "./playerLink.ts";
import { genMessage } from "./genMessage.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import {
	ORDER_TEAMS_SEASON_ATTRS,
	ORDER_TEAMS_STATS,
	orderTeams,
} from "../../util/orderTeams.ts";
import { doAwards } from "../awards/doAwards.ts";
import { runHook } from "../executive/index.ts";
import college from "../college/index.ts";
import { formatList } from "../../../common/formatList.ts";
import { judgeLeagueObjectives } from "../executive/owner/index.ts";
import { promoteCollegeClass } from "../draft/collegeClasses.ts";
import genOrder from "../draft/genOrder.ts";
import swapWorstRoster from "../league/swapWorstRoster.ts";
import killOne from "../player/killOne.ts";
import retire from "../player/retire.ts";
import shouldRetire from "../player/shouldRetire.ts";
import updateOwnerMood from "../season/updateOwnerMood.ts";
import { getFormattedAll } from "../team/getFormatted.ts";
import updateStrategies from "../team/updateStrategies.ts";

const INFLATION_GAME_ATTRIBUTES = [
	"salaryCap",
	"minContract",
	"maxContract",
	"minPayroll",
	"luxuryPayroll",
] as const;

const upcomingScheduledEventBlocksInflation = async () => {
	const scheduledEvents = await idb.merged.scheduledEvents.getAll();
	return scheduledEvents.some((event) => {
		if (event.type === "gameAttributes") {
			for (const key of INFLATION_GAME_ATTRIBUTES) {
				if (Object.hasOwn(event.info, key)) {
					return true;
				}
			}
		}
	});
};

const sampleInflation = () => {
	const inflationMin = g.get("inflationMin");
	const inflationMax = g.get("inflationMax");
	const inflationAvg = g.get("inflationAvg");
	const inflationStd = g.get("inflationStd");

	if (inflationMin === inflationMax) {
		return inflationMin;
	}
	if (inflationStd === 0) {
		return clamp(inflationAvg, inflationMin, inflationMax);
	}
	try {
		return truncGauss(inflationAvg, inflationStd, inflationMin, inflationMax);
	} catch {
		return randInt(inflationMin, inflationMax);
	}
};

// Round to 0.1%
const rollInflationRate = () => Math.round(sampleInflation() * 10) / 10;

const getInflatedGameAttributes = (inflation: number) => {
	const updatedGameAttributes: Partial<GameAttributesLeague> = {};

	for (const key of INFLATION_GAME_ATTRIBUTES) {
		const oldValue = g.get(key);
		const newValue = helpers.roundContract(oldValue * (1 + inflation / 100));
		if (oldValue !== newValue) {
			updatedGameAttributes[key] = helpers.roundContract(
				g.get(key) * (1 + inflation / 100),
			);
		}
	}
	return updatedGameAttributes;
};

const logInflation = (inflation: number, conditions: Conditions) => {
	const change = inflation > 0 ? "increased" : "decreased";
	const salaryCap = helpers.formatCurrency(g.get("salaryCap") / 1000, "M");
	logEvent(
		{
			type: "gameAttribute",
			text: `An inflation rate of ${inflation}% ${change} the salary cap to ${salaryCap}.`,
			tids: [],
			persistent: true,
			hideInLiveGame: true,
			extraClass: "",
			score: 20,
		},
		conditions,
	);
};

const doInflation = async (conditions: Conditions) => {
	if (await upcomingScheduledEventBlocksInflation()) {
		return;
	}

	const inflation = rollInflationRate();
	if (inflation === 0) {
		return;
	}

	const updatedGameAttributes = getInflatedGameAttributes(inflation);
	if (Object.keys(updatedGameAttributes).length > 0) {
		await setGameAttributes(updatedGameAttributes);
		logInflation(inflation, conditions);
	}
};

const getBestRecordTid = async () => {
	const teams = await getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: ORDER_TEAMS_SEASON_ATTRS,
		stats: ORDER_TEAMS_STATS,
		season: g.get("season"),
		showNoStats: true,
	});
	const ordered = await orderTeams(teams, teams);
	return ordered[0]!.tid;
};

const logChampNoPlayoffs = (tid: number, conditions: Conditions) => {
	const { abbrev, name } = g.get("teamInfoCache")[tid] ?? {};
	const url = helpers.leagueUrl([
		"roster",
		`${abbrev}_${tid}`,
		g.get("season"),
	]);
	logEvent(
		{
			type: "playoffs",
			text: `The <a href="${url}">${name}</a> finished in 1st place and are league champions!`,
			showNotification: true,
			hideInLiveGame: true,
			tids: [tid],
			score: 20,
			saveToDb: true,
		},
		conditions,
	);
};

const setChampNoPlayoffs = async (conditions: Conditions) => {
	const tid = await getBestRecordTid();
	const teamSeason = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsByTidSeason",
		[tid, g.get("season")],
	);
	if (!teamSeason) {
		return;
	}

	teamSeason.playoffRoundsWon = 0;
	teamSeason.hype = clamp(teamSeason.hype + 0.2, 0, 1);
	logChampNoPlayoffs(tid, conditions);
	await idb.cache.teamSeasons.put(teamSeason);
};

const SNAP_OUTCOMES = {
	real: { action: "retired due to", type: "retired" },
	fictional: { action: "was killed in", type: "tragedy" },
} as const;

const snapPlayer = async (p: Player, conditions: Conditions) => {
	if (!p.real) {
		p.diedYear = g.get("season");
	}
	const { action, type } = SNAP_OUTCOMES[p.real ? "real" : "fictional"];
	logEvent(
		{
			type,
			text: `${playerLink(p)} ${action} a Thanos snap.`,
			showNotification: false,
			pids: [p.pid],
			tids: [p.tid],
			score: 20,
		},
		conditions,
	);

	await retire(p, conditions, { logRetiredEvent: false });
};

const thanosSummaryText = (userSnappedPlayers: Player[]) => {
	const intro = "A Thanos event has occurred!";
	const numPlayers = userSnappedPlayers.length;
	if (numPlayers === 0) {
		return `${intro} Somehow your team did not lose any players.`;
	}
	const links = formatList(userSnappedPlayers.map(playerLink));
	return `${intro} Your team lost ${numPlayers} ${helpers.plural("player", numPlayers)}: ${links}.`;
};

const snapHalfOfLeague = async (conditions: Conditions) => {
	const activePlayers = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);
	shuffle(activePlayers);
	const snappedPlayers = activePlayers.slice(0, activePlayers.length / 2);

	// Before snapping, which retires the player off the team
	const userTid = g.get("userTid");
	const userSnappedPlayers = snappedPlayers.filter((p) => p.tid === userTid);

	for (const p of snappedPlayers) {
		await snapPlayer(p, conditions);
	}
	await idb.cache.players.putAll(snappedPlayers);
	return userSnappedPlayers;
};

// Another event won't happen within the next 2 seasons after one, to prevent running out of players
const thanosStrikes = () => {
	const thanosCooldownEnd = g.get("thanosCooldownEnd");
	return (
		(thanosCooldownEnd === undefined || g.get("season") >= thanosCooldownEnd) &&
		Math.random() < g.get("challengeThanosMode") / 100
	);
};

const doThanosMode = async (conditions: Conditions) => {
	if (!thanosStrikes()) {
		return;
	}
	const userSnappedPlayers = await snapHalfOfLeague(conditions);
	logEvent(
		{
			type: "tragedy",
			text: thanosSummaryText(userSnappedPlayers),
			showNotification: true,
			pids: [],
			tids: [g.get("userTid")],
			persistent: true,
		},
		conditions,
	);

	await setGameAttributes({ thanosCooldownEnd: g.get("season") + 3 });
};

const sisyphusOutcome = (swappedTid: number | undefined) => {
	const userTid = g.get("userTid");
	if (swappedTid === undefined) {
		return {
			text: "But somehow your roster is already the worst in the league, so it didn't do anything.",
			tids: [userTid],
		};
	}
	const teamInfo = g.get("teamInfoCache")[swappedTid]!;
	return {
		text: `Your roster has been swapped with the worst team in the league, the ${teamInfo.region} ${teamInfo.name}.`,
		tids: [userTid, swappedTid],
	};
};

const doSisyphusMode = async (conditions: Conditions) => {
	const { swappedTid } = await swapWorstRoster(true);
	const { text, tids } = sisyphusOutcome(swappedTid);

	logEvent(
		{
			type: "sisyphusTeam",
			text: `Sisyphus Mode activated! ${text}`,
			showNotification: true,
			hideInLiveGame: true,
			pids: [],
			tids,
			persistent: true,
			score: 20,
		},
		conditions,
	);
};

const awardPlayersOf = async (tid: number) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	for (const p of players) {
		addAward(p, { season: g.get("season"), type: "Won Championship" });
	}
	await idb.cache.players.putAll(players);
};

// Give award to all players on the championship team
const awardChampionshipTeam = async () => {
	const teams = await getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: ["playoffRoundsWon"],
		season: g.get("season"),
		active: true,
	});
	const numRounds = g.get("numGamesPlayoffSeries", "current").length;
	const t = teams.find((t2) => t2.seasonAttrs.playoffRoundsWon === numRounds);

	if (t !== undefined) {
		await awardPlayersOf(t.tid);
	}
	return t;
};

const retirementText = (p: Player) =>
	`${playerLink(p)} decided to retire in the prime of ${helpers.pronoun(g.get("gender"), "his")} career.`;

// Similar to the tragic death notification
const logPrimeRetirement = (p: Player, tid: number, conditions: Conditions) => {
	logEvent(
		{
			type: "tragedy",
			text: retirementText(p),
			showNotification: true,
			pids: [p.pid],
			tids: [tid],
			persistent: true,
			score: 20,
		},
		conditions,
	);
};

// Kill/retire player, depending on if he's a real player or not
const loseBestPlayer = async (
	bestPlayer: Player,
	tid: number,
	conditions: Conditions,
) => {
	if (!bestPlayer.real) {
		await killOne(conditions, bestPlayer);
		return;
	}
	await retire(bestPlayer, conditions);
	await idb.cache.players.put(bestPlayer);
	logPrimeRetirement(bestPlayer, tid, conditions);
};

const doChallengeLoseBestPlayer = async (conditions: Conditions) => {
	const tids = g.get("userTids");
	for (const tid of tids) {
		const players = await idb.cache.players.indexGetAll("playersByTid", tid);

		let bestOvr = 0;
		let bestPlayer: Player | undefined;
		for (const p of players) {
			const ovr = last(p.ratings).ovr;
			if (ovr > bestOvr) {
				bestOvr = ovr;
				bestPlayer = p;
			}
		}

		if (bestPlayer) {
			await loseBestPlayer(bestPlayer, tid, conditions);
		}
	}
};

const healInjury = (p: Player) => {
	if (p.injury.gamesRemaining > 0 || p.injury.type !== "Healthy") {
		const numGames = defaultGameAttributes.numGames[0].value;
		// This doesn't use g.get("numGames") because that would unfairly make injuries last longer if it was lower - if anything injury duration should be modulated based on that, but oh well
		if (p.injury.gamesRemaining <= numGames) {
			p.injury = {
				type: "Healthy",
				gamesRemaining: 0,
			};
		} else {
			p.injury.gamesRemaining -= numGames;
		}

		return true;
	}
	return false;
};

type RetiredByTeam = Map<number, Player[]>;

// Whether anything changed
const advanceYearsFreeAgent = (p: Player) => {
	if (p.tid === PLAYER.FREE_AGENT) {
		p.yearsFreeAgent += 1;
		return true;
	}
	if (p.tid >= 0 && p.yearsFreeAgent > 0) {
		p.yearsFreeAgent = 0;
		return true;
	}
	return false;
};

const processAnnualRetirement = async (
	p: Player,
	retiredPlayersByTeam: RetiredByTeam,
	conditions: Conditions,
) => {
	if (!shouldRetire(p)) {
		return advanceYearsFreeAgent(p);
	}
	if (p.tid >= 0) {
		retiredPlayersByTeam.getOrInsert(p.tid, []).push(p);
	}
	await retire(p, conditions);
	return true;
};

type AnnualContext = {
	repeatSeasonType: string | undefined;
	retiredPlayersByTeam: RetiredByTeam;
	conditions: Conditions;
};

// Heal injures - this happens for repeatSeasonType === "players" too!
const doAnnualTasks = async (p: Player, ctx: AnnualContext) => {
	const retirementUpdate =
		!ctx.repeatSeasonType &&
		(await processAnnualRetirement(
			p,
			ctx.retiredPlayersByTeam,
			ctx.conditions,
		));
	const healed = healInjury(p);
	return retirementUpdate || healed;
};

// Do annual tasks for each player, like checking for retirement
const runPlayerAnnualTasks = async (
	repeatSeasonType: string | undefined,
	conditions: Conditions,
) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);

	const ctx = { repeatSeasonType, retiredPlayersByTeam: new Map(), conditions };
	const playersToSave = [];
	for (const p of players) {
		if (await doAnnualTasks(p, ctx)) {
			playersToSave.push(p);
		}
	}
	await idb.cache.players.putAll(playersToSave);
	return ctx.retiredPlayersByTeam;
};

const retiredListText = (retiredPlayers: Player[]) =>
	retiredPlayers.map((p) => `${playerLink(p)} retired.`).join("<br>");

const logRetiredLists = (
	retiredPlayersByTeam: RetiredByTeam,
	conditions: Conditions,
) => {
	for (const [tid, retiredPlayers] of retiredPlayersByTeam) {
		logEvent(
			{
				type: "retiredList",
				text: retiredListText(retiredPlayers),
				showNotification: tid === g.get("userTid"),
				pids: retiredPlayers.map((p) => p.pid),
				tids: [tid],
				saveToDb: false,
			},
			conditions,
		);
	}
};

const NO_LOTTERY_DRAFT_TYPES: string[] = [
	"noLottery",
	"noLotteryReverse",
	"random",
];

const reviewSeasonEnd = async (conditions: Conditions) => {
	await clearPaidReleasedContracts();

	await updateStrategies();
	await achievement.check("afterAwards", conditions);
	await judgeLeagueObjectives();
	const response = await updateOwnerMood();
	if (response) {
		await genMessage(response.deltas, response.cappedDeltas);
	}
};

const doSeasonEndPlayerUpdates = async (
	repeatSeasonType: string | undefined,
	conditions: Conditions,
) => {
	const retiredPlayersByTeam = await runPlayerAnnualTasks(
		repeatSeasonType,
		conditions,
	);
	logRetiredLists(retiredPlayersByTeam, conditions);

	await reviewSeasonEnd(conditions);

	if (
		!repeatSeasonType &&
		NO_LOTTERY_DRAFT_TYPES.includes(g.get("draftType"))
	) {
		await genOrder(false, conditions);
	}
};

// Randomize order of doRelocate and doExpand, because we want one to block the other but not always the same one
const doRelocateOrExpand = async () => {
	if (Math.random() > 0.5) {
		const relocated = await doRelocate();
		if (!relocated) {
			await doExpand();
		}
	} else {
		const expanded = await doExpand();
		if (!expanded) {
			await doRelocate();
		}
	}
};

const closeSeason = async (conditions: Conditions) => {
	await doAwards(conditions);
	const t = await awardChampionshipTeam();

	// Check here after adding awards, for run_it_back
	await achievement.check("afterPlayoffs", conditions);

	await runHook("onSeasonEnd");
	await runHook("onSeasonReview");

	// Before the draft order, so the college season is closed when prospects are looked at
	await college.onSeasonOver(g.get("season"));
	await promoteCollegeClass();
	return t;
};

const runChallengeModes = async (
	champion: { tid: number } | undefined,
	conditions: Conditions,
) => {
	if (g.get("challengeLoseBestPlayer")) {
		await doChallengeLoseBestPlayer(conditions);
	}

	await doThanosMode(conditions);

	if (g.get("challengeSisyphusMode") && champion?.tid === g.get("userTid")) {
		await doSisyphusMode(conditions);
	}
};

// Don't redirect if we're viewing a live game now
const getSeasonSummaryRedirect = (liveGameInProgress: boolean) => {
	if (!liveGameInProgress) {
		return {
			url: helpers.leagueUrl(["history"]),
			text: "View season summary",
		};
	}
	local.unviewedSeasonSummary = true;
};

const runSeasonEnd = async (conditions: Conditions) => {
	if (g.get("numGamesPlayoffSeries").length === 0) {
		// Set champ of the league!
		await setChampNoPlayoffs(conditions);
	}

	const champion = await closeSeason(conditions);
	await runChallengeModes(champion, conditions);
};

const runOffseasonSteps = async (conditions: Conditions) => {
	const repeatSeasonType = g.get("repeatSeason")?.type;

	if (repeatSeasonType !== "playersAndRosters") {
		await doSeasonEndPlayerUpdates(repeatSeasonType, conditions);
	}

	if (g.get("gameOver")) {
		await achievement.check("afterFired", conditions);
	}

	await doInflation(conditions);
	await updateColaAfterPlayoffs();
	await doRelocateOrExpand();
};

const newPhaseBeforeDraft = async (
	conditions: Conditions,
	liveGameInProgress: boolean = false,
): Promise<PhaseReturn> => {
	// In case some weird situation results in games still in the schedule, clear them
	await idb.cache.schedule.clear();

	await runSeasonEnd(conditions);
	await runOffseasonSteps(conditions);

	const redirect = getSeasonSummaryRedirect(liveGameInProgress);
	await setGameAttributes({ riggedLottery: undefined });

	return { redirect, updateEvents: ["playerMovement"] };
};

export default newPhaseBeforeDraft;

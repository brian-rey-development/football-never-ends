import { clamp, last } from "@fne/kernel";
import {
	PLAYER,
	DEFAULT_PLAY_THROUGH_INJURIES,
	PHASE,
} from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import logEvent from "../../util/logEvent.ts";
import { toUI } from "../../util/toUI.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type {
	Contract,
	FlatContractInfo,
} from "../../../common/types/contract.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import type { PhaseReturn } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import type { Team, TeamSeason } from "../../../common/types/team.ts";
import { groupByUnique, maxBy } from "../../../common/utils.ts";
import { applyRealTeamInfo } from "../../../common/applyRealTeamInfo.ts";
import { choice, randInt, uniform } from "../../../common/random.ts";
import { playerLink } from "./playerLink.ts";
import { logTeamLogo, logTeamRename } from "./teamInfoLog.ts";
import { getTeamInfoCache } from "../team/getTeamInfoCache.ts";
import { getMetaAttribute } from "../../db/metaAttributes.ts";
import {
	addContract,
	createContract,
	refreshGuarantee,
	setContractDemandFromCurrentContract,
	truncateContractBefore,
} from "../contract/index.ts";
import {
	getContractExp,
	getCurrentContract,
	getNearestContractAmount,
} from "../../../common/contracts.ts";
import { userControlsTeam } from "../../util/userControlsTeam.ts";
import { MAX_LEVEL } from "@fne/football";
import { ATTRIBUTE_CENTER, ATTRIBUTE_SPREAD } from "../executive/index.ts";
import {
	aiPlan,
	developmentContext,
	effectivePlan,
	weakestFocusByTeam,
	type DevelopmentContext,
	type RosterPlayer,
} from "../executive/coach/index.ts";
import {
	loadStaffContext,
	type StaffContext,
} from "../executive/coach/index.ts";
import defaultBudgetLevel from "../finances/defaultBudgetLevel.ts";
import getLevelLastThree from "../finances/getLevelLastThree.ts";
import autoSign from "../freeAgents/autoSign.ts";
import { normalizeContractDemands } from "../freeAgents/normalizeContractDemands.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import addRatingsRow from "../player/addRatingsRow.ts";
import develop from "../player/develop.ts";
import genJerseyNumber from "../player/genJerseyNumber.ts";
import getPlayerFakeAge from "../player/getPlayerFakeAge.ts";
import setJerseyNumber from "../player/setJerseyNumber.ts";
import updateValues from "../player/updateValues.ts";
import genSeasonRow from "../team/genSeasonRow.ts";
import genStatsRow from "../team/genStatsRow.ts";
import resetTicketPrice from "../team/resetTicketPrice.ts";

// When a player changes teams or leaves his team at the start of a new season without a normal signing or release (repeat season, forced historical rosters), his contract just ends before this season
const endContractBeforeNewSeason = (
	p: Player,
	contract: Contract,
	newSeason: number,
) => {
	if (!truncateContractBefore(contract, newSeason)) {
		p.contracts = p.contracts.filter((row) => row !== contract);
	}
};

const toFreeAgent = (
	p: Player,
	newSeason: number,
	contractDemand?: FlatContractInfo,
) => {
	const currentContract = getCurrentContract(p);
	if (contractDemand) {
		p.contractDemand = contractDemand;
	} else {
		setContractDemandFromCurrentContract(p);
	}
	if (currentContract) {
		endContractBeforeNewSeason(p, currentContract, newSeason);
	}
	p.tid = PLAYER.FREE_AGENT;
};

const continuesRepeatContract = (
	currentContract: Contract,
	contract: FlatContractInfo,
	newSeason: number,
) =>
	getContractExp(currentContract) >= newSeason - 1 &&
	getNearestContractAmount(currentContract, newSeason) === contract.amount;

const extendRepeatContract = (
	p: Player,
	currentContract: Contract,
	contract: FlatContractInfo,
) => {
	while (getContractExp(currentContract) < contract.exp) {
		currentContract.amounts.push(contract.amount);
	}
	refreshGuarantee(currentContract, p.draft.round);
	delete p.contractDemand;
};

const replaceRepeatContract = (
	p: Player,
	currentContract: Contract | undefined,
	contract: FlatContractInfo,
	newSeason: number,
) => {
	if (currentContract) {
		endContractBeforeNewSeason(p, currentContract, newSeason);
	}
	const start = newSeason;
	addContract(p, createContract({ contract, start, type: "unknown" }));
};

// For repeat season, a player on a team has the same contract as when the repeated season started, with the same number of seasons remaining. Usually that's his current contract extended by a season. But if he signed a different contract (like re-signing at a new amount), that's replaced.
const setRepeatSeasonContract = (
	p: Player,
	tid: number,
	contract: FlatContractInfo,
	newSeason: number,
) => {
	const currentContract = getCurrentContract(p);
	p.tid = tid;

	if (
		currentContract &&
		continuesRepeatContract(currentContract, contract, newSeason)
	) {
		extendRepeatContract(p, currentContract, contract);
		return;
	}

	replaceRepeatContract(p, currentContract, contract, newSeason);
};

// Levels a standard deviation of owner frugality moves an AI team's coaching and facilities budget, small beside the 99 levels so market size stays the main driver of spending
const OWNER_BUDGET_SHIFT = 8;
const FRUGAL_BUDGET_KEYS: ReadonlySet<string> = new Set([
	"coaching",
	"facilities",
]);

const ownerBudgetLevel = (level: number, frugality: number) =>
	clamp(
		level -
			Math.round(
				(OWNER_BUDGET_SHIFT * (frugality - ATTRIBUTE_CENTER)) /
					ATTRIBUTE_SPREAD,
			),
		1,
		MAX_LEVEL,
	);

const rosterSummaries = (players: Player[]) => {
	const rosters = new Map<number, RosterPlayer[]>();
	for (const p of players) {
		if (p.tid < 0) {
			continue;
		}
		const ratings = last(p.ratings);
		const roster = rosters.get(p.tid) ?? [];
		roster.push({ pos: ratings.pos, ovr: ratings.ovr });
		rosters.set(p.tid, roster);
	}
	return rosters;
};

type TrainingFocus = ReturnType<typeof weakestFocusByTeam>;

const planTeamTraining = async (
	t: Team,
	focus: TrainingFocus,
	staff: StaffContext,
) => {
	const teamStaff = staff.forTeam(t.tid);
	if (!userControlsTeam(t.tid) && teamStaff.scheme !== undefined) {
		t.training = aiPlan(focus.get(t.tid), teamStaff.coach?.archetype);
		await idb.cache.teams.put(t);
	}
	return developmentContext(
		teamStaff.coachTraits.development,
		effectivePlan(t, teamStaff),
	);
};

// Football only. AI teams pick the focus where their roster is weakest and a camp intensity from their coach, then every team's plan becomes the context its players develop under this season. Averages and balanced normal plans need none, so those teams develop exactly as before.
const planTraining = async (
	teams: Team[],
	players: Player[],
	staff: StaffContext,
) => {
	const contexts = new Map<number, DevelopmentContext>();
	const active = teams.filter((t) => !t.disabled);
	const rosters = rosterSummaries(players);
	const activeRosters = new Map(
		active.map((t) => [t.tid, rosters.get(t.tid) ?? []]),
	);
	const focus = weakestFocusByTeam(activeRosters);
	for (const t of active) {
		const context = await planTeamTraining(t, focus, staff);
		if (context) {
			contexts.set(t.tid, context);
		}
	}
	return contexts;
};

type RepeatSeason = NonNullable<GameAttributesLeague["repeatSeason"]>;
type RealTeamInfo = NonNullable<
	Awaited<ReturnType<typeof getMetaAttribute<"realTeamInfo">>>
>;
type PopInfo = Record<string, { oldPop: number; newPop: number }>;

const SAME_REGION_OVERRIDES: Record<string, string> = {
	"San Jose": "San Francisco",
	"Golden State": "San Francisco",
	Brooklyn: "New York",
};

const BUDGET_KEYS = ["scouting", "coaching", "health", "facilities"] as const;

const logTeamInfoChange = (
	t: Team,
	old: { region: string; name: string; imgURL: string | undefined },
	newSeason: number,
) => {
	if (t.region !== old.region) {
		logTeamRename(t, old, newSeason, "teamRelocation");
	} else if (t.name !== old.name) {
		logTeamRename(t, old, newSeason, "teamRename");
	} else if (t.imgURL && t.imgURL !== old.imgURL) {
		logTeamLogo(t, newSeason);
	}
};

// Check if we need to override team info based on a season-specific entry in realTeamInfo. Returns whether the team changed.
const applySeasonRealTeamInfo = async (
	t: Team,
	realTeamInfo: RealTeamInfo | undefined,
	newSeason: number,
) => {
	if (!realTeamInfo || !t.srID || !realTeamInfo[t.srID]) {
		return false;
	}
	const { region, name, imgURL } = t;
	const options = { exactSeason: true };
	if (!applyRealTeamInfo(t, realTeamInfo, newSeason, options)) {
		return false;
	}
	await idb.cache.teams.put(t);
	logTeamInfoChange(t, { region, name, imgURL }, newSeason);
	return true;
};

const getPrevTeamSeason = async (
	t: Team,
	newSeason: number,
): Promise<TeamSeason | undefined> => {
	if (t.tid === g.get("userTid")) {
		const teamSeasons = await idb.merged.teamSeasons.getAll({
			tid: t.tid,
			seasons: [newSeason - 3, newSeason - 1],
		});
		return teamSeasons.at(-1);
	}
	return idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		t.tid,
		newSeason - 1,
	]);
};

// Mean population should stay constant, otherwise the economics change too much
const driftPopulation = (pop: number, region: string, popInfo: PopInfo) => {
	// Check if this is the same region as another team, in which case keep the populations in sync
	const actualRegion = SAME_REGION_OVERRIDES[region] ?? region;
	if (
		actualRegion !== "" &&
		popInfo[actualRegion] &&
		popInfo[actualRegion].oldPop === pop
	) {
		return popInfo[actualRegion].newPop;
	}
	const newPop = pop * uniform(0.98, 1.02);
	popInfo[actualRegion] = {
		oldPop: pop,
		newPop,
	};
	return newPop;
};

const addTeamSeasonRows = async (
	t: Team,
	newSeason: number,
	popInfo: PopInfo,
) => {
	// This is done BEFORE a new season row is added.
	const prevSeason = await getPrevTeamSeason(t, newSeason);
	const newTeamSeason = genSeasonRow(t, prevSeason);

	t.pop ??= newTeamSeason.pop;
	t.stadiumCapacity ??= newTeamSeason.stadiumCapacity;

	if (!g.get("equalizeRegions")) {
		t.pop = driftPopulation(t.pop, t.region, popInfo);
	}
	newTeamSeason.pop = t.pop;

	await idb.cache.teamSeasons.add(newTeamSeason);
	await idb.cache.teamStats.add(genStatsRow(t.tid));
};

// Returns whether any team's name, region or logo changed
const addNewSeasonRows = async (teams: Team[], newSeason: number) => {
	const realTeamInfo = await getMetaAttribute("realTeamInfo");
	const popInfo: PopInfo = {};

	let updatedTeams = false;
	for (const t of teams) {
		const changed = await applySeasonRealTeamInfo(t, realTeamInfo, newSeason);
		updatedTeams = updatedTeams || changed;

		if (!t.disabled) {
			await addTeamSeasonRows(t, newSeason, popInfo);
		}
	}
	return updatedTeams;
};

// Sometimes update budget items for AI teams
const refreshAiBudget = (t: Team, popRank: number, staff: StaffContext) => {
	for (const key of BUDGET_KEYS) {
		if (Math.random() < 0.5) {
			const level = defaultBudgetLevel(popRank);
			t.budget[key] = FRUGAL_BUDGET_KEYS.has(key)
				? ownerBudgetLevel(level, staff.forTeam(t.tid).ownerTraits.frugality)
				: level;
		}
	}
};

const resetAiTeamSettings = async (
	t: Team,
	popRank: number,
	staff: StaffContext,
) => {
	await resetTicketPrice(t, popRank);
	refreshAiBudget(t, popRank, staff);

	t.adjustForInflation = true;
	t.autoTicketPrice = true;
	t.keepRosterSorted = true;
	t.playThroughInjuries = DEFAULT_PLAY_THROUGH_INJURIES;
};

const updateActiveTeams = async (teams: Team[], staff: StaffContext) => {
	const activeTeams = teams.filter((t) => !t.disabled);
	const popRanks = helpers.getPopRanks(activeTeams);
	for (const [t, popRank] of Iterator.zip([activeTeams, popRanks], {
		mode: "strict",
	})) {
		if (!userControlsTeam(t.tid)) {
			await resetAiTeamSettings(t, popRank, staff);
		}

		// Persist all active teams, including user teams, for the t.pop and t.stadiumCapacity changes in the loop above
		await idb.cache.teams.put(t);
	}
};

const getCoachingLevels = async (teams: Team[], newSeason: number) => {
	const coachingLevels: Record<number, number> = {};
	for (const t of teams) {
		const teamSeasons = await idb.merged.teamSeasons.getAll({
			tid: t.tid,
			seasons: [newSeason - 3, newSeason - 1],
		});
		coachingLevels[t.tid] = await getLevelLastThree("coaching", {
			t,
			teamSeasons,
		});
	}
	return coachingLevels;
};

const loadOffseasonPlayers = async (
	newSeason: number,
	forceHistoricalRosters: boolean,
) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);

	if (forceHistoricalRosters) {
		// Also need to bring in the previous draft class who haven't been assigned a team yet
		players.push(
			...(await idb.cache.players.indexGetAll("playersByDraftYearRetiredYear", [
				[newSeason - 1],
				[newSeason - 1, Infinity],
			])),
		);
	}
	return players;
};

type Pronoun = (word: Parameters<typeof helpers.pronoun>[1]) => string;

const FAKE_AGE_REASONS: ((name: string, pronoun: Pronoun) => string)[] = [
	(name) => `A newly discovered Kenyan birth certificate suggests that ${name}`,
	(name, pronoun) =>
		`In a televised press conference, the parents of ${name} explained how they faked ${pronoun("his")} age as a child to make ${pronoun("him")} perform better against younger competition. ${pronoun("He")}`,
	(name) => `Internet sleuths on /r/nfl uncovered evidence that ${name}`,
	(name) => `Internet sleuths on Twitter uncovered evidence that ${name}`,
	(name, pronoun) =>
		`In an emotional interview on 60 Minutes, ${name} admitted that ${pronoun("he")}`,
	(name, pronoun) =>
		`During a preseason locker room interview, ${name} accidentally revealed that ${pronoun("he")}`,
	(name, pronoun) => `In a Reddit AMA, ${name} confirmed that ${pronoun("he")}`,
	(name) => `A recent Wikileaks report revealed that ${name}`,
	(name, pronoun) =>
		`A foreign ID from the stolen luggage of ${name} revealed ${pronoun("he")}`,
];

const fakeAgeReason = (name: string, gender: GameAttributesLeague["gender"]) =>
	choice(FAKE_AGE_REASONS)(name, (word) => helpers.pronoun(gender, word));

const logFakeAge = (p: Player, text: string, conditions: Conditions) => {
	logEvent(
		{
			type: "ageFraud",
			text,
			showNotification: p.tid === g.get("userTid"),
			pids: [p.pid],
			tids: [p.tid],
			persistent: true,
			score: 20,
		},
		conditions,
	);
};

// Small chance that a player was lying about his age!
const revealFakeAge = (
	players: Player[],
	newSeason: number,
	conditions: Conditions,
) => {
	const p = getPlayerFakeAge(players);
	if (!p) {
		return;
	}

	const years = randInt(1, 4);
	const age0 = newSeason - p.born.year;
	p.born.year -= years;
	const age1 = newSeason - p.born.year;
	const reason = fakeAgeReason(playerLink(p), g.get("gender"));
	const text = `${reason} is actually ${age1} years old, not ${age0} as was previously thought.`;
	logFakeAge(p, text, conditions);
};

type PlayersAndRosters = Extract<RepeatSeason, { type: "playersAndRosters" }>;

// Same contract as when the repeated season started, with the same number of seasons remaining
const shiftedContract = (
	info: PlayersAndRosters["players"][number],
	repeatSeason: PlayersAndRosters,
	newSeason: number,
) => {
	const contract = helpers.deepCopy(info.contract);
	contract.exp += newSeason - repeatSeason.startingSeason;
	return contract;
};

const repeatPlayersAndRosters = (
	p: Player,
	repeatSeason: PlayersAndRosters,
	newSeason: number,
) => {
	const info = repeatSeason.players[p.pid];
	if (!info) {
		toFreeAgent(p, newSeason);
		return;
	}
	const contract = shiftedContract(info, repeatSeason, newSeason);

	if (info.tid < 0) {
		toFreeAgent(p, newSeason, contract);
	} else {
		setRepeatSeasonContract(p, info.tid, contract, newSeason);
	}

	p.injury = helpers.deepCopy(info.injury);
};

// First entry for last season, so it skips injuries
const copyLastSeasonRatings = (p: Player, newSeason: number) => {
	const newRatings = helpers.deepCopy(
		p.ratings.find((pr) => pr.season === newSeason - 1),
	);
	if (newRatings) {
		newRatings.season += 1;
		p.ratings.push(newRatings);
	}
};

const repeatPlayerSeason = (
	p: Player,
	repeatSeason: RepeatSeason,
	newSeason: number,
) => {
	if (repeatSeason.type === "playersAndRosters") {
		repeatPlayersAndRosters(p, repeatSeason, newSeason);
	}
	copyLastSeasonRatings(p, newSeason);

	p.transactions = [];
	p.born.year += 1;
};

const developPlayerForNewSeason = (
	p: Player,
	coachingLevels: Record<number, number>,
	developmentContexts: Map<number, DevelopmentContext>,
) => {
	addRatingsRow(p);
	develop(
		p,
		1,
		false,
		coachingLevels[p.tid],
		false,
		developmentContexts.get(p.tid),
	);
};

type NewSeasonInputs = {
	repeatSeason: RepeatSeason | undefined;
	forceHistoricalRosters: boolean;
	newSeason: number;
};

type RollInputs = NewSeasonInputs & {
	coachingLevels: Record<number, number>;
	developmentContexts: Map<number, DevelopmentContext>;
};

const rollPlayerToNewSeason = (p: Player, inputs: RollInputs) => {
	const { repeatSeason, newSeason } = inputs;
	if (repeatSeason) {
		repeatPlayerSeason(p, repeatSeason, newSeason);
	} else {
		const { coachingLevels, developmentContexts } = inputs;
		developPlayerForNewSeason(p, coachingLevels, developmentContexts);
	}

	if (
		inputs.forceHistoricalRosters &&
		p.draft.year < newSeason &&
		p.tid !== PLAYER.RETIRED
	) {
		toFreeAgent(p, newSeason);
	}
};

// Loop through all non-retired players
const rollPlayersToNewSeason = (players: Player[], inputs: RollInputs) => {
	for (const p of players) {
		rollPlayerToNewSeason(p, inputs);
	}
};

const regenerateJerseyNumber = async (p: Player) => {
	setJerseyNumber(p, await genJerseyNumber(p), {
		phase: PHASE.PRESEASON,
	});
};

// Conflict! Who gets to keep the number? The one with the highest career peak ovr!
const reassignLosingNumbers = async (conflicts: Player[]) => {
	const peakOvr = (p: Player) => Math.max(...p.ratings.map((r) => r.ovr));
	const playerWhoKeepsIt = maxBy(conflicts, peakOvr);

	for (const p of conflicts) {
		if (p !== playerWhoKeepsIt) {
			await regenerateJerseyNumber(p);
		}
	}
};

// Conflicts with retired numbers or with teammates
const resolveJerseyNumberConflict = async (
	p: Player,
	roster: Player[],
	retiredJerseyNumbers: Set<string>,
) => {
	const jerseyNumber = p.jerseyNumber;
	if (jerseyNumber === undefined) {
		return;
	}
	if (retiredJerseyNumbers.has(jerseyNumber)) {
		await regenerateJerseyNumber(p);
		return;
	}

	const conflicts = roster.filter((p2) => p2.jerseyNumber === jerseyNumber);
	if (conflicts.length > 1) {
		await reassignLosingNumbers(conflicts);
	}
};

const resolveRosterJerseyNumbers = async (
	roster: Player[],
	retiredJerseyNumbers: Set<string>,
) => {
	for (const p of roster) {
		await resolveJerseyNumberConflict(p, roster, retiredJerseyNumbers);
	}

	// One more pass, for players without jersey numbers at all (draft picks)
	for (const p of roster) {
		if (p.jerseyNumber === undefined) {
			await regenerateJerseyNumber(p);
		}
	}
};

const resolveJerseyNumberConflicts = async (
	players: Player[],
	teamsByTid: Record<string, Team>,
) => {
	const playersByTeam = Map.groupBy(
		players.filter((p) => p.tid >= 0),
		(p) => p.tid,
	);
	for (const roster of playersByTeam.values()) {
		if (roster[0]) {
			const t = teamsByTid[roster[0].tid];
			const numbers = t?.retiredJerseyNumbers?.map((row) => row.number);
			await resolveRosterJerseyNumbers(roster, new Set(numbers));
		}
	}
};

const advanceSeason = async (
	repeatSeason: RepeatSeason | undefined,
	forceHistoricalRosters: boolean,
) => {
	if (repeatSeason?.type !== "playersAndRosters" && !forceHistoricalRosters) {
		await autoSign();
	}
	const newSeason = g.get("season") + 1;
	await setGameAttributes({
		season: newSeason,
	});
	await toUI("updateLocal", [
		{
			games: [],
		},
	]);
	return newSeason;
};

// Again, so updateValues can happen after new mean/std is calculated
const updateValuesAfterDevelopment = async (
	players: Player[],
	repeatSeason: RepeatSeason | undefined,
) => {
	local.playerOvrMeanStdStale = true;
	for (const p of players) {
		if (!repeatSeason) {
			// Update player values after ratings changes
			await updateValues(p);
		}
	}
};

const updateTeamsForNewSeason = async (teams: Team[], newSeason: number) => {
	const updatedTeams = await addNewSeasonRows(teams, newSeason);

	const staff = await loadStaffContext();
	await updateActiveTeams(teams, staff);

	if (updatedTeams) {
		await setGameAttributes({
			teamInfoCache: getTeamInfoCache(teams),
		});
	}
	return staff;
};

const resetContractDemands = async (repeatSeason: RepeatSeason | undefined) => {
	if (repeatSeason?.type !== "playersAndRosters") {
		await normalizeContractDemands({
			type: "dummyExpiringContracts",

			// Set this because otherwise the season+phase combo appears off when setting contract expiration
			nextSeason: true,
		});
	}
};

type DevelopInputs = NewSeasonInputs & {
	teams: Team[];
	staff: StaffContext;
	conditions: Conditions;
};

const maybeRevealFakeAge = (players: Player[], inputs: DevelopInputs) => {
	if (
		!inputs.repeatSeason &&
		!inputs.forceHistoricalRosters &&
		Math.random() < g.get("fakeAgeProb")
	) {
		revealFakeAge(players, inputs.newSeason, inputs.conditions);
	}
};

// Repeated seasons and historical rosters move players to new teams, and contract demands and jersey numbers read rosters from cache indexes, which only see a new team once the player is put back
const developPlayersForNewSeason = async (inputs: DevelopInputs) => {
	const { teams, newSeason, repeatSeason } = inputs;
	const coachingLevels = await getCoachingLevels(teams, newSeason);
	const forceHistorical = inputs.forceHistoricalRosters;
	const players = await loadOffseasonPlayers(newSeason, forceHistorical);

	const developmentContexts = repeatSeason
		? new Map<number, DevelopmentContext>()
		: await planTraining(teams, players, inputs.staff);
	maybeRevealFakeAge(players, inputs);
	rollPlayersToNewSeason(players, {
		...inputs,
		coachingLevels,
		developmentContexts,
	});
	await idb.cache.players.putAll(players);

	await updateValuesAfterDevelopment(players, repeatSeason);
	return players;
};

const finishRosters = async (
	players: Player[],
	teamsByTid: Record<string, Team>,
	repeatSeason: RepeatSeason | undefined,
) => {
	await resetContractDemands(repeatSeason);
	await resolveJerseyNumberConflicts(players, teamsByTid);
	await idb.cache.players.putAll(players);
};

const runNewSeason = async (conditions: Conditions) => {
	const repeatSeason = g.get("repeatSeason");
	const forceHistoricalRosters = g.get("forceHistoricalRosters");
	const newSeason = await advanceSeason(repeatSeason, forceHistoricalRosters);

	const teams = await idb.cache.teams.getAll();
	const teamsByTid = groupByUnique(teams, "tid");
	const staff = await updateTeamsForNewSeason(teams, newSeason);

	const base = { teams, staff, conditions, repeatSeason, newSeason };
	const inputs = { ...base, forceHistoricalRosters };
	const players = await developPlayersForNewSeason(inputs);
	await finishRosters(players, teamsByTid, repeatSeason);
};

const newPhasePreseason = async (
	conditions: Conditions,
): Promise<PhaseReturn> => {
	// In case some weird situation results in games still in the schedule, clear them
	await idb.cache.schedule.clear();

	await runNewSeason(conditions);

	return { updateEvents: ["playerMovement"] };
};

export default newPhasePreseason;

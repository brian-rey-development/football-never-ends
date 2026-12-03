import { updatePlayerAwards } from "../awards/awardsByPlayer.ts";
import g from "../../util/g.ts";
import type { AllStars, AllStarPlayer } from "../../../common/types/allStar.ts";
import type { Conditions } from "../../../common/types/env.ts";
import { PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import { orderBy } from "../../../common/utils.ts";
import { shuffle } from "../../../common/random.ts";
import { formatAll } from "../player/format/index.ts";

// This is from the old football awards system. Eventually should make All-Star teams use the same formulas as the default All-League awards...
// Football players from player.formatAll, with currentStats added in create
const mvpScoreStats = [
	"defSk",
	"defTckLoss",
	"defTckAst",
	"defTckSolo",
	"defFmbFrc",
	"defFmbRec",
	"defInt",
	"defPssDef",
	"rusYds",
	"rusTD",
	"fmbLost",
	"recYds",
	"recTD",
	"pssYds",
	"pssTD",
	"pssInt",
	"pba",
	"rba",
	"pbw",
	"rbw",
	"prTD",
	"krTD",
] as const;

type PlayerWithCurrentStats = {
	currentStats: Record<(typeof mvpScoreStats)[number], number>;
};

// Stats can be missing in historical data, treat that the same as 0
const getCurrentStats = (
	stats: Record<(typeof mvpScoreStats)[number], number | undefined>,
) => {
	const currentStats = {} as PlayerWithCurrentStats["currentStats"];
	for (const stat of mvpScoreStats) {
		currentStats[stat] = stats[stat] ?? 0;
	}
	return currentStats;
};

const dpoyScore = (p: PlayerWithCurrentStats) => {
	const s = p.currentStats;

	return (
		s.defSk * 4 +
		s.defTckLoss * 0.4 +
		s.defTckAst * 0.2 +
		s.defTckSolo * 0.4 +
		s.defFmbFrc * 3 +
		s.defFmbRec * 3 +
		s.defInt * 6 +
		s.defPssDef * 2
	);
};
const opoyScore = (p: PlayerWithCurrentStats) => {
	const s = p.currentStats;
	let rushing = s.rusYds * 0.125 + s.rusTD * 6 - s.fmbLost * 2;
	const receiving = s.recYds * 0.0975 + s.recTD * 6;

	// Penalty for rushing QBs
	if (s.pssYds > s.rusYds) {
		rushing *= 0.5;
	}

	return rushing + receiving;
};
const offScore = (p: PlayerWithCurrentStats) => {
	const s = p.currentStats;
	const passing = s.pssYds * 0.04 + s.pssTD * 4 - s.pssInt * 2.5;
	const rushingReceiving = opoyScore(p);

	return 1.1 * passing + rushingReceiving;
};
const poyScore = (p: PlayerWithCurrentStats) => {
	const s = p.currentStats;
	const attempts = s.pba + s.rba;
	if (attempts === 0) {
		return 0;
	}

	// Account for rate and volume
	return ((s.pbw + s.rbw) / attempts) * Math.sqrt(attempts);
};
const mvpScore = (p: PlayerWithCurrentStats) => {
	const s = p.currentStats;
	const offense = offScore(p);
	const defense = 2.25 * dpoyScore(p);
	const returns = (s.prTD + s.krTD) * 6;
	const blocking = 4 * poyScore(p);

	return offense + defense + returns + blocking;
};

type Candidate = {
	pid: number;
	tid: number;
	name: string;
	injury: { gamesRemaining: number };
	ratings: { pos: string };
};

type Selection = {
	allStars: AllStars;
	healthyPids: Set<number>;
};

type PickProgress = {
	count: number;
	failed: boolean;
};

const POSITION_COUNTS = {
	QB: 3,
	RB: 3,
	WR: 5,
	TE: 2,
	OL: 6,
	DL: 6,
	LB: 5,
	S: 4,
	CB: 4,
	K: 1,
	P: 1,
};

const addCandidate = (selection: Selection, p: Candidate) => {
	const obj: AllStarPlayer = {
		pid: p.pid,
		tid: p.tid,
		name: p.name,
	};

	const healthy = p.injury.gamesRemaining === 0;

	if (healthy) {
		selection.healthyPids.add(p.pid);
	} else {
		obj.injured = true;
	}

	selection.allStars.remaining.push(obj);

	return healthy;
};

const takeSlot = (
	selection: Selection,
	queue: Candidate[] | undefined,
	progress: PickProgress,
) => {
	let p = queue?.shift();
	while (p) {
		if (addCandidate(selection, p)) {
			progress.count += 1;
			return;
		}
		p = queue!.shift();
	}
	progress.failed = true;
};

const getPositionSlots = (positionCounts: Record<string, number>) => {
	const positions = [];
	for (const [pos, numPlayers] of Object.entries(positionCounts)) {
		for (let i = 0; i < numPlayers; i++) {
			positions.push(pos);
		}
	}

	// If we need more than the default positions, they should be random
	shuffle(positions);
	return positions;
};

const takeFromEachPosition = (
	selection: Selection,
	positions: string[],
	playersByPos: Partial<Record<string, Candidate[]>>,
	numTeams: 1 | 2,
	numPlayersNeeded: number,
	progress: PickProgress,
) => {
	for (const pos of positions) {
		// Take 2 players from every position, if we're doing 2 teams at once, because they will alternate as selected for teams
		for (let i = 0; i < numTeams; i++) {
			takeSlot(selection, playersByPos[pos], progress);
		}

		if (progress.count >= numPlayersNeeded) {
			break;
		}
	}
};

const pickAllStarsByPosition = (
	selection: Selection,
	candidates: Candidate[],
	numTeams: 1 | 2,
	numPlayersNeeded: number,
) => {
	const positions = getPositionSlots(POSITION_COUNTS);
	const playersByPos = Object.groupBy(candidates, (p) => p.ratings.pos);
	const progress: PickProgress = { count: 0, failed: false };

	while (progress.count < numPlayersNeeded && !progress.failed) {
		takeFromEachPosition(
			selection,
			positions,
			playersByPos,
			numTeams,
			numPlayersNeeded,
			progress,
		);
	}

	return !progress.failed;
};

const pickAllStars = (
	selection: Selection,
	candidates: Candidate[],
	numTeams: 1 | 2,
) =>
	pickAllStarsByPosition(
		selection,
		candidates,
		numTeams,
		numTeams * g.get("allStarNum"),
	);

const resolveAllStarType = () => {
	let allStarType = g.get("allStarType");
	if (allStarType === "draft") {
		allStarType = "byConf";
	}
	if (allStarType === "byConf" && g.get("confs").length !== 2) {
		allStarType = "top";
	}
	return allStarType;
};

const getPlayersByConf = async (sortedPlayers: Candidate[]) => {
	const cidsByTid: Record<number, number> = {};
	const teams = await idb.cache.teams.getAll();
	for (const t of teams) {
		cidsByTid[t.tid] = t.cid;
	}

	const grouped = Map.groupBy(
		sortedPlayers.filter((p) => p.tid >= 0),
		(p) => cidsByTid[p.tid]!,
	);

	// Sorting is to make sure lowest cid is first
	return orderBy(grouped, (row) => row[0], "asc").map((row) => row[1]);
};

const pickEachConf = (selection: Selection, groupedPlayers: Candidate[][]) => {
	if (groupedPlayers.length !== 2) {
		return false;
	}
	for (const confPlayers of groupedPlayers) {
		if (!pickAllStars(selection, confPlayers, 1)) {
			return false;
		}
	}
	return true;
};

// Try byConf, but if it fails, the caller falls back on top
const pickAllStarsByConf = async (
	selection: Selection,
	sortedPlayers: Candidate[],
) => {
	const groupedPlayers = await getPlayersByConf(sortedPlayers);
	if (pickEachConf(selection, groupedPlayers)) {
		return true;
	}
	// Reset if it failed to find enough players, don't do it by conf
	selection.healthyPids = new Set();
	selection.allStars.remaining = [];
	return false;
};

const assignTopPlayerToTeam = (
	selection: Selection,
	team: AllStars["teams"][number],
) => {
	const { allStars, healthyPids } = selection;
	const ind = allStars.remaining.findIndex(({ pid }) => healthyPids.has(pid));
	team.push(allStars.remaining[ind]!);
	allStars.remaining.splice(ind, 1);
};

const assignTeamsByConf = (selection: Selection) => {
	const { allStars } = selection;
	const allStarNum = g.get("allStarNum");
	// First half of allStars.remaining is 1st conference, second half is 2nd conference
	for (const i of [0, 1] as const) {
		while (allStars.teams[i].length < allStarNum) {
			assignTopPlayerToTeam(selection, allStars.teams[i]);
		}
	}

	// Order by cid ascending, same as players
	const confNames = orderBy(Object.values(g.get("confs")), "cid", "asc").map(
		(conf) => conf.name,
	);
	allStars.teamNames[1] = `${confNames[1]}`;
	allStars.teamNames[0] = `${confNames[0]}`;
};

const assignTeamsSnake = (selection: Selection) => {
	const { allStars, healthyPids } = selection;
	// Alternate team assignment when going through list of players, in snake fashion
	const snakeOrder = Math.random() < 0.5 ? [0, 1, 1, 0] : [1, 0, 0, 1];
	let i = 0;
	while (
		allStars.teams[0].length + allStars.teams[1].length <
		healthyPids.size
	) {
		const teamIndex = snakeOrder[i % snakeOrder.length]!;
		assignTopPlayerToTeam(selection, allStars.teams[teamIndex]!);
		i += 1;
	}

	allStars.teamNames[1] = "All-Stars 1";
	allStars.teamNames[0] = "All-Stars 2";
};

const getSortedPlayers = async () => {
	const playersAll = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);
	const players = await formatAll(playersAll, {
		attrs: ["pid", "firstName", "name", "tid", "injury"],
		ratings: ["pos", "ovr"],
		stats: [...mvpScoreStats],
		season: g.get("season"),
		mergeStats: "totOnly",

		// This is needed if the ASG happens before any normal games are played
		showNoStats: true,
	});

	return orderBy(
		players,
		[
			(p) => mvpScore({ currentStats: getCurrentStats(p.stats) }),
			(p) => p.ratings.ovr,
		],
		["desc", "desc"],
	);
};

// Do awards first, before picking captains, so remaining has all players
const saveAllStarAwards = async (
	allStars: AllStars,
	conditions: Conditions,
) => {
	const awardsToSave = allStars.remaining.map((p) => ({
		pid: p.pid,
		tid: p.tid,
		name: p.name,
		award: { type: "All-Star" },
	}));
	await updatePlayerAwards({
		awardsToDelete: [],
		awardsToSave,
		logEventInfo: { conditions },
		season: g.get("season"),
	});
};

const pickInitialAllStars = async (
	selection: Selection,
	sortedPlayers: Candidate[],
) => {
	const allStarType = resolveAllStarType();
	if (allStarType === "byConf") {
		if (await pickAllStarsByConf(selection, sortedPlayers)) {
			return allStarType;
		}
	}

	pickAllStars(selection, sortedPlayers, 2);
	return allStarType === "byConf" ? "top" : allStarType;
};

const create = async (conditions: Conditions) => {
	const allStars: AllStars = {
		season: g.get("season"),
		teamNames: ["", ""],
		teams: [[], []],
		remaining: [],
		finalized: false,
		type: "top",
	};
	const sortedPlayers = await getSortedPlayers();
	const selection: Selection = { allStars, healthyPids: new Set<number>() };
	const allStarType = await pickInitialAllStars(selection, sortedPlayers);

	await saveAllStarAwards(allStars, conditions);

	if (allStarType === "byConf") {
		assignTeamsByConf(selection);
	} else {
		assignTeamsSnake(selection);
	}

	allStars.type = allStarType;

	return allStars;
};

export default create;

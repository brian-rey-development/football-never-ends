import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { loadTraitContext } from "../executive/gm/index.ts";
import { loadTeamPerception } from "../player/teamPerception.ts";
import type { Player } from "../../../common/types/player.ts";
import type { Team } from "../../../common/types/team.ts";
import getPayroll from "./getPayroll.ts";
import {
	dwellIsOver,
	footballStrategyScore,
	leagueReferenceOf,
	type StrategyInputs,
} from "./strategyScore.ts";
import { formatAll } from "../player/format/index.ts";

const DEFAULT_STRATEGY_THRESHOLD = 20;

const STAR_MIN_VALUE = 65;
const STAR_MAX_AMOUNT = 5;
const STAR_MAX_AGE = 25;

type PerceiveValue = (tid: number, p: Player) => { value: number };

const decideStrategy = (
	score: number,
	current: Team["strategy"],
	[contendAbove, rebuildBelow]: readonly [number, number],
): Team["strategy"] => {
	if (score > contendAbove && current === "rebuilding") {
		return "contending";
	}
	if (score < rebuildBelow && current === "contending") {
		return "rebuilding";
	}
	return current;
};

const getTeamSeason = (season: number, tid: number) =>
	idb.cache.teamSeasons.indexGet("teamSeasonsBySeasonTid", [season, tid]);

// Football has ties and few games, so a tie is half a win there
const winsOf = (teamSeason: { won: number; tied: number }, football: boolean) =>
	football ? teamSeason.won + teamSeason.tied / 2 : teamSeason.won;

const loadFormattedRoster = async (t: Team) => {
	const playersAll = await idb.cache.players.indexGetAll("playersByTid", t.tid);
	const players = await formatAll(playersAll, {
		season: g.get("season"),
		tid: t.tid,
		attrs: ["pid", "age", "value", "contract"],
		stats: ["min"],
	});
	return { playersAll, players };
};

type RosterPlayer = Awaited<
	ReturnType<typeof loadFormattedRoster>
>["players"][number];

// Is a young star about to get a pay raise and eat up all the cap after this season?
const isYoungStar = (p: RosterPlayer, value: number, season: number) =>
	value > STAR_MIN_VALUE &&
	p.contract.exp === season + 1 &&
	p.contract.amount <= STAR_MAX_AMOUNT &&
	p.age <= STAR_MAX_AGE;

const sumAges = (players: RosterPlayer[]) => {
	let ageTimesMin = 0;
	let totalMin = 0;
	let totalAge = 0;
	for (const p of players) {
		const min = p.stats.min ?? 0;
		ageTimesMin += p.age * min;
		totalMin += min;
		totalAge += p.age;
	}
	return { ageTimesMin, totalMin, totalAge };
};

// perceive is only given in football, where the front office judges its young stars by its own scouting and not by their true ratings
const readRoster = async (t: Team, perceive: PerceiveValue | undefined) => {
	const { playersAll, players } = await loadFormattedRoster(t);
	const byPid = new Map(playersAll.map((p) => [p.pid, p]));
	const valueOf = (p: RosterPlayer) => {
		const raw = byPid.get(p.pid);
		return perceive && raw ? perceive(t.tid, raw).value : p.value;
	};
	const season = g.get("season");
	const youngStars = players.filter((p) =>
		isYoungStar(p, valueOf(p), season),
	).length;

	// Average age, weighted by minutes played. A football roster that has not played yet is read by its plain average, so one team cannot leave the league reference undefined.
	const { ageTimesMin, totalMin, totalAge } = sumAges(players);
	const plainAge = perceive && totalMin === 0 && players.length > 0;
	return {
		youngStars,
		age: plainAge ? totalAge / players.length : ageTimesMin / totalMin,
	};
};

const readRecord = async (tid: number, football: boolean) => {
	const season = g.get("season");
	const teamSeason = await getTeamSeason(season, tid);
	if (!teamSeason) {
		return;
	}
	const teamSeasonOld = await getTeamSeason(season - 1, tid);
	const won = winsOf(teamSeason, football);
	const dWon = teamSeasonOld ? won - winsOf(teamSeasonOld, football) : 0;
	return { won, dWon };
};

const readInputs = async (
	t: Team,
	perceive: PerceiveValue | undefined,
): Promise<StrategyInputs | undefined> => {
	const football = perceive !== undefined;
	const record = await readRecord(t.tid, football);
	if (!record) {
		return;
	}
	const payroll = football ? await getPayroll(t.tid, g.get("season") + 1) : 0;
	const capRoomShare = football ? 1 - payroll / g.get("salaryCap") : 0;
	return { ...record, capRoomShare, ...(await readRoster(t, perceive)) };
};

type StrategyRow = { t: Team; inputs: StrategyInputs };

const readRows = async (teams: Team[], perceive: PerceiveValue) => {
	const rows: StrategyRow[] = [];
	for (const t of teams) {
		const inputs = await readInputs(t, perceive);
		if (inputs) {
			rows.push({ t, inputs });
		}
	}
	return rows;
};

type ReviewContext = {
	season: number;
	numGames: number;
	league: ReturnType<typeof leagueReferenceOf>;
};

type TraitContext = Awaited<ReturnType<typeof loadTraitContext>>;

const getThresholds = (traits: TraitContext, tid: number) => {
	const knobs = traits.forTeam(tid)?.knobs;
	return [
		knobs?.strategyThreshold ?? DEFAULT_STRATEGY_THRESHOLD,
		knobs?.rebuildThreshold ?? -DEFAULT_STRATEGY_THRESHOLD,
	] as const;
};

const reviewStrategy = async (
	row: StrategyRow,
	traits: TraitContext,
	context: ReviewContext,
) => {
	const { t, inputs } = row;
	if (!dwellIsOver(context.season, t.strategySince)) {
		return;
	}
	const score = footballStrategyScore(inputs, context.numGames, context.league);
	const thresholds = getThresholds(traits, t.tid);
	const strategy = decideStrategy(score, t.strategy, thresholds);
	if (strategy !== t.strategy) {
		t.strategy = strategy;
		t.strategySince = context.season;
		await idb.cache.teams.put(t);
	}
};

/**
 * Update team strategies (contending or rebuilding) for every team in the league.
 *
 * Basically.. switch to rebuilding if you're old and your success is fading, and switch to contending if you have a good amount of young talent on rookie deals and your success is growing.
 *
 * In football the record counts in 82 game units, age and cap room count against the league, and a team that changed direction holds it for a few seasons.
 *
 * @memberOf core.team
 * @return {Promise}
 */
const updateStrategies = async () => {
	const teams = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);
	const traits = await loadTraitContext();
	const perceive = await loadTeamPerception(
		teams.map((t) => t.tid),
		{ ovrs: false },
	);

	const rows = await readRows(teams, perceive);
	const league = leagueReferenceOf(rows.map((row) => row.inputs));
	const context = {
		season: g.get("season"),
		numGames: g.get("numGames"),
		league,
	};
	for (const row of rows) {
		await reviewStrategy(row, traits, context);
	}
};

export default updateStrategies;

import { CollegeStream, deriveSeed, last, type Rng } from "@fne/kernel";
import { DEFAULT_LEVEL } from "@fne/football";
import type { CollegeCareer, CollegeTeam, CollegeSeason } from "@fne/college";
import type {
	Player,
	PlayerBioInfoProcessed,
} from "../../../../common/types/player.ts";
import local from "../../../util/local.ts";
import { programsLosingCoach } from "../ports/programsLosingCoach.ts";
import { loadNames } from "../../../util/loadNames.ts";
import {
	type CollegePatch,
	forEachCollegePlayer,
	nextCollegePid,
	primePids,
	readAllRecords,
	readCollegeWorld,
	readRecord,
	stageDelete,
	stagePatch,
	stagePlayersNow,
	stageRecord,
} from "../io/db.ts";
import {
	buildRosterRecord,
	type Depth,
	redshirts,
	type RosterPlayer,
	setDepth,
	toRosterPlayer,
	careerOf,
	seasonsPlayedAfter,
	chooseDeparture,
	collegeViewOf,
	type Departure,
	type DraftContext,
	matchRecruits,
	PLAN_POSITIONS,
	type PlanPosition,
	POSITION_PLAN,
	withSeededStream,
	driftPrestige,
	groupOf,
	updateRegime,
	chooseTransfers,
	MIN_ROSTER,
	type TransferMove,
} from "@fne/college";
import { developSync } from "../ports/developSync.ts";
import { rosterNumbers } from "../ports/jerseys.ts";
import { exclusiveRun, type Run } from "./runs.ts";
import { leagueCollegeSeed } from "../io/seed.ts";
import { generateCollegeClass } from "../ports/recruitRows.ts";
import { coachNamer } from "../ports/coachNames.ts";

export const OFFSEASON_STEPS = [
	CollegeStream.depart,
	CollegeStream.develop,
	CollegeStream.regimes,
	CollegeStream.recruit,
	CollegeStream.depth,
] as const;

type StepName = (typeof OFFSEASON_STEPS)[number];

// Players a program wants at a position after recruiting. The default is the position plan, and a new world asks for less while it fills up.
export type RosterTarget = (ctid: number, pos: PlanPosition) => number;

export type OffseasonOptions = {
	rosterTarget?: RosterTarget;
	// What the pro league says about its coming draft. Without it nobody is promoted and nobody waits as undrafted.
	draft?: DraftContext<Player>;
};

type Slots = Record<PlanPosition, number>;

// A step reads first, then does its random work and its staging in one go, so a save never falls in the middle of it
// What a step returns is written to the season document together with its marker
type Apply = (rng: Rng) => Partial<CollegeSeason> | void;
type Step = (season: number, options: OffseasonOptions) => Promise<Apply>;

const allPlayers = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const allTeams = async () =>
	(await readAllRecords("collegeTeams")).sort((a, b) => a.ctid - b.ctid);

const bioInfo = async (): Promise<PlayerBioInfoProcessed> => {
	local.playerBioInfo ??= await loadNames();
	return local.playerBioInfo;
};

const forgetDeparted = (doc: CollegeSeason | undefined) => {
	if (doc?.departed) {
		const { departed: _names, ...rest } = doc;
		stageRecord("collegeSeasons", rest);
	}
};

const ROUGH_TEAMS = 32;

// With no pro league to ask, as when a world is built, players still declare, on a rough reading of their worth, and nobody is promoted
const NO_DRAFT: DraftContext<Player> = {
	value: (p) => (last(p.ratings).ovr + last(p.ratings).pot) / 2,
	room: 0,
	undrafted: 0,
	teams: ROUGH_TEAMS,
};

type Waiting = NonNullable<CollegeCareer["left"]>;

const waitsAs = (p: Player, season: number, as: Waiting["as"]) =>
	careerOf(p).left?.season === season && careerOf(p).left?.as === as;

// A step that is run again finds the players it already marked, and they count against the places left
const placesLeft = (
	draft: DraftContext<Player>,
	waiting: Player[],
	season: number,
): DraftContext<Player> => {
	const marked = (as: Waiting["as"]) =>
		waiting.filter((p) => waitsAs(p, season, as)).length;
	return {
		...draft,
		room: Math.max(0, draft.room - marked("pool")),
		undrafted: Math.max(0, draft.undrafted - marked("undrafted")),
	};
};

const markWaiting = (players: Player[], season: number, as: Waiting["as"]) => {
	for (const p of players) {
		const collegeCareer = { ...careerOf(p), left: { season, as } };
		stagePatch(p.pid, { set: { collegeCareer } });
	}
};

const namesOf = (players: Player[]) =>
	Object.fromEntries(
		players.map((p) => [p.pid, `${p.firstName} ${p.lastName}`]),
	);

// A class the pro league never took, as when its draft was already over
const staleOf = (waiting: Player[], season: number) =>
	waiting.filter((p) => careerOf(p).left!.season < season);

const applyDeparture = (
	chosen: Departure<Player>,
	stale: Player[],
	season: number,
) => {
	stageDelete([...chosen.gone, ...stale].map((p) => p.pid));
	markWaiting(chosen.pool, season, "pool");
	markWaiting(chosen.undrafted, season, "undrafted");
	return {
		departed: namesOf([...chosen.pool, ...chosen.undrafted, ...chosen.gone]),
	};
};

const depart: Step = async (season, { draft = NO_DRAFT }) => {
	const { active: players, waiting } = await readCollegeWorld();
	const roster = await readRecord("collegeRosters", season);
	const teams = await allTeams();
	const before = await readRecord("collegeSeasons", season - 1);
	return () => {
		const seed = leagueCollegeSeed();
		const view = collegeViewOf(players, season, seed, roster, teams);
		const places = placesLeft(draft, waiting, season);
		forgetDeparted(before);
		return applyDeparture(
			chooseDeparture(view, places),
			staleOf(waiting, season),
			season,
		);
	};
};

const developed = (
	p: Player,
	season: number,
	level: number,
	rng: Rng,
): CollegePatch => {
	const row = { ...last(p.ratings), season: season + 1 };
	const copy: Player = { ...p, ratings: [...p.ratings, row] };
	developSync(copy, level, rng);
	const seasonsPlayed = seasonsPlayedAfter(careerOf(p), season);
	return {
		appendRatings: row,
		set: {
			weight: copy.weight,
			collegeCareer: { ...careerOf(p), seasonsPlayed },
		},
	};
};

const levelFor = (p: Player, teams: Map<number, CollegeTeam>) => {
	const pos = toRosterPlayer(p).pos;
	return (
		teams.get(careerOf(p).ctid)?.regime.devLevels[groupOf(pos)] ?? DEFAULT_LEVEL
	);
};

const develop: Step = async (season) => {
	const players = await allPlayers();
	const teams = new Map((await allTeams()).map((team) => [team.ctid, team]));
	return (rng) => {
		for (const p of players) {
			if (last(p.ratings).season <= season) {
				stagePatch(p.pid, developed(p, season, levelFor(p, teams), rng));
			}
		}
	};
};

const regimes: Step = async (season) => {
	const teams = await allTeams();
	const names = await bioInfo();
	const hiredAway = await programsLosingCoach(season);
	return (rng) => {
		for (const team of teams) {
			const next = driftPrestige(
				updateRegime(
					rng,
					team,
					season,
					coachNamer(names, rng),
					hiredAway.has(team.ctid),
				),
				season,
			);
			if (next !== team) {
				stageRecord("collegeTeams", next);
			}
		}
	};
};

const countAt = (roster: RosterPlayer[], pos: PlanPosition) =>
	roster.filter((p) => p.pos === pos).length;

const openSlots = (
	teams: CollegeTeam[],
	rosters: Map<number, RosterPlayer[]>,
	target: RosterTarget,
) =>
	new Map(
		teams.map(({ ctid }) => {
			const roster = rosters.get(ctid) ?? [];
			const open = PLAN_POSITIONS.map((pos) => [
				pos,
				Math.max(0, target(ctid, pos) - countAt(roster, pos)),
			]);
			return [ctid, Object.fromEntries(open) as Slots];
		}),
	);

const totalOf = (slots: Map<number, Slots>) =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [
			pos,
			[...slots.values()].reduce((sum, team) => sum + team[pos], 0),
		]),
	) as Slots;

const byProgram = (players: Player[]) => {
	const rosters = new Map<number, RosterPlayer[]>();
	for (const p of players) {
		const player = toRosterPlayer(p);
		rosters.set(player.ctid, [...(rosters.get(player.ctid) ?? []), player]);
	}
	return rosters;
};

const planTarget: RosterTarget = (_ctid, pos) => POSITION_PLAN[pos];

const transferred = (
	p: Player,
	move: TransferMove,
	season: number,
	to: CollegeTeam,
): Player => {
	const career = careerOf(p);
	const { fromCtid, toCtid } = move;
	const transfers = [
		...career.transfers,
		{ season: season + 1, fromCtid, toCtid },
	];
	return {
		...p,
		college: to.name,
		collegeCareer: { ...career, ctid: toCtid, transfers },
	};
};

// Own stream, so the moves do not change what the recruiting draws
const applyTransfers = (
	players: Player[],
	teams: CollegeTeam[],
	season: number,
) => {
	const seed = deriveSeed(leagueCollegeSeed(), season, CollegeStream.transfer);
	const moves = withSeededStream(seed, (rng) =>
		chooseTransfers(rng, players, teams, season),
	);
	const byCtid = new Map(teams.map((team) => [team.ctid, team]));
	const moved = new Map(moves.map((move) => [move.pid, move]));
	return players.map((p) => {
		const move = moved.get(p.pid);
		if (!move) {
			return p;
		}
		const row = transferred(p, move, season, byCtid.get(move.toCtid)!);
		stagePatch(p.pid, {
			set: { college: row.college, collegeCareer: row.collegeCareer },
		});
		return row;
	});
};

const recruit: Step = async (season, { rosterTarget = planTarget }) => {
	const [players, teams, bio] = [
		await allPlayers(),
		await allTeams(),
		await bioInfo(),
	];
	return (rng) => {
		const settled = applyTransfers(players, teams, season);
		const open = openSlots(teams, byProgram(settled), rosterTarget);
		const recruits = generateCollegeClass(rng, totalOf(open), season + 1, bio);
		matchRecruits(rng, recruits, teams, open);
		stagePlayersNow(recruits.map((r) => r.row));
	};
};

const markRedshirts = (
	roster: RosterPlayer[],
	depth: Depth,
	season: number,
	careers: Map<number, CollegeCareer>,
) => {
	const shirts = new Set(redshirts(roster, depth, season));
	for (const player of roster.filter((p) => shirts.has(p.pid))) {
		player.redshirted = true;
		const collegeCareer = { ...careers.get(player.pid)!, redshirted: true };
		stagePatch(player.pid, { set: { collegeCareer } });
	}
};

// A program that cannot field a team yet, in the first years of a new world, has no depth chart
const numberRoster = (roster: RosterPlayer[], rows: Map<number, Player>) => {
	const numbered = roster.map((p) => ({
		...p,
		jerseyNumber: rows.get(p.pid)!.jerseyNumber,
	}));
	for (const [pid, jerseyNumber] of rosterNumbers(numbered)) {
		if (rows.get(pid)!.jerseyNumber !== jerseyNumber) {
			stagePatch(pid, { set: { jerseyNumber } });
		}
	}
};

const fieldsTeam = ([, roster]: [number, RosterPlayer[]]) =>
	roster.length >= MIN_ROSTER;

const depth: Step = async (season) => {
	const players = await allPlayers();
	return () => {
		const careers = new Map(players.map((p) => [p.pid, careerOf(p)]));
		const rows = new Map(players.map((p) => [p.pid, p]));
		const rosters = new Map([...byProgram(players)].filter(fieldsTeam));
		const depths = new Map<number, Depth>();
		for (const [ctid, roster] of rosters) {
			numberRoster(roster, rows);
			depths.set(ctid, setDepth(roster));
			markRedshirts(roster, depths.get(ctid)!, season + 1, careers);
		}
		stageRecord(
			"collegeRosters",
			buildRosterRecord(season + 1, rosters, depths),
		);
	};
};

const STEPS: Record<StepName, Step> = {
	depart,
	develop,
	regimes,
	recruit,
	depth,
};

// The offseason moves players on, so a season that was played has to be written to their rows first
const assertClosed = (doc: CollegeSeason | undefined, season: number) => {
	if (doc?.revealedWeek && !doc.closed) {
		throw new Error(
			`College season ${season} has to be closed before its offseason`,
		);
	}
};

const stageMarker = (
	doc: Partial<CollegeSeason> | undefined,
	season: number,
	offseasonStep: number,
) =>
	stageRecord("collegeSeasons", {
		...doc,
		season,
		offseasonStep,
		nextPid: nextCollegePid(),
	});

// For a caller that already holds the run. Runs the steps of the offseason after `season` that the marker does not show as finished, up to `stepCount` of them, and says whether it got there.
export const advanceOffseason = async (
	run: Run,
	season: number,
	stepCount: number,
	options: OffseasonOptions = {},
) => {
	for (;;) {
		const doc = await readRecord("collegeSeasons", season);
		assertClosed(doc, season);
		const done = doc?.offseasonStep ?? 0;
		if (done >= stepCount) {
			return !run.discarded();
		}
		const name = OFFSEASON_STEPS[done]!;
		await primePids();
		const apply = await STEPS[name](season, options);
		if (run.discarded()) {
			return false;
		}
		const seed = deriveSeed(leagueCollegeSeed(), season, name);
		const written = withSeededStream(seed, apply);
		stageMarker({ ...doc, ...written }, season, done + 1);
	}
};

export const runOffseasonUntil = (
	season: number,
	stepCount: number,
	options: OffseasonOptions = {},
) => exclusiveRun((run) => advanceOffseason(run, season, stepCount, options));

/** @internal tests run a whole offseason in one call, production runs it step by step */
export const runOffseason = (season: number, options: OffseasonOptions = {}) =>
	runOffseasonUntil(season, OFFSEASON_STEPS.length, options);

import { CollegeStream, deriveSeed } from "@fne/kernel";
import { endBuild, reportBuild } from "./buildProgress.ts";
import { POSITIONS } from "@fne/football";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import {
	PROGRAMS,
	type ProgramSeed,
} from "../../../../common/collegePrograms.ts";
import {
	commitPending,
	forEachCollegePlayer,
	readWaitingPlayers,
	readAllRecords,
	readRecord,
	seasonDoc,
	stageDelete,
	stageRecord,
	stageRecordDelete,
} from "../io/db.ts";
import {
	advanceOffseason,
	OFFSEASON_STEPS,
	type RosterTarget,
} from "./offseason.ts";
import { playOut } from "./closeSeason.ts";
import { POSITION_PLAN, withSeededStream, SEASON_WEEKS } from "@fne/college";
import { createPrograms } from "../ports/programs.ts";
import { exclusiveRun, type Run } from "./runs.ts";
import { leagueCollegeSeed } from "../io/seed.ts";

// A new world grows by its own offseason. Four years fill the rosters a class at a time, and the first classes have no redshirts because a thin roster plays everybody, so they leave together and class sizes swing for years afterwards. Thirteen years keep every later class between 1,400 and 2,000 players, where nine left one near 1,360.
export const WARMUP_OFFSEASONS = 13;
// The last seasons before the league starts are played, so the first draft classes arrive with college careers and every program with a recent record
export const PLAYED_WARMUP_SEASONS = 4;
const FILL_YEARS = 4;
// The season document that stands for the world itself
const WORLD_KEY = 0;
const ALL_STEPS = OFFSEASON_STEPS.length;

// Each slot of the position plan opens in one of the first four years. The offset differs by program and position, so the single kicker of every program is not in the same class.
export const warmupTarget =
	(year: number): RosterTarget =>
	(ctid, pos) => {
		const offset = ctid + POSITIONS.indexOf(pos);
		const slots = Array.from({ length: POSITION_PLAN[pos] }, (_, i) => i);
		return slots.filter((slot) => (slot + offset) % FILL_YEARS < year).length;
	};

const stagePrograms = async (
	run: Run,
	season: number,
	seeds: readonly ProgramSeed[],
) => {
	if ((await readAllRecords("collegeTeams")).length > 0) {
		return;
	}
	local.playerBioInfo ??= await loadNames();
	const bioInfo = local.playerBioInfo;
	const world = await seasonDoc(WORLD_KEY);
	if (run.discarded()) {
		return;
	}
	const builtFor = season + WARMUP_OFFSEASONS;
	stageRecord("collegeSeasons", { ...world, builtFor });
	const seed = deriveSeed(leagueCollegeSeed(), season, CollegeStream.programs);
	const teams = withSeededStream(seed, (rng) =>
		createPrograms(rng, season, bioInfo, seeds),
	);
	teams.forEach((team) => stageRecord("collegeTeams", team));
};

// A warm-up season keeps its document and its rows and none of its weeks
const playSeason = (run: Run, season: number) =>
	playOut(run, season, { keptSeasons: 0 });

const isPlayed = (year: number) =>
	year > WARMUP_OFFSEASONS - PLAYED_WARMUP_SEASONS;

const growYear = async (run: Run, season: number, year: number) => {
	if (isPlayed(year) && !(await playSeason(run, season))) {
		return false;
	}
	const options = { rosterTarget: warmupTarget(year) };
	return advanceOffseason(run, season, ALL_STEPS, options);
};

// Only between two years, where every step is whole and its marker is staged, and never for a run that was discarded, whose league may be gone
const saveYear = async (run: Run) => {
	if (!run.discarded()) {
		await commitPending();
	}
	return !run.discarded();
};

const grow = async (
	run: Run,
	first: number,
	seeds: readonly ProgramSeed[],
	years: number,
	save: boolean,
) => {
	await stagePrograms(run, first, seeds);
	for (let year = 1; year <= years; year++) {
		if (!(await growYear(run, first + year - 1, year))) {
			return false;
		}
		if (save && !(await saveYear(run))) {
			return false;
		}
		reportBuild(year, years);
	}
	return !run.discarded();
};

const grown = async (grows: Promise<boolean>) => {
	try {
		return await grows;
	} finally {
		endBuild();
	}
};

// Safe to call again after a reload, since programs are created once and every offseason resumes from its marker. Resolves to false when a discard stopped it. With `save`, each year is saved as it ends, so a reload loses at most one year. Whatever else is staged is saved with it, so a caller sets `save` only when nothing else was waiting. `years` and `seeds` are for tests.
export const buildWorld = (
	startSeason: number,
	seeds: readonly ProgramSeed[] = PROGRAMS,
	years = WARMUP_OFFSEASONS,
	save = false,
) =>
	exclusiveRun((run) =>
		grown(grow(run, startSeason - WARMUP_OFFSEASONS, seeds, years, save)),
	);

// The first season the stored world was built to play, when there is a world
export const worldTarget = async () =>
	(await readRecord("collegeSeasons", WORLD_KEY))?.builtFor;

const collegePids = async () => {
	const pids: number[] = [];
	await forEachCollegePlayer((batch) => {
		pids.push(...batch.map((p) => p.pid));
	});
	const waiting = await readWaitingPlayers();
	return [...pids, ...waiting.map((p) => p.pid)];
};

const dropSeason = (season: number) => {
	stageRecordDelete("collegeSeasons", season);
	stageRecordDelete("collegeRosters", season);
	for (let week = 1; week <= SEASON_WEEKS; week++) {
		stageRecordDelete("collegeWeeks", [season, week]);
	}
};

// Removes every program, player, season, roster and week, in one step. Pids are not given again, because the counter is read before the documents go.
export const clearWorld = () =>
	exclusiveRun(async (run) => {
		const [pids, teams, seasons, rosters] = [
			await collegePids(),
			await readAllRecords("collegeTeams"),
			await readAllRecords("collegeSeasons"),
			await readAllRecords("collegeRosters"),
		];
		if (run.discarded()) {
			return false;
		}
		stageDelete(pids);
		teams.forEach((team) => stageRecordDelete("collegeTeams", team.ctid));
		[...seasons, ...rosters].forEach((record) => dropSeason(record.season));
		return true;
	});

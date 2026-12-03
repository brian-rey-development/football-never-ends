import {
	COLLEGE_PID_BASE,
	PHASE,
	PLAYER,
} from "../../../../common/constants.ts";
import type {
	Player,
	PlayerWithoutKey,
} from "../../../../common/types/player.ts";
import { choice } from "../../../../common/random.ts";
import { last } from "@fne/kernel";
import { idb } from "../../../db/idb.ts";
import { actualPhase } from "../../../util/actualPhase.ts";
import g from "../../../util/g.ts";
import logEvent from "../../../util/logEvent.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { prospectsOf } from "../io/draftContext.ts";
import { takeDraftClass, takeUndrafted } from "../runtime/calendar.ts";
import { inlineService } from "../runtime/service.ts";
import { collegeFeedsDraft } from "./fromCollege.ts";
import { SMALL_SCHOOLS } from "./smallSchools.ts";
import updateValues from "../../player/updateValues.ts";

type ProgramNames = Map<number, string>;

// A program is known to the name generator by its name or by the key it has in the default college list
const simulatedSchools = async () => {
	const names = new Set(
		(await inlineService.getTeams()).map((team) => team.name),
	);
	const keys = PROGRAMS.filter((seed) => names.has(seed.name)).map(
		(seed) => seed.weightName ?? seed.name,
	);
	return new Set([...names, ...keys]);
};

// A college failure never fails the pro league: without the list of programs nobody is renamed, and a promoted player keeps the college his row carries
const orLogged = async <T>(
	label: string,
	work: () => Promise<T>,
	fallback: T,
) => {
	try {
		return await work();
	} catch (error) {
		console.error(`College league: ${label} failed`, error);
		return fallback;
	}
};

// A generated prospect of a league with the college league on has no college record, so he cannot come from a program whose every player has one
export const moveToSmallSchools = async (players: PlayerWithoutKey[]) => {
	const simulated = await orLogged(
		"reading the simulated programs",
		simulatedSchools,
		new Set<string>(),
	);
	const schools = SMALL_SCHOOLS.filter((school) => !simulated.has(school));
	if (schools.length === 0) {
		return;
	}
	for (const p of players.filter((row) => simulated.has(row.college))) {
		p.college = choice(schools);
	}
};

const programNames = async (): Promise<ProgramNames> =>
	new Map(
		(await inlineService.getTeams()).map((team) => [team.ctid, team.name]),
	);

// A prospect of this season's draft, with the pid, the position and the college record he had in college
const asProspect = (p: Player, season: number, names: ProgramNames): Player => {
	const { left: _left, ...collegeCareer } = p.collegeCareer!;
	const { ovr, pot, skills } = last(p.ratings);
	return {
		...p,
		tid: PLAYER.UNDRAFTED,
		college: names.get(collegeCareer.ctid) ?? p.college,
		collegeCareer,
		draft: { ...p.draft, year: season, ovr, pot, skills },
	};
};

const enterOne = async (row: Player, season: number, names: ProgramNames) => {
	const p = asProspect(row, season, names);
	await updateValues(p);
	await idb.cache.players.put(p);
	return true;
};

// One row at a time, so a row that cannot be made a prospect costs the class that player and nothing else
const enter = async (rows: Player[]) => {
	if (rows.length === 0) {
		return 0;
	}
	const season = g.get("season");
	const names = await orLogged(
		"reading the program names",
		programNames,
		new Map<number, string>(),
	);
	let entered = 0;
	for (const row of rows) {
		const label = `making player ${row.pid} a draft prospect`;
		entered += Number(
			await orLogged(label, () => enterOne(row, season, names), false),
		);
	}
	return entered;
};

const generatedText = (season: number) =>
	`The ${season} draft class could not be read from college, so it was generated.`;

// The draft phase is the last one that can read a class, and the generator fills the pool right after it
const draftOpens = () =>
	actualPhase() > PHASE.PLAYOFFS && actualPhase() < PHASE.DRAFT;

const holdsCollegeClass = async (season: number) =>
	(await prospectsOf(season)).some((p) => p.pid >= COLLEGE_PID_BASE);

// Once a season: the events of the season in play are all in the cache, so an earlier notice is found there
const announceGenerated = async (season: number) => {
	const text = generatedText(season);
	const events = await idb.cache.events.getAll();
	if (events.some((event) => event.type === "draft" && event.text === text)) {
		return;
	}
	await logEvent({ type: "draft", text, tids: g.get("userTids") });
};

const cameFromGenerator = async (season: number, entered: number) =>
	entered === 0 && draftOpens() && !(await holdsCollegeClass(season));

// The players who left college for this season's draft become its prospects. Safe to call more than once, since the college world hands a class out once.
export const promoteCollegeClass = async () => {
	if (!collegeFeedsDraft()) {
		return 0;
	}
	const season = g.get("season");
	const entered = await enter(await takeDraftClass(season));
	if (await cameFromGenerator(season, entered)) {
		await announceGenerated(season);
	}
	return entered;
};

// The players ranked just below the pool join the prospects nobody drafted, right before those are released as free agents
export const enterUndraftedCollegeClass = async () =>
	collegeFeedsDraft() ? enter(await takeUndrafted(g.get("season"))) : 0;

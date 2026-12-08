import { PHASE } from "../../common/constants.ts";
import type {
	DefenseScheme,
	Executive,
	ExecutiveArchetype,
	ExecutiveBackground,
	ExecutiveTenure,
	OffenseScheme,
} from "../../common/executiveTypes.ts";
import type { GameAttributesLeague } from "../../common/types/gameAttributes.ts";
import { currentGms } from "../core/executive/gm/index.ts";
import {
	isCoach,
	isDc,
	isOc,
	isOwner,
	jobRecord,
	loadJobSeasons,
} from "../core/executive/index.ts";
import { idb } from "../db/idb.ts";
import type { JobRecord } from "../core/executive/index.ts";
import { toPublicGm, toPublicQuotes } from "../core/executive/view/index.ts";
import type { PublicGm, PublicQuote } from "../core/executive/view/index.ts";
import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";

type StaffName = {
	eid: number;
	firstName: string;
	lastName: string;
	gender: GameAttributesLeague["gender"];
	born: number;
};

type StaffColumns = {
	owner: StaffName | undefined;
	coach: StaffName | undefined;
	oc: (StaffName & { scheme: OffenseScheme }) | undefined;
	dc: (StaffName & { scheme: DefenseScheme }) | undefined;
};

type TeamColumns = StaffColumns & {
	tid: number;
	abbrev: string;
	region: string;
	name: string;
	job: JobRecord;
	lastQuote: PublicQuote | undefined;
};

// The user's own row has no background, quotes or profile page, only a name, a face and the job's record
type FrontOfficeRow = Omit<PublicGm, "background" | "born"> &
	TeamColumns & {
		background: ExecutiveBackground | undefined;
		user?: { faceSeed: number };
	};

const USER_ROW_EID = -1;

const NO_STAFF: StaffColumns = {
	owner: undefined,
	coach: undefined,
	oc: undefined,
	dc: undefined,
};

type StaffByTid = ReadonlyMap<number, StaffColumns>;

const nameOf = (person: {
	eid: number;
	firstName: string;
	lastName: string;
	gender: GameAttributesLeague["gender"];
	born: { year: number };
}): StaffName => ({
	eid: person.eid,
	firstName: person.firstName,
	lastName: person.lastName,
	gender: person.gender,
	born: person.born.year,
});

const openTid = (person: { tenures: ExecutiveTenure[] }) =>
	person.tenures.find((t) => t.end === undefined)?.tid;

const columnOf = (person: Executive): Partial<StaffColumns> => {
	if (isOwner(person)) {
		return { owner: nameOf(person) };
	}
	if (isCoach(person)) {
		return { coach: nameOf(person) };
	}
	if (isOc(person)) {
		return { oc: { ...nameOf(person), scheme: person.scheme } };
	}
	return isDc(person)
		? { dc: { ...nameOf(person), scheme: person.scheme } }
		: {};
};

const loadStaffByTid = async (): Promise<StaffByTid> => {
	const byTid = new Map<number, StaffColumns>();
	for (const person of await idb.cache.executives.getAll()) {
		const tid = openTid(person);
		if (tid !== undefined) {
			byTid.set(tid, { ...NO_STAFF, ...byTid.get(tid), ...columnOf(person) });
		}
	}
	return byTid;
};

const row = async (
	gm: Awaited<ReturnType<typeof currentGms>>[number],
	staff: StaffByTid,
): Promise<FrontOfficeRow | undefined> => {
	const team = g.get("teamInfoCache")[gm.tid];
	if (!team) {
		return undefined;
	}
	const { executive, tid } = gm;
	const seasons = await loadJobSeasons(executive.tenures);
	return {
		...toPublicGm(executive),
		...(staff.get(tid) ?? NO_STAFF),
		tid,
		abbrev: team.abbrev,
		region: team.region,
		name: team.name,
		job: jobRecord(executive.tenures, seasons, g.get("season")),
		lastQuote: toPublicQuotes(executive, 1)[0],
	};
};

const teamColumns = (tid: number) => {
	const team = g.get("teamInfoCache")[tid];
	return team
		? { tid, abbrev: team.abbrev, region: team.region, name: team.name }
		: undefined;
};

// The seasons in a row the user has run the current team, back to when they took it over
const stintStart = (tid: number) => {
	let start = g.get("season");
	while (
		start > g.get("startingSeason") &&
		g.get("userTid", start - 1) === tid
	) {
		start -= 1;
	}
	return start;
};

const userTenure = (tid: number): ExecutiveTenure => ({
	tid,
	start: { season: stintStart(tid), phase: PHASE.PRESEASON },
});

const userIdentity = () => ({
	eid: USER_ROW_EID,
	firstName: g.get("gmFirstName"),
	lastName: g.get("gmLastName"),
	gender: g.get("gmGender"),
	background: undefined,
	user: { faceSeed: g.get("gmFaceSeed") },
});

const userRow = async (
	staff: StaffByTid,
): Promise<FrontOfficeRow | undefined> => {
	const tid = g.get("userTid");
	const team = teamColumns(tid);
	if (!team || g.get("spectator")) {
		return undefined;
	}
	const tenure = userTenure(tid);
	const seasons = await loadJobSeasons([tenure]);
	return {
		...team,
		...(staff.get(tid) ?? NO_STAFF),
		...userIdentity(),
		tenureStartSeason: tenure.start.season,
		job: jobRecord([tenure], seasons, g.get("season")),
		lastQuote: undefined,
	};
};

const archetypesByEid = (
	gms: readonly Awaited<ReturnType<typeof currentGms>>[number][],
) =>
	Object.fromEntries(
		gms.map(({ executive }) => [
			executive.eid,
			{ archetype: executive.archetype satisfies ExecutiveArchetype },
		]),
	);

export default defineView({
	id: "frontOffices",
	load: async ({ updateEvents }) => {
		if (
			!updateEvents.has("firstRun") &&
			!updateEvents.has("newPhase") &&
			!updateEvents.has("playerMovement") &&
			!updateEvents.has("gameAttributes") &&
			!updateEvents.has("gameSim")
		) {
			return;
		}
		const gms = await currentGms();
		const staff = await loadStaffByTid();
		const rows = (
			await Promise.all([...gms.map((gm) => row(gm, staff)), userRow(staff)])
		).filter((r) => r !== undefined);
		const godMode = g.get("godMode");
		return {
			godMode,
			userTids: g.get("userTids"),
			rows: rows.toSorted((a, b) => a.tid - b.tid),
			...(godMode ? { hidden: { byEid: archetypesByEid(gms) } } : {}),
		};
	},
});

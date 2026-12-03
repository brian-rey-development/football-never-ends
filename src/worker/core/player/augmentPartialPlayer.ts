import { PHASE, PLAYER } from "../../../common/constants.ts";
import addRatingsRow from "./addRatingsRow.ts";
import develop from "./develop.ts";
import generate from "./generate.ts";
import name from "./name.ts";
import { ovr } from "@fne/football";
import pos from "./pos.ts";
import skills from "./skills.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { NonEmptyArray } from "@fne/kernel";
import type { Player } from "../../../common/types/player.ts";
import type { PlayerRatings } from "@fne/football";
import { repairContracts } from "../contract/repairContracts.ts";
import { type ContractInput, fillContractDefaults } from "../contract/index.ts";
import { randInt } from "../../../common/random.ts";

// A hand-made player can give one name instead of a first and last name
type WorkingPlayer = Player & {
	name?: string;
	ratings: NonEmptyArray<PlayerRatings>;
};

type GeneratedDefaults = ReturnType<typeof generate>;

const SIMPLE_DEFAULT_KEYS = [
	"awards",
	"born",
	"college",
	"firstName",
	"gamesUntilTradable",
	"hgt",
	"hof",
	"imgURL",
	"injury",
	"injuries",
	"lastName",
	"moodTraits",
	"numDaysFreeAgent",
	"ptModifier",
	"retiredYear",
	"rosterOrder",
	"watch",
	"weight",
	"yearsFreeAgent",
] as const;

const pickAge = (p: WorkingPlayer) => {
	if (p.born === undefined) {
		return randInt(19, 35);
	}
	return g.get("startingSeason") - p.born.year;
};

const splitName = (p: WorkingPlayer) => {
	if (
		p.name !== undefined &&
		(p.firstName === undefined || p.lastName === undefined)
	) {
		const [firstName = "", ...rest] = p.name.split(" ");
		p.firstName = firstName;
		p.lastName = rest.join(" ");
		delete p.name;
	}
};

const fillGeneratedDefaults = (p: WorkingPlayer, pg: GeneratedDefaults) => {
	const target = p as Record<string, unknown>;
	for (const key of SIMPLE_DEFAULT_KEYS) {
		target[key] ??= pg[key];
	}
	if (!p.face?.accessories) {
		p.face = pg.face;
	}
	// Because JSON turns Infinity to null
	if (p.retiredYear === null) {
		p.retiredYear = Infinity;
	}
	if (!Array.isArray(p.stats)) {
		p.stats = [];
	}
	if (!p.statsTids) {
		p.statsTids = Array.from(new Set(p.stats.map((s) => s.tid)));
	}
};

const numberOr = (value: unknown, fallback: number) =>
	typeof value === "number" ? value : fallback;

// Players from phases after the playoffs belong to the next season
const phaseOffset = () => (g.get("phase") >= PHASE.RESIGN_PLAYERS ? 1 : 0);

const fillDraft = (
	p: WorkingPlayer,
	pg: GeneratedDefaults,
	currentSeason: number,
) => {
	p.draft ??= {} as Player["draft"];
	const d = p.draft;
	const defaultYear =
		p.tid === PLAYER.UNDRAFTED ? currentSeason + phaseOffset() : pg.draft.year;
	d.year = numberOr(d.year, defaultYear);
	d.tid = numberOr(d.tid, -1);
	d.originalTid = numberOr(d.originalTid, d.tid);
	d.round = numberOr(d.round, 0);
	d.pick = numberOr(d.pick, 0);
};

const fixActivePlayerRatingsSeason = (
	p: WorkingPlayer,
	currentSeason: number,
) => {
	if (!Array.isArray(p.ratings)) {
		console.log(p);
	}
	p.ratings[0].season ??= currentSeason;

	// Fix improperly-set season in ratings. Active players need a ratings row for the current season, otherwise they get filtered out of many views, like the roster
	if (p.ratings.at(-1)!.season < currentSeason) {
		if (p.ratings.length === 1) {
			// Probably was a typo
			p.ratings[0].season = currentSeason;
		} else {
			// Keep the old rows as ratings history
			addRatingsRow(p);
		}
	}
};

const fixRetiredRatingsSeasons = (p: WorkingPlayer, currentSeason: number) => {
	for (const r of p.ratings) {
		r.season ??=
			typeof p.retiredYear === "number" ? p.retiredYear : currentSeason;
	}
};

const fixRatingsSeasons = (p: WorkingPlayer, currentSeason: number) => {
	const fantasyDraft = g.get("phase") === PHASE.FANTASY_DRAFT;

	if (p.tid === PLAYER.UNDRAFTED && !fantasyDraft) {
		// A draft prospect's only ratings are those of his draft class
		p.ratings[0].season = p.draft.year;
	} else if (p.tid === PLAYER.RETIRED) {
		fixRetiredRatingsSeasons(p, currentSeason);
	} else if (!fantasyDraft) {
		fixActivePlayerRatingsSeason(p, currentSeason);
	}
};

const fillRatingsRow = (
	p: WorkingPlayer,
	r: WorkingPlayer["ratings"][number],
) => {
	// First, because ovr and skills are worked out for the position
	r.pos ??= typeof p.pos === "string" ? p.pos : pos(r);
	r.skills ??= skills(r);
	r.ovr ??= ovr(r, r.pos);
};

const fillRatingsRows = (p: WorkingPlayer) => {
	for (const r of p.ratings) {
		fillRatingsRow(p, r);
		if (r.season === p.draft.year) {
			p.draft.pot = numberOr(p.draft.pot, r.pot);
			p.draft.ovr = numberOr(p.draft.ovr, r.ovr);
		}
	}

	// Not in initial object, and not in ratings
	p.draft.pot = numberOr(p.draft.pot, 0);
	p.draft.ovr = numberOr(p.draft.ovr, 0);
};

const normalizeContractDemand = (
	demand: NonNullable<WorkingPlayer["contractDemand"]>,
) => {
	demand.amount = helpers.roundContract(demand.amount);

	// Just in case... we never want this except for internal purposes, cause it means normalizeContractDemands will always overwrite this contract demand on load
	delete demand.temp;
};

const normalizeContracts = (p: WorkingPlayer) => {
	p.contracts = (p.contracts ?? []).map((contract: ContractInput) =>
		fillContractDefaults(contract),
	);

	if (p.contractDemand) {
		normalizeContractDemand(p.contractDemand);
	}

	// Files can have anything in them, like a contract demand for a player with a contract, or nothing for a player whose contract data is missing for this season
	repairContracts(p);
};

const fillYearsWithTeam = (p: WorkingPlayer) => {
	let yearsWithTeam = 1;
	let prevTid;
	for (const ps of p.stats) {
		if (ps.yearsWithTeam === undefined) {
			if (ps.tid !== prevTid) {
				prevTid = ps.tid;
				yearsWithTeam = 1;
			} else if (!ps.playoffs) {
				yearsWithTeam += 1;
			}

			ps.yearsWithTeam = yearsWithTeam;
		}
	}
};

// The noteBool index finds players with a note
const normalizeNote = (p: WorkingPlayer) => {
	if (p.note) {
		p.noteBool = 1;
	} else {
		delete p.note;
	}
};

// jerseyNumber is defined except for players with no stats entry such as draft prospects, but a hand-made file can leave it out
const syncJerseyNumberFromStats = (p: WorkingPlayer) => {
	if (p.jerseyNumber === undefined) {
		const row = p.stats.at(-1);
		if (
			row?.jerseyNumber !== undefined &&
			row.jerseyNumber !== p.jerseyNumber
		) {
			p.jerseyNumber = row.jerseyNumber;
		}
	}
};

// This is used to get at default values for various attributes
const generateDefaults = async (p: WorkingPlayer) => {
	const age = pickAge(p);
	return generate(
		p.tid,
		age,
		g.get("startingSeason") - (age - 18),
		true,
		await name(),
	);
};

const ensureRatingsDerived = (p: WorkingPlayer) => {
	if (!Array.isArray(p.draft.skills)) {
		p.draft.skills = [];
	}
	const latest = p.ratings.at(-1)!;
	if (!latest.ovrs || !latest.pots || !latest.pos) {
		// Kind of hacky... impose ovrs/pots, but only for latest season. This will also overwrite ovr, pot, and skills of that season
		develop(p, 0);
	}
	// A position at the root of a hand-made player is the position of every ratings row
	if (p.pos !== undefined) {
		for (const r of p.ratings) {
			r.pos ??= p.pos;
		}
	}
};

const normalizeStats = (p: WorkingPlayer) => {
	if (p.jerseyNumber === undefined && p.stats.length > 0) {
		p.jerseyNumber = helpers.getJerseyNumber(p);
	}

	// If no stats in League File, create blank stats rows for active players if necessary
	if (p.stats.length > 0) {
		fillYearsWithTeam(p);
	}
};

const fillRelatives = (p: WorkingPlayer) => {
	if (!Array.isArray(p.relatives)) {
		p.relatives = [];
	}
};

// Fix always-missing info. ovr and pot set later, to make overriding from ratings easier
const fixRatings = (p: WorkingPlayer, currentSeason: number) => {
	fixRatingsSeasons(p, currentSeason);
	ensureRatingsDerived(p);
	fillRatingsRows(p);
};

/**
 * Take a partial player object, such as from an uploaded JSON file, and add everything it needs to be a real player object.
 *
 * @memberOf core.player
 * @param {Object} p Partial player object.
 * @return {Object} p Full player object.
 */
const augmentPartialPlayer = async (
	input: Record<string, unknown>,
): Promise<Player> => {
	const p = input as WorkingPlayer;
	const currentSeason = g.get("season");
	splitName(p);
	const pg = await generateDefaults(p);
	fillGeneratedDefaults(p, pg);
	fillDraft(p, pg, currentSeason);
	fixRatings(p, currentSeason);

	// Don't delete p.pos because it is used as a marker that this is from a league file and we shouldn't automatically change pos over time
	normalizeContracts(p);
	normalizeStats(p);
	fillRelatives(p);
	normalizeNote(p);
	syncJerseyNumberFromStats(p);
	return p;
};

export default augmentPartialPlayer;

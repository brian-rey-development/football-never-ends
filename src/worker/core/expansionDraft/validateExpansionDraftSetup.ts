import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { ExpansionDraftSetupTeam } from "../../../common/types/gameAttributes.ts";
import type { Team } from "../../../common/types/team.ts";

type SetupTeam = ExpansionDraftSetupTeam;

type RawSetupSource = {
	teams?: SetupTeam[];
	numProtectedPlayers?: string;
	numPerTeam?: string;
};

const validateNames = (t: SetupTeam, errors: string[]) => {
	if (t.abbrev === "") {
		errors.push(`Abbrev cannot be blank`);
	} else {
		if (t.name === "") {
			errors.push(`Blank team name for ${t.abbrev}`);
		}
		if (t.region === "") {
			errors.push(`Blank team region for ${t.abbrev}`);
		}
	}
};

const parseStadiumCapacity = (t: SetupTeam, errors: string[]) => {
	if (t.stadiumCapacity === undefined) {
		return g.get("defaultStadiumCapacity");
	}
	const stadiumCapacity = Number.parseInt(t.stadiumCapacity);
	if (Number.isNaN(stadiumCapacity)) {
		errors.push(`Invalid stadium capacity for ${t.abbrev}`);
	}
	return stadiumCapacity;
};

const parsePopulation = (t: SetupTeam, errors: string[]) => {
	const pop = helpers.localeParseFloat(t.pop);
	if (Number.isNaN(pop)) {
		errors.push(`Invalid population for ${t.abbrev}`);
	}
	return pop;
};

const parseDivision = (
	t: SetupTeam,
	divs: { did: number }[],
	errors: string[],
) => {
	const did = Number.parseInt(t.did);
	let foundDiv = false;
	for (const div of divs) {
		if (did === div.did) {
			foundDiv = true;
			break;
		}
	}
	if (!foundDiv) {
		errors.push(`Invalid division for ${t.abbrev}`);
	}
	return did;
};

type AbbrevOwner = { abbrev: string; ignored: boolean };

const getAbbrevOwners = (
	t: SetupTeam,
	teams: Team[],
	expansionTeamsRaw: SetupTeam[],
): AbbrevOwner[] => [
	...teams.map((t2) => ({
		abbrev: t2.abbrev,
		ignored: t.tid === t2.tid && !!t2.disabled,
	})),
	...expansionTeamsRaw
		.filter((t2) => t !== t2)
		.map((t2) => ({ abbrev: t2.abbrev, ignored: false })),
];

const makeAbbrevUnique = (
	t: SetupTeam,
	teams: Team[],
	expansionTeamsRaw: SetupTeam[],
) => {
	const owners = getAbbrevOwners(t, teams, expansionTeamsRaw);
	const originalAbbrev = t.abbrev;
	let counter = 1;
	let abbrevGood = false;
	while (!abbrevGood) {
		abbrevGood = true;
		for (const owner of owners) {
			if (owner.abbrev === t.abbrev && !owner.ignored) {
				counter += 1;
				t.abbrev = `${originalAbbrev}${counter}`;
				abbrevGood = false;
			}
		}
	}
};

type ValidationContext = {
	teams: Team[];
	divs: { did: number }[];
	expansionTeamsRaw: SetupTeam[];
	errors: string[];
};

const validateExpansionTeam = (t: SetupTeam, context: ValidationContext) => {
	const { teams, divs, expansionTeamsRaw, errors } = context;
	if (t.imgURL === "") {
		t.imgURL = undefined;
	}

	validateNames(t, errors);

	const pop = parsePopulation(t, errors);
	const stadiumCapacity = parseStadiumCapacity(t, errors);
	const did = parseDivision(t, divs, errors);

	makeAbbrevUnique(t, teams, expansionTeamsRaw);

	return {
		...t,
		did,
		pop,
		stadiumCapacity,
	};
};

const parseNumProtectedPlayers = (raw: string, errors: string[]) => {
	const numProtectedPlayers = Number.parseInt(raw);
	if (Number.isNaN(numProtectedPlayers)) {
		errors.push("Invalid number of protected players");
	}
	if (numProtectedPlayers < 0) {
		return 0;
	}
	return numProtectedPlayers;
};

const parseNumPerTeam = (
	raw: string,
	numPerTeamMinimum: number,
	errors: string[],
) => {
	const numPerTeam = Number.parseInt(raw);
	if (Number.isNaN(numPerTeam)) {
		errors.push("Invalid number of draftable players per existing team");
	} else if (numPerTeam < numPerTeamMinimum) {
		errors.push(
			`Number of draftable players per existing team must be at least ${numPerTeamMinimum} or there won't be enough available players`,
		);
	}
	return numPerTeam;
};

const readRawSetup = (expansionDraft: RawSetupSource) => {
	const expansionTeamsRaw = expansionDraft.teams ?? [];
	const numTeams = expansionTeamsRaw.length;
	const minRosterSize = g.get("minRosterSize");
	const numPerTeamMinimum =
		helpers.getExpansionDraftMinimumPlayersPerActiveTeam(
			numTeams,
			minRosterSize,
			g.get("numActiveTeams"),
		);
	return {
		expansionTeamsRaw,
		numProtectedPlayersRaw:
			expansionDraft.numProtectedPlayers ?? String(minRosterSize - numTeams),
		numPerTeamMinimum,
		numPerTeamRaw: expansionDraft.numPerTeam ?? String(numPerTeamMinimum),
	};
};

const validateTeams = async (
	expansionTeamsRaw: SetupTeam[],
	errors: string[],
) => {
	const teams = await idb.cache.teams.getAll();
	const divs = g.get("divs");

	// Do some error checking
	const expansionTeams = expansionTeamsRaw.map((t) =>
		validateExpansionTeam(t, { teams, divs, expansionTeamsRaw, errors }),
	);

	if (expansionTeams.length === 0) {
		errors.push("No expansion teams");
	}
	return expansionTeams;
};

const validateRawSetup = async (raw: ReturnType<typeof readRawSetup>) => {
	const errors: string[] = [];
	const expansionTeams = await validateTeams(raw.expansionTeamsRaw, errors);

	const numProtectedPlayers = parseNumProtectedPlayers(
		raw.numProtectedPlayersRaw,
		errors,
	);
	const numPerTeam = parseNumPerTeam(
		raw.numPerTeamRaw,
		raw.numPerTeamMinimum,
		errors,
	);

	return {
		errors: errors.length > 0 ? Array.from(new Set(errors)) : undefined,
		expansionTeams,
		numPerTeam,
		numProtectedPlayers,
	};
};

const validateExpansionDraftSetup = async () => {
	const expansionDraft = g.get("expansionDraft");
	if (expansionDraft.phase !== "setup") {
		throw new Error("Invalid expansion draft phase");
	}

	return await validateRawSetup(readRawSetup(expansionDraft));
};

export default validateExpansionDraftSetup;

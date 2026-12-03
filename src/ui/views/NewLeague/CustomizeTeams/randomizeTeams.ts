import type { NonEmptyArray } from "@fne/kernel";
import type { Conf, Div } from "../../../../common/types/gameAttributes.ts";
import { toWorker } from "../../../util/toWorker.ts";
import type {
	PopulationFactor,
	NewLeagueTeamWithoutRank,
} from "../../../../common/newLeagueTypes.ts";
import type { Continent } from "../../../../common/geographicCoordinates.ts";
import type { ConfsDivsTeams } from "./confsDivsTeams.ts";

type NewConfDivNums = Record<"confs" | "divs" | "teams", number>;

export type RandomizeOptions = {
	populationFactor: PopulationFactor;
	continents: ReadonlyArray<Continent>;
	newConfDivNums: NewConfDivNums | undefined;
};

type DivInfo = {
	confs: Conf[];
	divs: Div[];
	numTeamsPerDiv: number[];
};

const buildNewStructure = (newConfDivNums: NewConfDivNums): DivInfo => {
	const confs: Conf[] = [];
	const divs: Div[] = [];
	let did = 0;
	for (let cid = 0; cid < newConfDivNums.confs; cid++) {
		confs.push({
			cid,
			name: `Conf ${cid + 1}`,
		});
		for (let i = 0; i < newConfDivNums.divs; i++) {
			divs.push({
				did,
				cid,
				name: `Div ${did + 1}`,
			});
			did += 1;
		}
	}

	return {
		confs,
		divs,
		numTeamsPerDiv: divs.map(() => newConfDivNums.teams),
	};
};

const keepCurrentStructure = (
	current: ConfsDivsTeams,
	getDefaultConfsDivsTeams: () => ConfsDivsTeams,
): DivInfo => {
	let { confs, divs, teams } = current;

	// If there are no teams, auto reset to default
	if (teams.length === 0) {
		const info = getDefaultConfsDivsTeams();
		confs = info.confs;
		divs = info.divs;
		teams = info.teams;
	}

	return {
		confs,
		divs,
		numTeamsPerDiv: divs.map(
			(div) =>
				teams.filter((t: NewLeagueTeamWithoutRank) => t.did === div.did).length,
		),
	};
};

export const fetchRandomTeams = async ({
	current,
	getDefaultConfsDivsTeams,
	populationFactor,
	continents,
	newConfDivNums,
}: RandomizeOptions & {
	current: ConfsDivsTeams;
	getDefaultConfsDivsTeams: () => ConfsDivsTeams;
}): Promise<ConfsDivsTeams> => {
	const { confs, divs, numTeamsPerDiv } = newConfDivNums
		? buildNewStructure(newConfDivNums)
		: keepCurrentStructure(current, getDefaultConfsDivsTeams);

	const response = await toWorker("main", "getRandomTeams", {
		divInfo: {
			confs: confs as NonEmptyArray<Conf>,
			divs: divs as NonEmptyArray<Div>,
			numTeamsPerDiv,
		},
		populationFactor,
		continents,
	});

	if (typeof response === "string") {
		throw new Error(response);
	}
	return { teams: response.teams, divs, confs };
};

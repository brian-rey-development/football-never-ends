import getTeamInfos from "../../common/getTeamInfos.ts";
import teamInfos from "../../common/teamInfos.ts";
import type { Conf, Div } from "../../common/types/gameAttributes.ts";
import type { NonEmptyArray } from "@fne/kernel";
import geographicCoordinates, {
	type Continent,
} from "../../common/geographicCoordinates.ts";
import { orderBy } from "../../common/utils.ts";
import { kmeansFixedSize, sortByDivs } from "../core/team/cluster.ts";
import type {
	PopulationFactor,
	NewLeagueTeamWithoutRank,
} from "../../common/newLeagueTypes.ts";
import { choice } from "../../common/random.ts";

type MyTeam = NewLeagueTeamWithoutRank & {
	weight?: number;
};

const getRandomTeams = ({
	divInfo: { confs, divs, numTeamsPerDiv },
	populationFactor,
	continents,
}: {
	divInfo: {
		confs: NonEmptyArray<Conf>;
		divs: NonEmptyArray<Div>;
		numTeamsPerDiv: number[];
	};
	populationFactor: PopulationFactor;
	continents: ReadonlyArray<Continent>;
}) => {
	let numTeamsTotal = 0;
	for (const num of numTeamsPerDiv) {
		numTeamsTotal += num;
	}

	let allTeamInfos: MyTeam[] = getTeamInfos(
		Object.keys(teamInfos).map((abbrev) => ({
			tid: 0,
			cid: 0,
			did: 0,
			abbrev,
		})),
	);

	const continentsSet = new Set(continents);
	allTeamInfos = allTeamInfos.filter((t) =>
		continentsSet.has(geographicCoordinates[t.region]?.continent ?? "Unknown"),
	);

	if (allTeamInfos.length < numTeamsTotal) {
		return `There are only ${allTeamInfos.length} teams available to select based on your settings, but your league has ${numTeamsTotal} teams in it. Either make your league smaller or change your settings to create more candidate teams.`;
	}

	let selectedTeamInfos: typeof allTeamInfos;
	if (populationFactor === "largest" || populationFactor === "smallest") {
		selectedTeamInfos = orderBy(
			allTeamInfos,
			"pop",
			populationFactor === "largest" ? "desc" : "asc",
		).slice(0, numTeamsTotal);
	} else {
		let weightFunction:
			| ((teamInfo: { pop: number; weight?: number }) => number)
			| undefined;
		if (populationFactor === "randomWeighted") {
			weightFunction = (teamInfo) => teamInfo.pop;
		}

		selectedTeamInfos = [];
		const teamsRemaining = new Set(allTeamInfos);
		for (let i = 0; i < numTeamsTotal; i++) {
			const teamInfo = choice(Array.from(teamsRemaining), weightFunction);
			selectedTeamInfos.push(teamInfo);
			teamsRemaining.delete(teamInfo);
		}
	}

	const teamInfoCluster = selectedTeamInfos.map(
		(teamInfo) =>
			[
				geographicCoordinates[teamInfo.region]!.latitude,
				geographicCoordinates[teamInfo.region]!.longitude,
			] as [number, number],
	);

	// Clustering to assign divisions
	const clusters = sortByDivs(
		kmeansFixedSize(teamInfoCluster, numTeamsPerDiv),
		divs,
		numTeamsPerDiv,
	).clusters;

	const teamsOutput = [];
	for (const [i, div] of divs.entries()) {
		// Sort teams within a division by region/name so they look nicer
		const tidsSorted = orderBy(clusters[i]!.pointIndexes, (teamIndex) => {
			const teamInfo = selectedTeamInfos[teamIndex]!;
			return `${teamInfo.region} ${teamInfo.name}`;
		});

		for (const tid of tidsSorted) {
			teamsOutput.push({
				...selectedTeamInfos[tid]!,
				tid,
				cid: div.cid,
				did: div.did,
			});
		}
	}

	return {
		confs,
		divs,
		teams: teamsOutput,
	};
};

export default getRandomTeams;

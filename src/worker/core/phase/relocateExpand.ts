import getUnusedAbbrevs from "../../../common/getUnusedAbbrevs.ts";
import geographicCoordinates from "../../../common/geographicCoordinates.ts";
import getTeamInfos from "../../../common/getTeamInfos.ts";
import { kmeansFixedSize, sortByDivs } from "../team/cluster.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import { choice, shuffle } from "../../../common/random.ts";
import { assertDefined } from "../../../common/utils.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

const upcomingScheduledEventBlocksRelocateExpand = async () => {
	const scheduledEvents = await idb.merged.scheduledEvents.getAll();
	return scheduledEvents.some((event) => {
		return (
			event.type === "teamInfo" ||
			event.type === "expansionDraft" ||
			event.type === "confsDivs"
		);
	});
};

const getTeams = async (disabledTeamsCountAsUnused: boolean) => {
	const currentTeams = await idb.cache.teams.getAll();
	const activeTeams = currentTeams.filter((t) => !t.disabled);

	const candidateAbbrevs = getUnusedAbbrevs(
		currentTeams,
		disabledTeamsCountAsUnused,
	);
	const allCandidateTeams = getTeamInfos(
		candidateAbbrevs.map((abbrev) => ({ tid: -1, cid: -1, did: -1, abbrev })),
	);

	return { activeTeams, allCandidateTeams };
};

type GeoInputs<C extends { region: string }> = {
	activeTeams: { region: string }[];
	allCandidateTeams: C[];
	geo: GameAttributesLeague["autoRelocateGeo"];
	numTeams: number;
};

const hasEnoughNorthAmericanCandidates = (
	allCandidateTeams: { region: string }[],
	numTeams: number,
) => {
	let numNorthAmericanTeamsAvailable = 0;
	for (const t of allCandidateTeams) {
		const coordinates = geographicCoordinates[t.region];
		assertDefined(coordinates);
		if (coordinates.continent === "North America") {
			numNorthAmericanTeamsAvailable += 1;
			if (numNorthAmericanTeamsAvailable >= numTeams) {
				return true;
			}
		}
	}

	return false;
};

// For naFirst - northAmericaOnly if all current teams are inside NA and there are enough candidate teams available inside NA
const getNorthAmericaOnly = (inputs: GeoInputs<{ region: string }>) => {
	if (inputs.geo === "naOnly") {
		return true;
	}
	if (inputs.geo === "any") {
		return false;
	}

	const allInNorthAmerica = inputs.activeTeams.every(
		(t) => geographicCoordinates[t.region]?.continent === "North America",
	);
	return (
		allInNorthAmerica &&
		hasEnoughNorthAmericanCandidates(inputs.allCandidateTeams, inputs.numTeams)
	);
};

const getCandidateTeams = <T extends { region: string }>(
	allCandidateTeams: T[],
	northAmericaOnly: boolean,
) => {
	return allCandidateTeams.filter((t) => {
		if (!northAmericaOnly) {
			return true;
		}

		return geographicCoordinates[t.region]!.continent === "North America";
	});
};

const candidatesFor = <C extends { region: string }>(inputs: GeoInputs<C>) =>
	getCandidateTeams(inputs.allCandidateTeams, getNorthAmericaOnly(inputs));

type CandidateTeam = Awaited<
	ReturnType<typeof getTeams>
>["allCandidateTeams"][number];
type ActiveTeam = Awaited<ReturnType<typeof getTeams>>["activeTeams"][number];
type Division = ReturnType<typeof g.get<"divs">>[number];

const REALIGN_ITERATIONS = 20;

const countOverlap = (tids: number[], original: number[]) =>
	tids.filter((tid) => original.includes(tid)).length;

const getBestDid = (
	tids: number[],
	didsUsed: Set<number>,
	divs: Division[],
	original: number[][],
) => {
	const options = divs
		.map((div, divIndex) => ({
			did: div.did,
			divIndex,
			score: countOverlap(tids, original[divIndex]!),
		}))
		.filter((option) => !didsUsed.has(option.did));

	// The first of equally good divisions wins
	const bestScore = Math.max(...options.map((option) => option.score));
	const best = options.find((option) => option.score === bestScore);
	assertDefined(best);
	return best;
};

const priorDivisionTids = (activeTeams: ActiveTeam[], divs: Division[]) => {
	const original: number[][] = divs.map(() => []);
	for (const t of activeTeams) {
		const divIndex = divs.findIndex((div) => t.did === div.did);
		original[divIndex]!.push(t.tid);
	}
	return original;
};

const matchOnce = (
	realigned: number[][],
	divs: Division[],
	original: number[][],
	divIndexes: number[],
) => {
	let score = 0;
	const attempt: number[][] = divs.map(() => []);
	const didsUsed = new Set<number>();

	for (const divIndex of divIndexes) {
		const tids = realigned[divIndex]!;
		const result = getBestDid(tids, didsUsed, divs, original);
		didsUsed.add(result.did);
		attempt[result.divIndex] = tids;
		score += result.score;
	}
	return { attempt, score };
};

// If, for whatever reason, we can't sort clusters geographically (like knowing the location of Atlantic vs Pacific), then try to keep as many teams in the same division as they were previously. Ideally we would test all permutations, but for many divisions that would be slow, so do it a shittier way. Try a few times with random ordered dids, that's probably good enough.
const matchClustersToPriorDivs = (
	realigned: number[][],
	activeTeams: ActiveTeam[],
	divs: Division[],
) => {
	const original = priorDivisionTids(activeTeams, divs);
	const divIndexes = divs.map((div, i) => i);
	let best: ReturnType<typeof matchOnce> | undefined;
	for (let iteration = 0; iteration < REALIGN_ITERATIONS; iteration++) {
		shuffle(divIndexes);
		const result = matchOnce(realigned, divs, original, divIndexes);
		if (!best || result.score > best.score) {
			best = result;
		}
	}
	assertDefined(best);
	return best.attempt;
};

const teamCoordinates = (
	activeTeams: ActiveTeam[],
	currentTeam: ActiveTeam,
	newTeam: CandidateTeam,
) =>
	activeTeams.map((temp) => {
		const t = temp.tid === currentTeam.tid ? newTeam : temp;
		const { latitude, longitude } = geographicCoordinates[t.region]!;
		return [latitude, longitude] as const;
	});

// List of team IDs in each division, indexed by did
const tidsByCluster = (
	clusters: { pointIndexes?: number[] }[],
	activeTeams: ActiveTeam[],
	numDivs: number,
) => {
	const realigned: number[][] = [];
	for (let i = 0; i < numDivs; i++) {
		const pointIndexes = clusters[i]!.pointIndexes;
		if (pointIndexes) {
			// Map to tids
			realigned[i] = pointIndexes.map((i) => activeTeams[i]!.tid);
		}
	}
	return realigned;
};

const clusterTidsByDivs = (
	activeTeams: ActiveTeam[],
	coordinates: (readonly [number, number])[],
	divs: Division[],
) => {
	const numTeamsPerDiv = divs.map(
		(div) => activeTeams.filter((t) => t.did === div.did).length,
	);
	const { clusters, geoSorted } = sortByDivs(
		kmeansFixedSize(coordinates, numTeamsPerDiv),
		divs,
		numTeamsPerDiv,
	);
	const realigned = tidsByCluster(clusters, activeTeams, divs.length);
	return { realigned, geoSorted };
};

// We can only automatically realign divisions if we know where every region is
const canRealign = (activeTeams: ActiveTeam[], currentTeam: ActiveTeam) =>
	activeTeams.every(
		(t) => !!geographicCoordinates[t.region] || t.tid === currentTeam.tid,
	);

const getRealignedDivs = (
	activeTeams: ActiveTeam[],
	currentTeam: ActiveTeam,
	newTeam: CandidateTeam,
) => {
	if (!canRealign(activeTeams, currentTeam)) {
		return;
	}

	const divs = g.get("divs");
	const coordinates = teamCoordinates(activeTeams, currentTeam, newTeam);
	const { realigned, geoSorted } = clusterTidsByDivs(
		activeTeams,
		coordinates,
		divs,
	);
	return geoSorted
		? realigned
		: matchClustersToPriorDivs(realigned, activeTeams, divs);
};

const drawRelocation = (
	activeTeams: ActiveTeam[],
	candidateTeams: CandidateTeam[],
) => {
	const currentTeam = choice(activeTeams, (t) => 1 / (t.pop ?? 1));
	const newTeam = choice(
		candidateTeams.filter((t) => t.region !== currentTeam.region),
		(t) => t.pop,
	);

	// Could happen if the region check results in no candidate teams working
	return newTeam ? { currentTeam, newTeam } : undefined;
};

const pickRelocation = async () => {
	const teams = await getTeams(false);
	const geo = g.get("autoRelocateGeo");
	const candidateTeams = candidatesFor({ ...teams, geo, numTeams: 1 });
	if (candidateTeams.length === 0) {
		return;
	}

	const drawn = drawRelocation(teams.activeTeams, candidateTeams);
	if (!drawn) {
		return;
	}
	const { currentTeam, newTeam } = drawn;
	const realigned = getRealignedDivs(teams.activeTeams, currentTeam, newTeam);
	return { tid: currentTeam.tid, abbrev: newTeam.abbrev, realigned };
};

// Whether this year's automatic change should not happen, because the dice say no or the user scheduled something conflicting
const autoChangeBlocked = async (probability: number) =>
	Math.random() > probability ||
	(await upcomingScheduledEventBlocksRelocateExpand());

export const doRelocate = async () => {
	if (await autoChangeBlocked(g.get("autoRelocateProb"))) {
		return;
	}

	const relocation = await pickRelocation();
	if (!relocation) {
		return;
	}

	await setGameAttributes({
		autoRelocate: { phase: "vote", ...relocation },
	});

	return true;
};

// Even with the numTeamsUntilLimit check, we still could have a situation where expansion is constrained by the number of candidate teams, which is influenced by northAmericaOnly
const fitExpansionToCandidates = (
	teams: { activeTeams: ActiveTeam[]; allCandidateTeams: CandidateTeam[] },
	requestedNumTeams: number,
) => {
	const geo = g.get("autoExpandGeo");
	let autoExpandNumTeams = requestedNumTeams;
	let candidateTeams: CandidateTeam[] = [];

	while (autoExpandNumTeams > 0) {
		const numTeams = autoExpandNumTeams;
		candidateTeams = candidatesFor({ ...teams, geo, numTeams });
		if (candidateTeams.length >= autoExpandNumTeams) {
			break;
		}
		autoExpandNumTeams -= 1;
	}
	return { candidateTeams, autoExpandNumTeams };
};

const drawNewTeams = (candidates: CandidateTeam[], numTeams: number) => {
	let candidateTeams = candidates;
	const newTeams = [];
	while (newTeams.length < numTeams) {
		const newTeam = choice(candidateTeams, (t) => t.pop);
		candidateTeams = candidateTeams.filter((t) => t !== newTeam);
		newTeams.push(newTeam);
	}
	return newTeams;
};

// autoExpandNumTeams can never put us over numTeamsUntilLimit
const getRequestedNumTeams = (numActiveTeams: number) => {
	const numTeamsUntilLimit = g.get("autoExpandMaxNumTeams") - numActiveTeams;
	return numTeamsUntilLimit <= 0
		? 0
		: Math.min(numTeamsUntilLimit, g.get("autoExpandNumTeams"));
};

const pickExpansionTeams = async () => {
	const teams = await getTeams(true);
	const requested = getRequestedNumTeams(teams.activeTeams.length);
	const { candidateTeams, autoExpandNumTeams } = fitExpansionToCandidates(
		teams,
		requested,
	);
	if (candidateTeams.length === 0 || autoExpandNumTeams === 0) {
		return;
	}

	const newTeams = drawNewTeams(candidateTeams, autoExpandNumTeams);

	// I think this is impossible, but whatever
	return newTeams.length < autoExpandNumTeams ? undefined : newTeams;
};

export const doExpand = async () => {
	if (await autoChangeBlocked(g.get("autoExpandProb"))) {
		return;
	}

	const newTeams = await pickExpansionTeams();
	if (!newTeams) {
		return;
	}

	await setGameAttributes({
		autoExpand: {
			phase: "vote",
			abbrevs: newTeams.map((t) => t.abbrev),
		},
	});

	return true;
};

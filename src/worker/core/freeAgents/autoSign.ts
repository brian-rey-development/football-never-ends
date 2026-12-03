import { PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import type { Team } from "../../../common/types/team.ts";
import getBest from "./getBest.ts";
import { getContractDemand } from "../contract/index.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { loadTeamPerception } from "../player/teamPerception.ts";
import { withTraitYears } from "../executive/index.ts";
import { loadTraitContext } from "../executive/gm/index.ts";
import { loadClubSituations, marketSkipShift } from "../team/clubSituation.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import { shuffle } from "../../../common/random.ts";
import { userControlsTeam } from "../../util/userControlsTeam.ts";
import sign from "../player/sign.ts";
import { ensureAiReports } from "../scouting/aiSchedule.ts";
import getPayroll from "../team/getPayroll.ts";
import rosterAutoSort from "../team/rosterAutoSort.ts";

// A GM shifts the length of the deal, so the shifted expiration has to stay inside the league's contract lengths
const contractExpBounds = () => {
	const start = getContractStartSeason();
	return {
		min: start + g.get("minContractLength") - 1,
		max: start + g.get("maxContractLength") - 1,
	};
};

type ClubSituations = Awaited<ReturnType<typeof loadClubSituations>>;
type TraitContext = Awaited<ReturnType<typeof loadTraitContext>>;
type Perception = Awaited<ReturnType<typeof loadTeamPerception>>;

const skipsFreeAgencyThisDay = (t: Team, clubs: ClubSituations) => {
	// Skip the user's team
	if (userControlsTeam(t.tid)) {
		return true;
	}

	if (t.disabled) {
		return true;
	}

	const club = clubs.get(t.tid);
	let probSkip;
	probSkip = 0.5;
	if (club) {
		probSkip += marketSkipShift(club.marketPosition);
	}

	// Skip teams sometimes
	return Math.random() < probSkip;
};

type SigningContext = {
	perception: Perception;
	traits: TraitContext;
	clubs: ClubSituations;
	bounds: ReturnType<typeof contractExpBounds>;
	start: number;
};

type Gm = ReturnType<TraitContext["forTeam"]>;
type Club = ReturnType<ClubSituations["get"]>;

const bestFreeAgentFor = async (
	t: Team,
	playersOnRoster: Player[],
	playersAvailable: Player[],
	{ perception, traits, clubs }: SigningContext,
) => {
	// Ignore roster size, will drop bad player if necessary in checkRosterSizes, and getBest won't sign min contract player unless under the roster limit
	const payroll = await getPayroll(t.tid);
	const gm = traits.forTeam(t.tid);
	const club = clubs.get(t.tid);
	const p = getBest(
		playersOnRoster,
		playersAvailable,
		payroll,
		(p2) => perception(t.tid, p2),
		gm,
		club,
	);
	return p && { p, gm, club };
};

// The free agent a team would sign, if any
const pickFreeAgent = async (
	t: Team,
	playersAvailable: Player[],
	ctx: SigningContext,
) => {
	const playersOnRoster = await idb.cache.players.indexGetAll(
		"playersByTid",
		t.tid,
	);

	// With forceHistoricalRosters, only sign FAs if we have to
	if (
		playersOnRoster.length >= g.get("minRosterSize") &&
		g.get("forceHistoricalRosters")
	) {
		return;
	}
	return bestFreeAgentFor(t, playersOnRoster, playersAvailable, ctx);
};

const signFreeAgent = async (
	t: Team,
	{ p, gm, club }: { p: Player; gm: Gm; club: Club },
	{ bounds, start }: SigningContext,
) => {
	const demand = withTraitYears(
		getContractDemand(p),
		p.pid,
		gm,
		bounds,
		club && { age: start - p.born.year, start },
	);
	await sign(p, t.tid, demand, g.get("phase"));
	await idb.cache.players.put(p);
	await rosterAutoSort(t.tid);
	return p;
};

// Returns the player who was signed, if any
const signBestFreeAgent = async (
	t: Team,
	playersAvailable: Player[],
	ctx: SigningContext,
) => {
	const pick = await pickFreeAgent(t, playersAvailable, ctx);
	return pick && signFreeAgent(t, pick, ctx);
};

const buildSigningContext = async (teams: Team[]): Promise<SigningContext> => {
	// Each team ranks the free agents by its own estimate of them, so there is no single list sorted by value
	const perception = await loadTeamPerception(
		teams.map((t) => t.tid),
		{ ovrs: true },
	);
	const traits = await loadTraitContext();
	const clubs = await loadClubSituations();
	return {
		perception,
		traits,
		clubs,
		bounds: contractExpBounds(),
		start: getContractStartSeason(),
	};
};

const signForTeams = async (
	teams: Team[],
	players: Player[],
	ctx: SigningContext,
) => {
	let playersAvailable = players;
	for (const t of teams) {
		if (skipsFreeAgencyThisDay(t, ctx.clubs)) {
			continue;
		}

		const p = await signBestFreeAgent(t, playersAvailable, ctx);
		if (p) {
			// Remove from list of free agents
			playersAvailable = playersAvailable.filter((p2) => p2 !== p);
		}
	}
};

/**
 * AI teams sign free agents.
 *
 * Each team (in random order) will sign free agents up to their salary cap or roster size limit. This should eventually be made smarter
 *
 * @memberOf core.freeAgents
 * @return {Promise}
 */
const autoSign = async () => {
	// Before the players are loaded, because the reports are written to them and a player loaded earlier would be written back over his report
	await ensureAiReports();

	const players = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);
	if (players.length === 0) {
		return;
	}

	// Randomly order teams
	const teams = await idb.cache.teams.getAll();
	shuffle(teams);

	await signForTeams(teams, players, await buildSigningContext(teams));
};

export default autoSign;

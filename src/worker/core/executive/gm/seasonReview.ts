import { PHASE } from "../../../../common/constants.ts";
import type {
	ExecutiveTenure,
	GmExecutive,
} from "../../../../common/executiveTypes.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import logEvent from "../../../util/logEvent.ts";
import { reviewExecutives, type Departure } from "./ensureExecutives.ts";
import { isActiveAiTeam } from "../kernel/teams.ts";
import {
	decideExits,
	type GmReview,
	type ReviewOutcome,
	type ReviewSeason,
} from "../owner/jobSecurity.ts";
import { announceDeparture, teamLink } from "../coach/news.ts";
import { runCoachReview } from "../coach/runReview.ts";
import { jobRng } from "../kernel/rng.ts";
import { loadStaffContext, type StaffContext } from "../kernel/staffContext.ts";
import {
	lastSeasonInCharge,
	openTenureOf,
	tenureCovers,
} from "../kernel/tenure.ts";
import { judgeLeagueObjectives } from "../owner/userSeason.ts";
import { activePlanTerm } from "../owner/plan.ts";

// News scores. 20 is what the game gives its other front page stories, like a relocation or the awards, and a retirement is half the story a firing is.
const FIRED_SCORE = 20;
const RETIRED_SCORE = 10;

let turnover = true;

// A test and harness hook, never persisted. The trait gates follow one GM per team for a whole league, so they play with turnover off.
/** @internal test and harness switch */
export const setGmTurnover = (enabled: boolean) => {
	turnover = enabled;
};

// A GM who arrived once the regular season was under way did not build that team, so that season is not his
const inJobFromTheStart = (tenure: ExecutiveTenure, season: number) =>
	tenure.start.season < season || tenure.start.phase === PHASE.PRESEASON;

const played = (row: TeamSeason) => row.won + row.lost + row.tied > 0;

const reviewSeasonOf = async (row: TeamSeason): Promise<ReviewSeason> => {
	const objectives = row.ownerObjectives ?? [];
	const asked = objectives.length > 0;
	const plan = asked
		? (await activePlanTerm(row.tid, row.season))?.direction
		: undefined;
	return {
		won: row.won,
		lost: row.lost,
		tied: row.tied,
		playoffRoundsWon: row.playoffRoundsWon,
		numPlayoffRounds: g.get("numGamesPlayoffSeries", row.season).length,
		...(asked ? { objectives } : {}),
		...(plan ? { plan } : {}),
	};
};

// The seasons a GM is judged on are the ones with games played while the job was his, oldest first, each with the goals his owner set and judged. from leaves out what a league played before reviews existed.
export const judgedSeasons = async (
	tenure: ExecutiveTenure,
	from: number,
): Promise<ReviewSeason[]> => {
	const season = g.get("season");
	const rows = await idb.merged.teamSeasons.getAll({
		tid: tenure.tid,
		seasons: [
			Math.max(from, tenure.start.season),
			lastSeasonInCharge(tenure, season),
		],
	});
	const judged = rows
		.filter(
			(row) =>
				played(row) &&
				inJobFromTheStart(tenure, row.season) &&
				tenureCovers(tenure, row.tid, {
					season: row.season,
					phase: PHASE.REGULAR_SEASON,
				}),
		)
		.toSorted((a, b) => a.season - b.season);
	return Promise.all(judged.map(reviewSeasonOf));
};

const reviewOf = async (
	gm: GmExecutive,
	tenure: ExecutiveTenure,
	staff: StaffContext,
): Promise<GmReview> => {
	const season = g.get("season");
	const rng = jobRng(g.get("scoutingSeed"), gm.eid, season);
	return {
		eid: gm.eid,
		age: season - gm.born.year,
		seasons: await judgedSeasons(tenure, tenure.reviewedFrom ?? season),
		fireRoll: rng(),
		retireRoll: rng(),
		owner: staff.forTeam(tenure.tid).ownerTraits,
	};
};

// Only a GM who runs an AI team is reviewed. A stale open tenure on a team the user controls is the reconcile's to close, not the owner's.
const reviewable = async (executives: readonly GmExecutive[]) => {
	const league = {
		userTids: g.get("userTids"),
		spectator: g.get("spectator"),
	};
	const aiTids = new Set(
		(await idb.cache.teams.getAll())
			.filter((t) => isActiveAiTeam(t, league))
			.map((t) => t.tid),
	);
	return executives.flatMap((gm) => {
		const tenure = openTenureOf(gm);
		return gm.role === "gm" && tenure && aiTids.has(tenure.tid)
			? [{ gm, tenure }]
			: [];
	});
};

export const reviewSeason = async (
	executives: readonly GmExecutive[],
): Promise<ReviewOutcome> => {
	const reviews: GmReview[] = [];
	const staff = await loadStaffContext();
	for (const { gm, tenure } of await reviewable(executives)) {
		reviews.push(await reviewOf(gm, tenure, staff));
	}
	return decideExits(reviews);
};

const gmLink = (gm: GmExecutive) =>
	`<a href="${helpers.leagueUrl(["gm", gm.eid])}">${gm.firstName} ${gm.lastName}</a>`;

const departureText = ({ gm, tid, reason, successor }: Departure) => {
	const left =
		reason === "fired"
			? `The ${teamLink(tid)} fired general manager ${gmLink(gm)}`
			: `${gmLink(gm)} retired as general manager of the ${teamLink(tid)}`;
	return successor ? `${left} and hired ${gmLink(successor)}.` : `${left}.`;
};

const announce = async (departure: Departure) => {
	await logEvent({
		type: "executiveChange",
		text: departureText(departure),
		tids: [departure.tid],
		showNotification: false,
		score: departure.reason === "fired" ? FIRED_SCORE : RETIRED_SCORE,
	});
};

// Runs once the playoffs are over, so the new GM runs the draft and free agency. The head coaches are judged after the GMs, since a new GM may bring his own.
export const runSeasonReview = async () => {
	if (!turnover) {
		return;
	}
	// The owners judge the goals of the season just ended after this hook runs, so the review needs them judged first. Judging twice changes nothing.
	await judgeLeagueObjectives();
	for (const departure of await reviewExecutives(reviewSeason)) {
		await announce(departure);
	}
	for (const departure of await runCoachReview(judgedSeasons)) {
		await announceDeparture(departure);
	}
};

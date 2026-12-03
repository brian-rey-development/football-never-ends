import type {
	CoachExecutive,
	TenureEndReason,
} from "../../../../common/executiveTypes.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import logEvent from "../../../util/logEvent.ts";

// Same scores as the GM changes. 20 is what the game gives its other front page stories, and a retirement is half the story a firing is.
export const COACH_FIRED_SCORE = 20;
const COACH_RETIRED_SCORE = 10;

export const teamLink = (tid: number) =>
	`<a href="${helpers.leagueUrl([
		"roster",
		`${g.get("teamInfoCache")[tid]?.abbrev}_${tid}`,
		g.get("season"),
	])}">${g.get("teamInfoCache")[tid]?.name}</a>`;

export const coachLink = (coach: CoachExecutive) =>
	`<a href="${helpers.leagueUrl(["coach", coach.eid])}">${coach.firstName} ${coach.lastName}</a>`;

export type CoachDeparture = {
	coach: CoachExecutive;
	tid: number;
	reason: TenureEndReason;
	successor: CoachExecutive | undefined;
};

const departureText = ({ coach, tid, reason, successor }: CoachDeparture) => {
	const left =
		reason === "fired"
			? `The ${teamLink(tid)} fired head coach ${coachLink(coach)}`
			: `${coachLink(coach)} retired as head coach of the ${teamLink(tid)}`;
	return successor ? `${left} and hired ${coachLink(successor)}.` : `${left}.`;
};

export const announceDeparture = async (departure: CoachDeparture) => {
	await logEvent({
		type: "executiveChange",
		text: departureText(departure),
		tids: [departure.tid],
		showNotification: false,
		score:
			departure.reason === "fired" ? COACH_FIRED_SCORE : COACH_RETIRED_SCORE,
	});
};

// A team that filled a vacancy with nothing to announce about who left, like the user's team after the preseason deadline
export const announceHire = async (tid: number, coach: CoachExecutive) => {
	await logEvent({
		type: "executiveChange",
		text: `The ${teamLink(tid)} hired head coach ${coachLink(coach)}.`,
		tids: [tid],
		showNotification: false,
		score: COACH_RETIRED_SCORE,
	});
};

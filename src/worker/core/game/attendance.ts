import { clamp } from "@fne/kernel";
import {
	DEFAULT_STADIUM_CAPACITY,
	SALARY_CAP_SCALE_LEGACY,
} from "../../../common/constants.ts";
import { facilitiesEffectAttendance } from "../../../common/budgetLevels.ts";
import { PLAYOFF_ATTENDANCE_FACTOR } from "../../../common/getAdjustedTicketPrice.ts";
import type { TeamSeason } from "../../../common/types/team.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { gauss } from "../../../common/random.ts";
import getLevelLastThree from "../finances/getLevelLastThree.ts";

export const getBaseAttendance = ({
	hype,
	pop,
	playoffs,
}: {
	hype: number;
	pop: number;
	playoffs: boolean;
}) => {
	let baseAttendance = 10000 + (0.1 + 0.9 * hype ** 2) * pop * 1000000 * 0.01;

	baseAttendance *= 28;

	if (playoffs) {
		baseAttendance *= PLAYOFF_ATTENDANCE_FACTOR;
	}

	return baseAttendance;
};

// Ticket price adjusted for the salary cap, so it can be used in attendance calculation without distorting things for leagues with low/high caps. The exponential factor was hand-tuned to make this work in 1965.
const salaryCapFactor = () => {
	const ratio = SALARY_CAP_SCALE_LEGACY / g.get("salaryCap");
	if (ratio > 1) {
		return ratio ** 0.75;
	}
	return ratio;
};

// Adjustment added after auto ticket prices, to keep overall finances about the same as before auto ticket prices existed
const SPORT_FACTOR = 0.0575;

const TICKET_PRICE_FACTOR = 45 * 50;

const facilitiesFactor = async (tid: number, teamSeasons: TeamSeason[]) => {
	const level = await getLevelLastThree("facilities", {
		tid,
		teamSeasons,
	});
	return 1.0375 + facilitiesEffectAttendance(level);
};

type ActualAttendanceArgs = {
	baseAttendance: number;
	randomize: boolean;
	stadiumCapacity: number;
	teamSeasons: TeamSeason[];
	tid: number;
	adjustedTicketPrice: number;
};

// teamSeasons is last 3 seasons
export const getActualAttendance = async (args: ActualAttendanceArgs) => {
	const relativeTicketPrice = args.adjustedTicketPrice * salaryCapFactor();

	let attendance = args.baseAttendance;
	attendance *= SPORT_FACTOR;

	if (args.randomize) {
		attendance = gauss(attendance, 1000);
	}

	// Attendance depends on ticket price
	attendance *= TICKET_PRICE_FACTOR / relativeTicketPrice ** 2;

	// Attendance depends on facilities
	attendance *= await facilitiesFactor(args.tid, args.teamSeasons);

	attendance = clamp(attendance, 0, args.stadiumCapacity);
	return Math.round(attendance);
};

type TicketPriceArgs = {
	stadiumCapacity: number;
	teamSeasons: TeamSeason[];
	tid: number;
};

// Takes attendance (stadiumCapacity) and returns ticketPrice, rather than taking adjustedTicketPrice and returning attendance. This assumes baseAttendance was calculated with playoffs: false
const getActualAttendanceInverted = async (
	args: TicketPriceArgs & { baseAttendance: number },
) => {
	let temp = args.stadiumCapacity;
	temp /= await facilitiesFactor(args.tid, args.teamSeasons);
	temp /= TICKET_PRICE_FACTOR;
	temp /= SPORT_FACTOR;
	temp /= args.baseAttendance;

	let ticketPrice = Math.sqrt(1 / temp);
	ticketPrice /= salaryCapFactor();

	if (ticketPrice < 0) {
		return 0.01;
	}

	return Math.round(ticketPrice * 100) / 100;
};

export const getAutoTicketPrice = async (
	args: TicketPriceArgs & { hype: number; pop: number },
) => {
	if (args.stadiumCapacity <= 0) {
		return 50;
	}

	const baseAttendance = getBaseAttendance({
		hype: args.hype,
		pop: args.pop,
		playoffs: false,
	});

	return await getActualAttendanceInverted({ ...args, baseAttendance });
};

type TicketPriceInputs = { hype: number; pop: number; stadiumCapacity: number };

// This happens for expansion teams in the offseason, they have no teamSeason yet
const getExpansionTeamInputs = async (
	tid: number,
): Promise<TicketPriceInputs> => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("No team found");
	}

	return {
		hype: 0.5,
		pop: t.pop ?? 1,
		stadiumCapacity: t.stadiumCapacity ?? DEFAULT_STADIUM_CAPACITY,
	};
};

const getRecentTeamSeasons = (tid: number) =>
	idb.cache.teamSeasons.indexGetAll("teamSeasonsByTidSeason", [
		[tid, g.get("season") - 2],
		[tid, g.get("season")],
	]);

export const getAutoTicketPriceByTid = async (tid: number) => {
	const teamSeasons = await getRecentTeamSeasons(tid);

	const inputs =
		teamSeasons.length === 0
			? await getExpansionTeamInputs(tid)
			: teamSeasons.at(-1)!;

	return getAutoTicketPrice({
		hype: inputs.hype,
		pop: inputs.pop,
		stadiumCapacity: inputs.stadiumCapacity,
		teamSeasons,
		tid,
	});
};

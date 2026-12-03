import { last } from "@fne/kernel";
import type { Player } from "../../../common/types/player.ts";
import g from "../../util/g.ts";
import {
	challengeNoRatingsText,
	col,
	footballProgsText,
	progsVisible,
	shownOvr,
	tidAndSeasonToAbbrev,
	userOvr,
} from "./shared.ts";
import type { MostSpec, SpecBuilder } from "./types.ts";

const progsDescription = (description: string) => {
	let text = description + footballProgsText;
	if (g.get("challengeNoRatings")) {
		text += challengeNoRatingsText;
	}
	return text;
};

const progEntry = (p: Player, row: Player["ratings"][number], i: number) => {
	const ovr = userOvr(p, row);
	const prevOvr = userOvr(p, p.ratings[i - 1]!);
	const prog = ovr - prevOvr;

	return {
		value: prog,
		extra: {
			bestSeasonOverride: row.season,
			age: row.season - p.born.year,
		},
	};
};

const progValues = (p: Player) => {
	// Handle duplicate entries, like due to injury - we only want the first one
	const seasonsSeen = new Set<number>();

	return p.ratings.flatMap((row, i) => {
		if (i === 0 || seasonsSeen.has(row.season)) {
			return [];
		}
		seasonsSeen.add(row.season);

		return progEntry(p, row, i);
	});
};

export const progs: SpecBuilder = () => ({
	title: "Best Progs",
	description: progsDescription(
		"These are the players who had the biggest single season increases in ovr rating.",
	),
	extraCols: [
		col(["most", "extra", "bestSeasonOverride"], "Season"),
		col(["most", "extra", "age"], "Age"),
		col(["most", "value"], "Prog"),
	],
	filter: (p) => p.ratings.length > 1 && progsVisible(p),
	getValue: progValues,
});

const careerProgValue = (p: Player) => {
	let maxProg = -Infinity;
	let maxSeason = p.ratings[0].season;
	const ovr0 = userOvr(p, p.ratings[0]);
	for (let i = 1; i < p.ratings.length; i++) {
		const ovr = userOvr(p, p.ratings[i]!);
		const prog = ovr - ovr0;
		if (prog > maxProg) {
			maxProg = prog;
			maxSeason = p.ratings[i]!.season;
		}
	}
	return {
		value: maxProg,
		extra: {
			season: maxSeason,
			age: maxSeason - p.born.year,
		},
	};
};

export const progsCareer: SpecBuilder = () => ({
	title: "Career Progs",
	description: progsDescription(
		"These are the players who had the biggest improvements from draft prospect to peak, by ovr rating.",
	),
	extraCols: [
		col(["most", "extra", "season"], "Season"),
		col(["most", "extra", "age"], "Age"),
		col(["most", "value"], "Prog"),
	],
	filter: (p) => p.ratings.length > 1 && progsVisible(p),
	getValue: careerProgValue,
});

const SHOWN_OVR_SORT: MostSpec["sortParams"] = [
	[(x) => x.most.value, (x) => shownOvr(x.most)],
	["desc", "desc"],
];

// Skip players who are not yet 30 years old, or who were older than 25 when the league started
const peakEligible = (p: Player, oldest: boolean) => {
	if (p.ratings.length < 5) {
		return false;
	}

	if (!oldest) {
		const ratings = last(p.ratings);
		const age = ratings.season - p.born.year;
		if (age < 30) {
			return false;
		}
	}

	const ratings = p.ratings[0];
	if (!ratings) {
		return false;
	}
	const age = ratings.season - p.born.year;
	return !(age > 25 && ratings.season === g.get("startingSeason"));
};

const findPeakSeason = (p: Player, oldest: boolean) => {
	let maxOvr = -Infinity;
	let season: number | undefined;
	for (const ratings of p.ratings) {
		const ovr = userOvr(p, ratings);
		// gt vs gte makes sense if you think about oldest vs youngest, we're searching in order here
		if ((oldest && ovr >= maxOvr) || (!oldest && ovr > maxOvr)) {
			maxOvr = ovr;
			season = ratings.season;
		}
	}
	return { maxOvr, season };
};

const tidInSeason = (p: Player, season: number) =>
	p.stats.findLast((row) => row.season === season)?.tid;

const peakValue = (p: Player, oldest: boolean) => {
	if (!peakEligible(p, oldest)) {
		return;
	}

	const { maxOvr, season } = findPeakSeason(p, oldest);
	const tid = season === undefined ? undefined : tidInSeason(p, season);
	if (season === undefined || tid === undefined) {
		return;
	}

	const maxAge = season - p.born.year;
	return {
		value: oldest ? maxAge : -maxAge,
		extra: { age: maxAge, bestSeasonOverride: season, ovr: maxOvr, tid },
	};
};

const peaksDescription = (oldest: boolean) =>
	`These are the players who peaked in ovr at the ${
		oldest ? "oldest" : "youngest"
	} age (min 5 seasons in career${oldest ? "" : " and 30+ years old"}).`;

export const peaks = (oldest: boolean): MostSpec => ({
	title: `${oldest ? "Oldest" : "Youngest"} Peaks`,
	description: peaksDescription(oldest),
	extraCols: [
		col(["most", "extra", "age"], "Age"),
		col(["most", "extra", "bestSeasonOverride"], "Season"),
		col(["most", "extra"], "Team"),
		col(["most", "extra", "ovr"], "Ovr"),
	],
	sortParams: SHOWN_OVR_SORT,
	getValue: (p) => peakValue(p, oldest),
	after: tidAndSeasonToAbbrev,
});

const isMvpWin = (award: Player["awards"][number]) =>
	award.type === undefined &&
	award.numTeams === undefined &&
	award.actAs === "mvp" &&
	award.rank === 1;

const mvpEntry = (
	p: Player,
	mvp: Player["awards"][number],
	oldest: boolean,
) => {
	const ratings = p.ratings.findLast((r) => r.season === mvp.season);
	const tid = tidInSeason(p, mvp.season);
	if (tid === undefined || ratings === undefined) {
		return [];
	}

	const age = mvp.season - p.born.year;
	return {
		value: oldest ? age : -age,
		ovrRow: ratings,
		extra: { age, bestSeasonOverride: mvp.season, tid },
	};
};

const mvpValues = (p: Player, oldest: boolean) =>
	p.awards.filter(isMvpWin).flatMap((mvp) => mvpEntry(p, mvp, oldest));

const mvpsDescription = (oldest: boolean) =>
	`These are the ${oldest ? "oldest" : "youngest"} players who won an MVP award.`;

export const mvps = (oldest: boolean): MostSpec => ({
	title: `${oldest ? "Oldest" : "Youngest"} MVPs`,
	description: mvpsDescription(oldest),
	extraCols: [
		col(["most", "extra", "age"], "Age"),
		col(["most", "extra"], "Team"),
		col(["most", "extra", "ovr"], "Ovr"),
	],
	sortParams: SHOWN_OVR_SORT,
	filter: (p) => p.awards.length > 0 && p.awards.some(isMvpWin),
	getValue: (p) => mvpValues(p, oldest),
	after: tidAndSeasonToAbbrev,
});

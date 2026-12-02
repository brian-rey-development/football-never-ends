import {
	clamp,
	last,
	realGaussWith,
	type NonEmptyArray,
	type Rng,
} from "@fne/kernel";
import { RATINGS, type RatingKey } from "@fne/football";
import type { CollegeCareer } from "../types.ts";
import type { PlayerRatings } from "@fne/football";
import {
	isPlanPosition,
	PLAN_POSITIONS,
	type PlanPosition,
} from "../roster/positionPlan.ts";

type Stars = CollegeCareer["stars"];

// What the recruiting rules read and set on a generated player. The league's own player row has more and satisfies it.
export type RecruitRow = {
	born: { year: number; loc: string };
	college: string;
	ratings: NonEmptyArray<PlayerRatings>;
	collegeCareer?: CollegeCareer;
	pos?: string;
};

// The two steps of making a player that belong to the pro league: a new row of a given age, and the rating of a row after its ratings changed. Both draw from the stream the class is drawn on, in the order generateClass calls them.
export type RecruitPorts<P extends RecruitRow> = {
	create: (age: number, draftYear: number) => P;
	rate: (row: P) => void;
};

export type Recruit<P extends RecruitRow = RecruitRow> = {
	row: P;
	pos: PlanPosition;
	// What recruiting services think of him, which is his potential seen through noise
	grade: number;
	stars: Stars;
};

type Quota = Record<PlanPosition, number>;

// Age in the first season, as the game counts it, and the share of a class that arrives at it. Real drafts have a tenth of their picks at 21 or younger and a fifth at 24 or older, which two ages alone cannot give.
const ARRIVAL_AGES: [age: number, share: number][] = [
	[17, 0.06],
	[18, 0.46],
	[19, 0.42],
	[20, 0.06],
];
const SEASONS_UNTIL_DRAFT = 3;
const GRADE_NOISE = 6;
const NOT_MATCHED = -1;
const LOWEST_STARS: Stars = 2;
// Share of a class at or above each rating, best first
const STAR_CUTOFFS: [Stars, number][] = [
	[5, 0.02],
	[4, 0.15],
	[3, 0.6],
];

const newCareer = (season: number): CollegeCareer => ({
	ctid: NOT_MATCHED,
	intakeSeason: season,
	seasonsPlayed: 0,
	redshirted: false,
	stars: LOWEST_STARS,
	transfers: [],
	seasons: [],
	awards: [],
});

export type RatingShift = {
	mean: number;
	sd: number;
	// Added to the mean for a player generated at that position, since the positions do not answer one shift alike
	byPosition?: Partial<Record<string, number>>;
};

// The players a draft takes from 7,150 college players have to match a generated class. With these figures every stretch of a draft, from its first ten players to its last, is within about a point of a generated class in overall and within two in potential, and every position within four, over three league seeds (collegeDraft.test.ts). A wider spread between recruits is what gives a class its few stars, and the lower mean pays for it.
export const RECRUIT_RATING_SHIFT: RatingShift = {
	mean: -14.9,
	sd: 8,
	byPosition: { QB: 3, RB: -1, WR: -3, TE: -1, K: -4, P: -4 },
};

const NOT_LOWERED: RatingKey[] = ["hgt"];
const LOWERED = RATINGS.filter((key) => !NOT_LOWERED.includes(key));

// One draw for each player, so he is weaker across the board and keeps his shape
const lower = (rng: Rng, row: PlayerRatings, shift: RatingShift) => {
	const ratings = row as PlayerRatings & Record<RatingKey, number>;
	const mean = shift.mean + (shift.byPosition?.[row.pos] ?? 0);
	const by = realGaussWith(rng, mean, shift.sd);
	for (const key of LOWERED) {
		ratings[key] = clamp(Math.round(ratings[key] + by), 0, 100);
	}
};

const arrivalAge = (u: number) => {
	let below = 0;
	for (const [age, share] of ARRIVAL_AGES) {
		below += share;
		if (u < below) {
			return age;
		}
	}
	return ARRIVAL_AGES.at(-1)![0];
};

const generateRow = <P extends RecruitRow>(
	rng: Rng,
	season: number,
	shift: RatingShift,
	ports: RecruitPorts<P>,
) => {
	const age = arrivalAge(rng());
	const row = ports.create(age, season + SEASONS_UNTIL_DRAFT);
	row.born.year = season - age;
	last(row.ratings).season = season;
	row.collegeCareer = newCareer(season);
	lower(rng, last(row.ratings), shift);
	ports.rate(row);
	// He stays at the position he is recruited for, so a roster keeps its shape as players develop
	row.pos = last(row.ratings).pos;
	return row;
};

const gradeOf = (rng: Rng, row: RecruitRow) =>
	realGaussWith(rng, last(row.ratings).pot, GRADE_NOISE);

const totalOf = (quota: Quota) =>
	PLAN_POSITIONS.reduce((sum, pos) => sum + quota[pos], 0);

// Generated players come at the pro mix of positions, so one whose position is full is dropped
const fillQuota = <P extends RecruitRow>(
	rng: Rng,
	quota: Quota,
	season: number,
	shift: RatingShift,
	ports: RecruitPorts<P>,
) => {
	const open = { ...quota };
	const taken: Omit<Recruit<P>, "stars">[] = [];
	const wanted = totalOf(quota);
	while (taken.length < wanted) {
		const row = generateRow(rng, season, shift, ports);
		const pos = last(row.ratings).pos;
		// Drawn for every player, taken or not, so two classes from one seed stay the same players
		const grade = gradeOf(rng, row);
		if (isPlanPosition(pos) && open[pos] > 0) {
			open[pos] -= 1;
			taken.push({ row, pos, grade });
		}
	}
	return taken;
};

const starsAt = (rank: number, classSize: number): Stars => {
	const cutoff = STAR_CUTOFFS.find(
		([, share]) => rank < Math.round(share * classSize),
	);
	return cutoff ? cutoff[0] : LOWEST_STARS;
};

const withStars = <P extends RecruitRow>(
	taken: Omit<Recruit<P>, "stars">[],
): Recruit<P>[] => {
	const byGrade = [...taken].sort((a, b) => b.grade - a.grade);
	const rankOf = new Map(byGrade.map((recruit, rank) => [recruit, rank]));
	return taken.map((recruit) => {
		const stars = starsAt(rankOf.get(recruit)!, taken.length);
		recruit.row.collegeCareer!.stars = stars;
		return { ...recruit, stars };
	});
};

// `season` is the first season the class plays. The ports draw from the same stream as `rng`.
export const generateClass = <P extends RecruitRow>(
	rng: Rng,
	quota: Quota,
	season: number,
	shift: RatingShift,
	ports: RecruitPorts<P>,
): Recruit<P>[] => withStars(fillQuota(rng, quota, season, shift, ports));

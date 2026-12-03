import type { RecordOf } from "./records.ts";
import type { CollegeAward, CollegeRanking, CollegeSeason } from "@fne/college";
import { NATIONAL_TEAM, PLAYER_OF_THE_YEAR, SEASON_WEEKS } from "@fne/college";
import {
	coachingOf,
	programOf,
	type ByCtid,
	type Teams,
} from "../collegeHub/shared.ts";
import type { RawStory, WireAward } from "../../../common/collegeWireTypes.ts";

const RANKS = 25;
// Awards are handed out after the final, so they follow it on the wire
const AWARDS_WEEK = SEASON_WEEKS + 1;

const WEIGHT = {
	numberOne: 60,
	entered: 20,
	playerOfTheYear: 80,
	awards: 40,
	coach: 25,
};

// A new head coach at a program with more pull is bigger news
const PRESTIGE_SHARE = 0.3;

type Ctx = { doc: CollegeSeason; byCtid: ByCtid; recordOf: RecordOf };

const base = (ctx: Ctx, key: string, week: number, weight: number) => ({
	key,
	season: ctx.doc.season,
	week,
	weight,
});

const top = (ranking: CollegeRanking) =>
	ranking.teams.slice(0, RANKS).map((t) => t.ctid);

type Poll = { ctx: Ctx; was: number[]; is: number[]; week: number };

const numberOne = ({ ctx, was, is, week }: Poll): RawStory[] =>
	is[0] === undefined || was[0] === undefined || is[0] === was[0]
		? []
		: [
				{
					kind: "numberOne",
					program: programOf(ctx.byCtid, is[0]),
					previous: programOf(ctx.byCtid, was[0]),
					record: ctx.recordOf(is[0], week),
					...base(ctx, `one:${week}`, week, WEIGHT.numberOne),
				},
			];

const enteredTop = ({ ctx, was, is, week }: Poll): RawStory[] => {
	const entered = is.filter((ctid) => !was.includes(ctid));
	const programs = entered.map((ctid) => ({
		...programOf(ctx.byCtid, ctid),
		rank: is.indexOf(ctid) + 1,
	}));
	return programs.length === 0
		? []
		: [
				{
					kind: "entered",
					programs,
					...base(ctx, `entered:${week}`, week, WEIGHT.entered),
				},
			];
};

const pollStories = (ctx: Ctx, before: CollegeRanking, now: CollegeRanking) => {
	const poll = { ctx, was: top(before), is: top(now), week: now.week };
	return [...numberOne(poll), ...enteredTop(poll)];
};

// Each week's poll against the one before it: a new number one, and the programs that broke into the top 25
export const rankingStories = (ctx: Ctx) => {
	const rankings = ctx.doc.rankings ?? [];
	return rankings
		.slice(1)
		.flatMap((now, i) => pollStories(ctx, rankings[i]!, now));
};

const wireAward = (ctx: Ctx, award: CollegeAward): WireAward => ({
	pid: award.pid,
	name: award.name,
	pos: award.pos,
	award: award.type,
	program: programOf(ctx.byCtid, award.ctid),
});

const isNational = (award: CollegeAward) => award.conference === undefined;

const bestStory = (ctx: Ctx, awards: CollegeAward[]): RawStory[] => {
	const best = awards.find((a) => a.type === PLAYER_OF_THE_YEAR);
	return best
		? [
				{
					kind: "playerOfTheYear",
					winner: wireAward(ctx, best),
					...base(ctx, "poy", AWARDS_WEEK, WEIGHT.playerOfTheYear),
				},
			]
		: [];
};

const isPositionAward = (a: CollegeAward) =>
	a.type !== PLAYER_OF_THE_YEAR && a.type !== NATIONAL_TEAM;

const groupStory = (ctx: Ctx, awards: CollegeAward[]): RawStory[] => {
	const winners = awards.filter(isPositionAward).map((a) => wireAward(ctx, a));
	return winners.length === 0
		? []
		: [
				{
					kind: "awards",
					winners,
					...base(ctx, "awards", AWARDS_WEEK, WEIGHT.awards),
				},
			];
};

// The national awards only, since a conference's honors would bury them
export const awardStories = (ctx: Ctx): RawStory[] => {
	const national = (ctx.doc.awards ?? []).filter(isNational);
	return [...bestStory(ctx, national), ...groupStory(ctx, national)];
};

const coachStory = (ctx: Ctx, team: Teams[number]): RawStory | undefined => {
	const season = ctx.doc.season;
	const now = coachingOf(team, season);
	const before = coachingOf(team, season - 1);
	if (now.since !== season || now.coach === before.coach) {
		return undefined;
	}
	return {
		kind: "coach",
		program: programOf(ctx.byCtid, team.ctid),
		coach: now.coach,
		previous: before.coach,
		...base(
			ctx,
			`coach:${team.ctid}`,
			0,
			WEIGHT.coach + team.prestige * PRESTIGE_SHARE,
		),
	};
};

// Head coaches hired in the offseason before the season's first game
export const coachStories = (ctx: Ctx, teams: Teams) =>
	teams.flatMap((team) => coachStory(ctx, team) ?? []);

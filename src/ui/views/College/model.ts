import {
	COLLEGE_IDENTITY,
	collegeLogoURL,
} from "../../../common/collegeIdentity.ts";
import type { Program } from "../../../common/collegeWireTypes.ts";
import { countText as countNoun } from "../../../common/countText.ts";
import type { View } from "@fne/contract";
import type { DetailPair, MarkTeam } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";

export type Ready = Extract<View<"college">, { building: false }>;
export type Tab = Ready["body"]["tab"];
export type BodyOf<T extends Tab> = Extract<Ready["body"], { tab: T }>;

export type Side = Program & { rank?: number; pts?: number };
export type GameLine = {
	away: Side;
	home: Side;
	kind?: string;
};

const text = copy.college.league;
const tabs = text.tabs;

export const LAST_REGULAR_WEEK = 13;

export const TAB_ITEMS: { id: Tab; label: string }[] = [
	{ id: "overview", label: tabs.overview },
	{ id: "scores", label: tabs.scores },
	{ id: "standings", label: tabs.standings },
	{ id: "rankings", label: tabs.rankings },
	{ id: "postseason", label: tabs.postseason },
];

export const markOf = (abbrev: string): MarkTeam => ({
	abbrev,
	imgURL: collegeLogoURL(abbrev),
	color: COLLEGE_IDENTITY[abbrev]?.color,
});

export const nicknameOf = (program: Program) =>
	COLLEGE_IDENTITY[program.abbrev]?.nickname ?? program.abbrev;

export const programHref = (abbrev: string) =>
	helpers.leagueUrl(["college_program", abbrev]);

export const gameHref = (season: number, week: number, homeAbbrev: string) =>
	helpers.leagueUrl(["college_game", season, week, homeAbbrev]);

export const tabHref = (season: number, tab: Tab) =>
	helpers.leagueUrl(["college", season, tab]);

export const numberText = (value: number, digits = 0) =>
	value.toLocaleString("en-US", {
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
	});

export const sentenceCase = (text: string) =>
	text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

export const isOver = (view: Ready) => view.revealedWeek >= view.totalWeeks;

type Unit = { one: string; many: string };

export const countText = (count: number, unit: Unit) =>
	countNoun(count, unit.one, unit.many);

const stageText = (view: Ready) => {
	const { stage } = text.header;
	if (isOver(view)) {
		return stage.final;
	}
	return view.revealedWeek === 0
		? stage.preseason
		: fill(stage.week, { week: view.revealedWeek, total: view.totalWeeks });
};

export const headerFacts = (view: Ready): DetailPair[] => [
	{ label: copy.terms.season.label, value: view.season },
	{ label: text.header.labels.stage, value: stageText(view) },
	{ label: text.header.labels.programs, value: numberText(view.programs) },
	{
		label: text.header.labels.conferences,
		value: numberText(view.conferences),
	},
	{ label: text.header.labels.played, value: numberText(view.gamesPlayed) },
];

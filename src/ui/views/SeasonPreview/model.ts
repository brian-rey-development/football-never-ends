import { scoutedRating } from "../../../common/scoutedRatings.ts";
import { GRADE_STEP } from "@fne/football";
import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { copy, fill } from "../../copy.ts";

export type PreviewView = View<"seasonPreview">;
export type PreviewPlayer = PreviewView["playersTop"][number];
export type PreviewTeam = PreviewView["teamsTop"][number];

export const abilityOf = (p: PreviewPlayer) => scoutedRating(p.ratings, "ovr");

export const potentialOf = (p: PreviewPlayer) =>
	scoutedRating(p.ratings, "pot");

export const playerName = (p: Pick<PreviewPlayer, "firstName" | "lastName">) =>
	`${p.firstName} ${p.lastName}`;

export const teamName = (t: Pick<PreviewTeam, "region" | "name">) =>
	`${t.region} ${t.name}`;

export const pickText = (p: PreviewPlayer) =>
	p.draft.round > 0
		? fill(copy.seasonPreview.pick, {
				round: p.draft.round,
				pick: p.draft.pick,
			})
		: copy.seasonPreview.undrafted;

export const lastSeasonText = (t: PreviewTeam) => {
	if (!t.lastSeason) {
		return copy.seasonPreview.firstSeason;
	}
	const record = helpers.formatRecord(t.lastSeason);
	return t.lastSeason.roundsWonText
		? `${record}, ${t.lastSeason.roundsWonText.toLowerCase()}`
		: record;
};

export type MovingTeam = PreviewTeam & { direction: string };

// Teams cannot both climb and fall, so the two lists share one table split by direction
export const movingTeams = (view: PreviewView): MovingTeam[] => [
	...view.teamsImproving.map((t) => ({
		...t,
		direction: copy.seasonPreview.directions.improving,
	})),
	...view.teamsDeclining.map((t) => ({
		...t,
		direction: copy.seasonPreview.directions.declining,
	})),
];

export type MovingPlayer = PreviewPlayer & {
	direction: string;
};

export const movingPlayers = (view: PreviewView): MovingPlayer[] => [
	...view.playersImproving.map((p) => ({
		...p,
		direction: copy.seasonPreview.directions.improving,
	})),
	...view.playersDeclining.map((p) => ({
		...p,
		direction: copy.seasonPreview.directions.declining,
	})),
];

const teamItem = (label: string, t: PreviewTeam | undefined): StatItem => ({
	label,
	value: t ? teamName(t) : copy.seasonPreview.none,
	note: t?.lastSeason ? lastSeasonText(t) : undefined,
});

export const summaryItems = (view: PreviewView): StatItem[] => {
	const star = view.playersTop[0];
	const rookie = view.playersTopRookies[0];
	const climber = view.teamsImproving[0];
	return [
		teamItem(copy.seasonPreview.summary.favorite, view.teamsTop[0]),
		...(climber
			? [teamItem(copy.seasonPreview.summary.biggestClimb, climber)]
			: []),
		{
			label: copy.seasonPreview.summary.bestPlayer,
			value: star ? playerName(star) : copy.seasonPreview.none,
			note: star ? `${star.ratings.pos}, ${star.abbrev}` : undefined,
		},
		{
			label: copy.seasonPreview.summary.topRookie,
			value: rookie ? playerName(rookie) : copy.seasonPreview.none,
			note: rookie ? `${rookie.ratings.pos}, ${rookie.abbrev}` : undefined,
		},
	];
};

// A scouted change is only as exact as the two readings behind it, so it prints to the nearest five
export const roundedChange = (dovr: number) =>
	Math.round(dovr / GRADE_STEP) * GRADE_STEP || 0;

// One scale for every table on the page, so equal changes draw equal bars
export const changeMax = (view: PreviewView) =>
	Math.max(
		0,
		...[...view.teamsTop, ...view.teamsImproving, ...view.teamsDeclining].map(
			(t) => Math.abs(roundedChange(t.dovr)),
		),
	);

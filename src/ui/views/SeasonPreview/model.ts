import { scoutedRating } from "../../../common/scoutedRatings.ts";
import { GRADE_STEP } from "@fne/football";
import type { View } from "@fne/contract";
import type { DetailPair } from "@fne/ui";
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

// Earlier picks sort first and the undrafted come last
const UNDRAFTED_ORDER = Number.MAX_SAFE_INTEGER;
const PICKS_PER_ROUND = 1000;

export const pickOrder = (p: PreviewPlayer) =>
	p.draft.round > 0
		? p.draft.round * PICKS_PER_ROUND + p.draft.pick
		: UNDRAFTED_ORDER;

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

const nameOrNone = (t: PreviewTeam | undefined) =>
	t ? teamName(t) : copy.seasonPreview.none;

const playerFact = (
	label: string,
	p: PreviewPlayer | undefined,
): DetailPair => ({
	label,
	value: p ? playerName(p) : copy.seasonPreview.none,
});

// The names the rest of the page backs up: the favorite, the climber, the best player and the best rookie
export const factsOf = (view: PreviewView): DetailPair[] => {
	const climber = view.teamsImproving[0];
	return [
		{
			label: copy.seasonPreview.summary.favorite,
			value: nameOrNone(view.teamsTop[0]),
		},
		...(climber
			? [
					{
						label: copy.seasonPreview.summary.biggestClimb,
						value: nameOrNone(climber),
					},
				]
			: []),
		playerFact(copy.seasonPreview.summary.bestPlayer, view.playersTop[0]),
		playerFact(copy.seasonPreview.summary.topRookie, view.playersTopRookies[0]),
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

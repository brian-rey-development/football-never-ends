import { formatKnownRating } from "../../../common/ratingRange.ts";
import { FormGrid, KeyValues, Stack, type StatItem } from "@fne/ui";
import { posRatings } from "../../../common/posRatings.ts";
import { getCols } from "../../util/getCols.ts";
import type { RatingKey } from "@fne/football";
import { useLocal } from "../../util/local.ts";
import { ratingsGradientStyle } from "./ratingsGradientStyle.ts";
import { copy, fill } from "../../copy.ts";

const T = copy.ratingsStats;

export type PopoverRatings = {
	pos: string;
	ovr: number;
	pot: number | undefined;
	season: number;
} & Record<RatingKey, number>;

type Props = {
	ratings?: PopoverRatings;
	stats?: { keyStats?: string };
	type?: "career" | "current" | "draft" | number;
};

const rating = (
	label: string,
	tip: string | undefined,
	value: number | string,
	score: number | undefined,
): StatItem => ({
	label,
	tip,
	value: (
		<span style={score === undefined ? undefined : ratingsGradientStyle(score)}>
			{value}
		</span>
	),
});

const overallRatings = (ratings: PopoverRatings): StatItem[] => [
	rating(T.ovr.abbrev, T.ovr.title, ratings.ovr, ratings.ovr),
	rating(
		T.pot.abbrev,
		T.pot.title,
		formatKnownRating(ratings.pot),
		ratings.pot,
	),
];

const physicalRatings = (ratings: PopoverRatings): StatItem[] => [
	rating(T.hgt.abbrev, T.hgt.title, ratings.hgt, ratings.hgt),
	rating(T.stre.abbrev, T.stre.title, ratings.stre, ratings.stre),
	rating(T.spd.abbrev, T.spd.title, ratings.spd, ratings.spd),
	rating(T.endu.abbrev, T.endu.title, ratings.endu, ratings.endu),
];

const positionRatings = (ratings: PopoverRatings): StatItem[] => {
	const extraRatings = posRatings(ratings.pos);
	const cols = getCols(extraRatings.map((key) => `rating:${key}`));
	return extraRatings.map((key, i) =>
		rating(cols[i]!.title, cols[i]!.desc, ratings[key], ratings[key]),
	);
};

const RatingsBlock = ({
	ratings,
	title,
}: {
	ratings: PopoverRatings | undefined;
	title: string;
}) => {
	if (!ratings) {
		return <b>{title}</b>;
	}
	return (
		<Stack gap="xs">
			<b>{title}</b>
			<FormGrid columns={3}>
				<KeyValues items={overallRatings(ratings)} />
				<KeyValues items={physicalRatings(ratings)} />
				<KeyValues items={positionRatings(ratings)} />
			</FormGrid>
		</Stack>
	);
};

export const RatingsStats = ({ ratings, stats, type }: Props) => {
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	const ratingsTitle =
		typeof type === "number"
			? fill(T.seasonRatings, { season: type })
			: type === "career"
				? T.peakRatings
				: T.ratings;
	const statsTitle =
		type === "career" || type === "draft"
			? T.careerStats
			: typeof type === "number"
				? fill(T.seasonStats, { season: type })
				: T.stats;
	const showStats = stats && stats.keyStats !== "";

	return (
		<Stack gap="sm">
			{challengeNoRatings ? null : (
				<RatingsBlock ratings={ratings} title={ratingsTitle} />
			)}
			{showStats ? (
				<Stack gap="xs">
					<b>{statsTitle}</b>
					<div>{stats.keyStats}</div>
				</Stack>
			) : null}
		</Stack>
	);
};

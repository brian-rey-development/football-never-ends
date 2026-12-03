import { formatKnownRating } from "../../../common/ratingRange.ts";
import { Fragment } from "react";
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

	let ratingsBlock;

	if (challengeNoRatings) {
		ratingsBlock = null;
	} else if (ratings) {
		const extraRatings = posRatings(ratings.pos);
		const cols = getCols(extraRatings.map((rating) => `rating:${rating}`));
		ratingsBlock = (
			<div className="row">
				<div className="col-4">
					<div className="fw-bold mb-1">{ratingsTitle}</div>
					<span style={ratingsGradientStyle(ratings.ovr)}>
						<span title={T.ovr.title}>{T.ovr.abbrev}</span>: {ratings.ovr}
					</span>
					<br />
					<span
						style={
							ratings.pot === undefined
								? undefined
								: ratingsGradientStyle(ratings.pot)
						}
					>
						<span title={T.pot.title}>{T.pot.abbrev}</span>:{" "}
						{formatKnownRating(ratings.pot)}
					</span>
				</div>
				<div className="col-4 mt-1">
					<br />
					<span style={ratingsGradientStyle(ratings.hgt)}>
						<span title={T.hgt.title}>{T.hgt.abbrev}</span>: {ratings.hgt}
					</span>
					<br />
					<span style={ratingsGradientStyle(ratings.stre)}>
						<span title={T.stre.title}>{T.stre.abbrev}</span>: {ratings.stre}
					</span>
					<br />
					<span style={ratingsGradientStyle(ratings.spd)}>
						<span title={T.spd.title}>{T.spd.abbrev}</span>: {ratings.spd}
					</span>
					<br />
					<span style={ratingsGradientStyle(ratings.endu)}>
						<span title={T.endu.title}>{T.endu.abbrev}</span>: {ratings.endu}
					</span>
				</div>
				<div className="col-4 mt-1">
					{extraRatings.map((rating, i) => (
						<Fragment key={rating}>
							<br />
							<span style={ratingsGradientStyle(ratings[rating])}>
								<span title={cols[i]!.desc}>{cols[i]!.title}</span>:{" "}
								{ratings[rating]}
							</span>
						</Fragment>
					))}
				</div>
			</div>
		);
	} else {
		ratingsBlock = (
			<div className="row">
				<div className="col-12">
					<b>{ratingsTitle}</b>
					<br />
					<br />
					<br />
					<br />
					<br />
				</div>
			</div>
		);
	}

	let statsBlock;
	if (stats && stats.keyStats !== "") {
		statsBlock = (
			<div
				style={{
					whiteSpace: "normal",
				}}
			>
				<div className="fw-bold mb-1">{statsTitle}</div>
				{stats.keyStats}
			</div>
		);
	} else {
		statsBlock = null;
	}

	return (
		<>
			{ratingsBlock}
			{statsBlock}
		</>
	);
};

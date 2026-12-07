import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import type { View } from "@fne/contract";
import { GRADE_STEP } from "@fne/football";
import { AnalyticsLayout } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import {
	useDistributions,
	type DistRow,
} from "../../components/distributions/useDistributions.tsx";
import { ratingLabel } from "../../components/distributions/labels.ts";

type RatingDistsView = View<"playerRatingDists">;

const RATING_SCALE = [0, 100] as const;
const BINS = RATING_SCALE[1] / GRADE_STEP;

// Ratings are scouted, so every figure rounds to the scouts' step and no single player's value shows
const rounded = (value: number) => Math.round(value / GRADE_STEP) * GRADE_STEP;

const rowsOf = (view: RatingDistsView): DistRow[] =>
	Object.entries(view.ratingsAll).map(([rating, values]) => ({
		key: rating,
		label: ratingLabel(rating),
		values: values.map(rounded),
		format: (value) => String(rounded(value)),
		domain: RATING_SCALE,
		bins: BINS,
	}));

// How ratings are spread across every active player, the league's talent curve for each rating
const PlayerRatingDists = (view: RatingDistsView) => {
	const panels = useDistributions({
		name: "player-rating-dists",
		rows: rowsOf(view),
		unit: copy.terms.players.label,
		tableTitle: copy.playerRatingDists.panelTitle,
		showExtremes: false,
	});
	return (
		<AnalyticsLayout
			header={{
				title: copy.playerRatingDists.title,
				context: fill(copy.players.shared.seasonContext, {
					season: view.season,
				}),
				meta: copy.playerRatingDists.details,
				actions: (
					<SeasonSelect
						value={view.season}
						onChange={(season) =>
							navigateLeague(["player_rating_dists", season])
						}
					/>
				),
			}}
			chart={panels.chart}
		>
			{panels.table}
		</AnalyticsLayout>
	);
};

export default PlayerRatingDists;

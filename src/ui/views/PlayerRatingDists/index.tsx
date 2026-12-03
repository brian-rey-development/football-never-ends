import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import type { View } from "@fne/contract";
import { EntityHeader, Page, Panel } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { ratingLabel } from "../PlayerStatDists/labels.ts";
import { DistTable, type DistRow } from "../PlayerStatDists/shared.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";

type RatingDistsView = View<"playerRatingDists">;

const RATING_SCALE = [0, 100] as const;

const rowsOf = (view: RatingDistsView): DistRow[] =>
	Object.entries(view.ratingsAll).map(([rating, values]) => ({
		key: rating,
		label: ratingLabel(rating),
		values,
		domain: RATING_SCALE,
	}));

// How ratings are spread across every active player, the league's talent curve at a glance
const PlayerRatingDists = (view: RatingDistsView) => {
	useTitleBar({
		title: copy.playerRatingDists.pageTitle,
		dropdown: {
			fields: [
				{ key: "season", options: { type: "seasons" }, value: view.season },
			],
			view: "playerRatingDists",
		},
		hideBar: true,
	});
	return (
		<Page>
			<EntityHeader
				context={fill(copy.players.shared.seasonContext, {
					season: view.season,
				})}
				title={copy.playerRatingDists.title}
				details={[copy.playerRatingDists.details]}
				actions={
					<SeasonSelect
						value={view.season}
						onChange={(season) =>
							navigateLeague(["player_rating_dists", season])
						}
					/>
				}
			/>
			<Panel title={copy.playerRatingDists.panelTitle} flush>
				<DistTable rows={rowsOf(view)} exact={false} />
			</Panel>
		</Page>
	);
};

export default PlayerRatingDists;

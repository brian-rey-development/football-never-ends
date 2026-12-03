import type { DraftedPlayer } from "@fne/football";
import { countText } from "../../../common/countText.ts";
import type { View } from "@fne/contract";
import {
	EntityHeader,
	Grid,
	Page,
	Panel,
	StatGrid,
	type StatItem,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { DraftTabs } from "../Draft/DraftTabs.tsx";
import { DraftedTable } from "./DraftedTable.tsx";
import { isActive } from "./model.ts";
import { PickChart } from "./PickChart.tsx";
import { bestItem, firstTeamItem } from "./summary.ts";

const PCT = 100;

const classItems = (players: readonly DraftedPlayer[]): StatItem[] => {
	const active = players.filter(isActive).length;
	return [
		{
			label: copy.terms.drafted.label,
			value: players.length,
			note: copy.draftHistory.tiles.playersNote,
		},
		{
			label: copy.draftHistory.tiles.stillPlaying,
			value: active,
			note:
				players.length > 0
					? fill(copy.draftHistory.tiles.classShare, {
							percent: Math.round((PCT * active) / players.length),
						})
					: undefined,
		},
		bestItem(players),
		...firstTeamItem(players),
	];
};

// One draft class, pick by pick, with what each player became
const DraftHistory = ({
	season,
	football,
	draftSeasons,
	starterOvrs,
}: View<"draftHistory">) => {
	useTitleBar({
		title: fill(copy.draft.seasonDraft, { season }),
		hideBar: true,
	});
	const players = football ?? [];
	return (
		<Page>
			<EntityHeader
				context={copy.draftHistory.context}
				title={fill(copy.draft.seasonDraft, { season })}
				actions={
					<SeasonSelect
						value={season}
						range={draftSeasons}
						onChange={(s) => navigateLeague(["draft_history", s])}
					/>
				}
				summary={<StatGrid size="sm" items={classItems(players)} />}
				tabs={<DraftTabs value="draft_history" />}
			/>
			<Grid>
				<PickChart players={players} />
				<Panel title={countText(players.length, "pick")} span={12} flush>
					<DraftedTable
						players={players}
						by="team"
						empty={copy.draftHistory.empty}
						starterOvrs={starterOvrs}
					/>
				</Panel>
			</Grid>
		</Page>
	);
};

export default DraftHistory;

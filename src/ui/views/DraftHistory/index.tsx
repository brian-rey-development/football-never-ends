import type { DraftedPlayer } from "@fne/football";
import { countText } from "../../../common/countText.ts";
import type { View } from "@fne/contract";
import { AnalyticsLayout, Panel, type DetailPair } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { DraftTabs } from "../Draft/DraftTabs.tsx";
import { DraftedTable } from "./DraftedTable.tsx";
import { isActive } from "./model.ts";
import { PickChart } from "./PickChart.tsx";
import { bestPair, firstTeamPairs } from "./summary.tsx";

const PCT = 100;

const stillPlaying = (players: readonly DraftedPlayer[]) => {
	const active = players.filter(isActive).length;
	return players.length > 0
		? fill(copy.draftHistory.pairs.stillPlaying, {
				count: active,
				percent: Math.round((PCT * active) / players.length),
			})
		: active;
};

const classPairs = (players: readonly DraftedPlayer[]): DetailPair[] => [
	{ label: copy.terms.drafted.label, value: players.length },
	{
		label: copy.draftHistory.tiles.stillPlaying,
		value: stillPlaying(players),
	},
	bestPair(players),
	...firstTeamPairs(players),
];

// One draft class, pick by pick against the career value each pick earned, then what each player became
const DraftHistory = ({
	season,
	football,
	draftSeasons,
	starterOvrs,
}: View<"draftHistory">) => {
	const players = football ?? [];
	return (
		<AnalyticsLayout
			header={{
				title: fill(copy.draft.seasonDraft, { season }),
				context: copy.draftHistory.context,
				facts: classPairs(players),
				actions: (
					<SeasonSelect
						value={season}
						range={draftSeasons}
						onChange={(s) => navigateLeague(["draft_history", s])}
					/>
				),
				tabs: <DraftTabs value="draft_history" />,
			}}
			chart={<PickChart players={players} />}
		>
			<Panel
				title={copy.draftHistory.tableTitle}
				sub={countText(players.length, "pick")}
				flush
			>
				<DraftedTable
					players={players}
					by="team"
					empty={copy.draftHistory.empty}
					starterOvrs={starterOvrs}
				/>
			</Panel>
		</AnalyticsLayout>
	);
};

export default DraftHistory;

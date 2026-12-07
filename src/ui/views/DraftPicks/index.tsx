import type { View } from "@fne/contract";
import {
	ExplorerLayout,
	Panel,
	Table,
	Text,
	rankTrend,
	type DetailPair,
	type Trend,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { navigateLeague } from "../../util/links.ts";
import { useRoomHeader } from "../Draft/roomHeader.tsx";
import { pickColumns } from "./columns.tsx";
import { draftYears } from "./model.ts";

type Props = View<"draftPicks">;

const TREND_TONE: Record<Trend, "better" | "worse" | undefined> = {
	better: "better",
	worse: "worse",
	neutral: undefined,
};

// The team's own picks follow its own record, so its power rank is the projection behind most of the page
const strengthItem = (props: Props, count: number): DetailPair | undefined => {
	const own = [...props.draftPicks, ...props.draftPicksOutgoing].find(
		(dp) => dp.originalTid === props.tid,
	);
	if (!own || !Number.isFinite(own.powerRanking)) {
		return undefined;
	}
	return {
		label: copy.draftPicks.tiles.powerRank,
		value: (
			<Text tone={TREND_TONE[rankTrend(own.powerRanking, count)]}>
				{fill(copy.draftPicks.powerRankValue, {
					rank: helpers.ordinal(own.powerRanking),
					record: helpers.formatRecord(own.record),
				})}
			</Text>
		),
	};
};

// The counts that frame the table, as named facts in the header, so the table starts higher
const useFacts = (props: Props): DetailPair[] => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const count = teamInfoCache.filter((t) => !t.disabled).length;
	const strength = strengthItem(props, count);
	const acquired = props.draftPicks.filter(
		(dp) => dp.originalTid !== props.tid,
	);
	return [
		{
			label: copy.draftPicks.tiles.owned,
			value: String(props.draftPicks.length),
		},
		{
			label: copy.draftPicks.tiles.firstRounders,
			value: String(props.draftPicks.filter((dp) => dp.round === 1).length),
		},
		{ label: copy.draftPicks.tiles.acquired, value: String(acquired.length) },
		{
			label: copy.draftPicks.tiles.tradedAway,
			value: String(props.draftPicksOutgoing.length),
		},
		...(strength ? [strength] : []),
	];
};

const PicksTeamSelect = ({ tid }: { tid: number }) => (
	<TeamSelect
		value={tid}
		onChange={(_, slug) => navigateLeague(["draft_picks", slug])}
	/>
);

// One team's draft capital by year and round: which picks it holds, where each should land, and which it gave up. Another team is one choice away, for scouting a trade partner
const DraftPicks = (props: Props) => {
	const years = draftYears(props.draftPicks, props.draftPicksOutgoing);
	const header = useRoomHeader({
		page: "draft_picks",
		tid: props.tid,
		facts: useFacts(props),
		actions: <PicksTeamSelect tid={props.tid} />,
	});
	return (
		<ExplorerLayout header={header}>
			<Panel title={copy.draftPicks.capital} flush>
				<Table
					columns={pickColumns(years, props.tid)}
					rows={years}
					rowKey={(year) => String(year.season)}
					empty={copy.draftPicks.empty}
				/>
			</Panel>
		</ExplorerLayout>
	);
};

export default DraftPicks;

import type { View } from "@fne/contract";
import {
	EntityHeader,
	Page,
	Panel,
	StatGrid,
	Table,
	TeamMark,
	Text,
	rankTrend,
	teamAccentVars,
	type StatItem,
	type Trend,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { navigateLeague } from "../../util/links.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { DraftTabs } from "../Draft/DraftTabs.tsx";
import { pickColumns } from "./columns.tsx";
import { draftYears } from "./model.ts";

export { getDraftPicksColsAndRows } from "./notesRows.tsx";

type Props = View<"draftPicks">;

const TREND_TONE: Record<Trend, "better" | "worse" | undefined> = {
	better: "better",
	worse: "worse",
	neutral: undefined,
};

// The team's own picks follow its own record, so its power rank is the projection behind most of the page
const strengthItem = (props: Props, count: number): StatItem | undefined => {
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
				{helpers.ordinal(own.powerRanking)}
			</Text>
		),
		note: helpers.formatRecord(own.record),
	};
};

const useSummary = (props: Props): StatItem[] => {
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

const PicksHeader = ({ props }: { props: Props }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[props.tid];
	const summary = <StatGrid items={useSummary(props)} size="sm" />;
	return (
		<EntityHeader
			media={<TeamMark team={markOfInfo(info)} size="xl" />}
			context={info ? `${info.region} ${info.name}` : undefined}
			title={copy.draftPicks.pageTitle}
			actions={<PicksTeamSelect tid={props.tid} />}
			summary={summary}
			tabs={<DraftTabs value="draft_picks" />}
		/>
	);
};

// One team's draft capital by year and round: which picks it holds, where each should land, and which it gave up
const DraftPicks = (props: Props) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const colors = teamInfoCache[props.tid]?.colors ?? [];
	const years = draftYears(props.draftPicks, props.draftPicksOutgoing);
	return (
		<Page accent={teamAccentVars(colors)}>
			<PicksHeader props={props} />
			<Panel title={copy.draftPicks.capital} flush>
				<Table
					columns={pickColumns(years, props.tid)}
					rows={years}
					rowKey={(year) => String(year.season)}
					empty={copy.draftPicks.empty}
				/>
			</Panel>
		</Page>
	);
};

export default DraftPicks;

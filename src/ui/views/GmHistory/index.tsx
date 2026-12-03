import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import {
	ButtonLink,
	Table,
	EntityHeader,
	Grid,
	Page,
	Panel,
	StatGrid,
	type Column,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	PlayersPanel,
	SeasonsPanel,
	seasonColumns,
} from "../TeamHistory/index.tsx";
import type { FranchisePlayer, SeasonEntry } from "../TeamHistory/model.ts";
import {
	allSeasons,
	stintName,
	stintRecord,
	stintSpan,
	summaryItems,
	type GmHistoryView,
	type TeamStint,
} from "./model.ts";
import { WinChart } from "../TeamHistory/WinChart.tsx";

const teamColumn: Column<SeasonEntry> = {
	key: "team",
	...copy.terms.team,
	align: "left",
	cell: (h) => h.abbrev,
};

const withTeam = (): Column<SeasonEntry>[] => {
	const [season, ...rest] = seasonColumns(new Set());
	return [season!, teamColumn, ...rest];
};

const stintColumns: Column<TeamStint>[] = [
	{ key: "team", ...copy.terms.team, align: "left", cell: stintName },
	{ key: "span", ...copy.terms.seasons, align: "left", cell: stintSpan },
	{ key: "record", ...copy.terms.record, cell: stintRecord },
	{
		key: "playoffs",
		...copy.terms.playoffs,
		cell: (s) => s.playoffAppearances,
	},
	{ key: "titles", ...copy.terms.titles, cell: (s) => s.championships },
];

const Actions = () => (
	<>
		<ButtonLink
			href={helpers.leagueUrl(["team_records", "by_team", "your_teams"])}
		>
			{copy.gmHistory.teamRecords}
		</ButtonLink>
		<ButtonLink href={helpers.leagueUrl(["draft_team_history", "your_teams"])}>
			{copy.gmHistory.draftPicks}
		</ButtonLink>
	</>
);

const Portrait = ({ gm }: { gm: GmHistoryView["gm"] }) => (
	<div className="ds-portrait">
		<Avatar kind="user" seed={gm.faceSeed} sex={gm.gender} />
	</div>
);

// The user's whole career as GM: every team, every season and every player who played for them
const GmHistory = (view: GmHistoryView) => {
	useTitleBar({ title: copy.gmHistory.pageTitle, hideBar: true });
	const { season, userTid } = useLocal(["season", "userTid"]);
	const ctx = { tid: userTid, stats: view.stats, canRetire: false, season };
	return (
		<Page>
			<EntityHeader
				media={<Portrait gm={view.gm} />}
				context={copy.gmHistory.pageTitle}
				title={`${view.gm.firstName} ${view.gm.lastName}`}
				details={[copy.gmHistory.details]}
				actions={<Actions />}
				summary={<StatGrid items={summaryItems(view)} size="sm" />}
			/>
			<Grid>
				{view.teamHistories.length > 1 ? (
					<Panel title={copy.terms.teams.label} span={12} flush>
						<Table
							columns={stintColumns}
							rows={view.teamHistories}
							rowKey={stintSpan}
							dense
						/>
					</Panel>
				) : null}
				<WinChart
					history={allSeasons(view)}
					seriesLabel={copy.terms.yourTeam.label}
					showTeam={view.teamHistories.length > 1}
					span={12}
				/>
				<SeasonsPanel
					columns={withTeam()}
					rows={allSeasons(view) as SeasonEntry[]}
				/>
				<PlayersPanel
					ctx={ctx}
					players={view.players as FranchisePlayer[]}
					meta={copy.gmHistory.playersMeta}
				/>
			</Grid>
		</Page>
	);
};

export default GmHistory;

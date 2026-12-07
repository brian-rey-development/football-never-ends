import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import {
	ButtonLink,
	KeyValues,
	Panel,
	Portrait as PortraitFrame,
	ProfileLayout,
	Table,
	Text,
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
	<PortraitFrame>
		<Avatar kind="user" seed={gm.faceSeed} sex={gm.gender} />
	</PortraitFrame>
);

const Career = ({ view }: { view: GmHistoryView }) => (
	<Panel title={copy.gmHistory.career}>
		<KeyValues items={summaryItems(view)} />
		<Text tone="sub" as="p">
			{copy.gmHistory.details}
		</Text>
	</Panel>
);

const Teams = ({ stints }: { stints: TeamStint[] }) =>
	stints.length > 1 ? (
		<Panel title={copy.terms.teams.label} flush>
			<Table columns={stintColumns} rows={stints} rowKey={stintSpan} dense />
		</Panel>
	) : null;

// Entity profile: the user's whole career as GM, who he is and what he has won beside every team, season and player he had
const GmHistory = (view: GmHistoryView) => {
	const { season, userTid } = useLocal(["season", "userTid"]);
	const ctx = { tid: userTid, stats: view.stats, canRetire: false, season };
	return (
		<ProfileLayout
			identity={{
				media: <Portrait gm={view.gm} />,
				context: copy.gmHistory.pageTitle,
				name: `${view.gm.firstName} ${view.gm.lastName}`,
				actions: <Actions />,
			}}
			side={<Career view={view} />}
			main={
				<>
					<Teams stints={view.teamHistories} />
					<WinChart
						history={allSeasons(view)}
						seriesLabel={copy.terms.yourTeam.label}
						showTeam={view.teamHistories.length > 1}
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
				</>
			}
		/>
	);
};

export default GmHistory;

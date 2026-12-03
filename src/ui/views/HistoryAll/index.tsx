import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy } from "../../copy.ts";
import { teamUrl } from "../../util/links.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import {
	Table,
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	StatGrid,
	TeamLabel,
	type Column,
	usePages,
	Text,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import type { TeamInfo } from "../../util/teamMark.ts";
import {
	awardWinner,
	finalistName,
	finalistNote,
	summaryItems,
	winnerNote,
	type Finalist,
	type HistoryView,
	type SeasonRow,
} from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";

const FinalistCell = ({
	t,
	season,
	teams,
}: {
	t: Finalist | undefined;
	season: number;
	teams: readonly TeamInfo[];
}) => {
	if (!t) {
		return null;
	}
	if (t.missing) {
		return <>{t.region}</>;
	}
	return (
		<>
			<TeamLabel
				team={{
					abbrev: t.abbrev ?? "",
					imgURL: t.imgURL,
					imgURLSmall: t.imgURLSmall,
					color: teams[t.tid]?.colors?.[0],
				}}
				name={finalistName(t)}
				href={teamUrl("roster", t.tid, season)}
			/>
			<Text tone="sub">{finalistNote(t)}</Text>
		</>
	);
};

const awardColumn = (
	award: HistoryView["awards"][number],
): Column<SeasonRow> => ({
	key: award.shortName,
	label: award.shortName,
	tip: award.name,
	align: "left",
	cell: (row) => {
		const w = awardWinner(row, award.shortName);
		return w ? (
			<PlayerCell pid={w.pid} name={w.name} sub={[winnerNote(w)]} />
		) : null;
	},
});

const columns = (
	view: HistoryView,
	teams: readonly TeamInfo[],
): Column<SeasonRow>[] => [
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		cell: (row) =>
			row.champ ? (
				<a href={helpers.leagueUrl(["history", row.season])}>{row.season}</a>
			) : (
				row.season
			),
	},
	{
		key: "champ",
		label: copy.league.shared.champion,
		align: "left",
		cell: (row) => (
			<FinalistCell t={row.champ} season={row.season} teams={teams} />
		),
	},
	{
		key: "runnerUp",
		label: copy.historyAll.runnerUp,
		align: "left",
		cell: (row) => (
			<FinalistCell t={row.runnerUp} season={row.season} teams={teams} />
		),
	},
	...view.awards.map(awardColumn),
];

const PAGE_SIZE = 25;

// Every season on one row, champion first, then the awards, so dynasties and repeat winners show down each column
const HistoryAll = (view: HistoryView) => {
	useTitleBar({ title: copy.historyAll.title, hideBar: true });
	const { userTid, teamInfoCache } = useLocal(["userTid", "teamInfoCache"]);
	const rows = view.seasons.toSorted((a, b) => b.season - a.season);
	const { shown, pager } = usePages(rows, PAGE_SIZE);
	return (
		<Page>
			<EntityHeader
				title={copy.historyAll.title}
				summary={
					view.seasons.some((row) => row.champ) ? (
						<StatGrid items={summaryItems(view.seasons, userTid)} size="sm" />
					) : null
				}
			/>
			<Panel title={copy.terms.seasons.label} flush>
				{rows.length === 0 ? (
					<EmptyState>{EMPTY.seasonsYet}</EmptyState>
				) : (
					<Table
						columns={columns(view, teamInfoCache)}
						rows={shown}
						rowKey={(row) => row.season}
						isSubject={(row) => row.champ?.tid === userTid}
					/>
				)}
				{pager}
			</Panel>
		</Page>
	);
};

export default HistoryAll;

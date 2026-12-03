import type { ReactNode } from "react";
import { signed } from "@fne/kernel";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { frivolitiesMenu } from "../../util/frivolities.ts";
import { copy } from "../../copy.ts";
import { rangeLabel } from "@fne/football";
import { TeamCell } from "../../components/Cells.tsx";
import { getCols } from "../../util/getCols.ts";
import { frivolitiesTeamSeasonsCols } from "./columns.ts";
import type { View } from "@fne/contract";
import {
	Table,
	Page,
	Panel,
	TREND_CLASS,
	useColumnSort,
	usePages,
	trendOf,
	type Column,
	VisuallyHidden,
	Text,
	TextLink,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { FrivolityHeader } from "../Frivolities/shared.tsx";
import { getValue } from "../Most/getValue.ts";

type SeasonsView = View<"frivolitiesTeamSeasons">;
type TeamSeason = SeasonsView["teamSeasons"][number];

const extraText = (ts: TeamSeason, col: SeasonsView["extraCols"][number]) => {
	const value = getValue<ReactNode>(ts, col.key);
	return col.colName === "AvgAge" ? Number(value).toFixed(1) : value;
};

const DiffCell = ({ ts }: { ts: TeamSeason }) => {
	const diff = ts.pts - ts.oppPts;
	return <span className={TREND_CLASS[trendOf(diff)]}>{signed(diff, 0)}</span>;
};

const INITIAL_SORT_KEY = "rank";

const columns = (view: SeasonsView): Column<TeamSeason>[] => [
	{ key: "rank", label: copy.league.shared.rank, cell: (ts) => ts.rank },
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (ts) => (
			<TeamCell
				tid={ts.tid}
				name={{ text: `${ts.region} ${ts.name}` }}
				season={ts.season}
			/>
		),
	},
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		cell: (ts) => (
			<a href={helpers.leagueUrl(["standings", ts.season])}>{ts.season}</a>
		),
	},
	{
		key: "record",
		label: copy.terms.record.label,
		cell: (ts) => (
			<>
				<strong>{helpers.formatRecord(ts)}</strong>
				<Text tone="sub">{helpers.roundWinp(ts.winp)}</Text>
			</>
		),
	},
	{
		key: "diff",
		label: copy.frivolitiesTeamSeasons.columns.diff,
		cell: (ts) => <DiffCell ts={ts} />,
	},
	{
		key: "ovr",
		label: copy.frivolitiesTeamSeasons.columns.rating,
		tip: copy.frivolitiesTeamSeasons.columns.ratingTip,
		sortValue: (ts) => ts.ovr,
		cell: (ts) =>
			ts.ovr === undefined ? "" : rangeLabel({ lo: ts.ovr, hi: ts.ovr }),
	},
	...view.extraCols.map((col, i): Column<TeamSeason> => {
		const info = getCols([col.colName], {}, frivolitiesTeamSeasonsCols)[0]!;
		return {
			key: `extra${i}`,
			label: info.title,
			tip: info.desc,
			align: "left",
			cell: (ts) => extraText(ts, col),
		};
	}),
	{
		key: "playoffs",
		label: <VisuallyHidden>{copy.terms.playoffs.label}</VisuallyHidden>,
		cell: (ts) => (
			<TextLink href={helpers.leagueUrl(["playoffs", ts.season])}>
				{copy.terms.playoffs.label}
			</TextLink>
		),
	},
];

const PAGE_SIZE = 50;

// Notable team seasons from the league's history, such as the best teams or the oldest champions
const FrivolitiesTeamSeasons = (view: SeasonsView) => {
	useTitleBar({
		title: view.title,
		customMenu: frivolitiesMenu,
		hideBar: true,
	});
	const { userTid } = useLocal(["userTid"]);
	const cols = columns(view);
	const { sort, rows } = useColumnSort(view.teamSeasons, cols, {
		key: INITIAL_SORT_KEY,
		dir: "asc",
	});
	const { shown, pager } = usePages(rows, PAGE_SIZE);
	return (
		<Page>
			<FrivolityHeader
				title={view.title}
				details={view.description ? [view.description] : undefined}
			/>
			<Panel
				title={copy.terms.seasons.label}
				meta={copy.frivolitiesTeamSeasons.panelMeta}
				flush
			>
				<Table
					columns={cols}
					rows={shown}
					sort={sort}
					rowKey={(ts) => ts.rank}
					isSubject={(ts) => ts.tid === userTid}
					empty={copy.frivolitiesTeamSeasons.none}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default FrivolitiesTeamSeasons;

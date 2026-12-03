import useTitleBar from "../../hooks/useTitleBar.tsx";
import { frivolitiesMenu } from "../../util/frivolities.ts";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { getCols } from "../../util/getCols.ts";
import { CountryFlag } from "../../components/CountryFlag.tsx";
import {
	Table,
	Page,
	Panel,
	usePages,
	useColumnSort,
	type Column,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { FrivolityHeader } from "../Frivolities/shared.tsx";
import { statusText } from "../Most/model.ts";
import {
	GROUP_LABELS,
	MOST_TYPES,
	PLURALS,
	TITLES,
	groupName,
	perPlayer,
	type Group,
	type GroupType,
	type GroupsView,
} from "./model.ts";

const PAGE = 50;

const groupColumn = (type: GroupType): Column<Group> => ({
	key: "group",
	label: GROUP_LABELS[type],
	align: "left",
	sortValue: (g) => g.name,
	ascendingFirst: true,
	cell: (g) => (
		<a
			href={helpers.leagueUrl([
				"frivolities",
				"most",
				MOST_TYPES[type],
				window.encodeURIComponent(g.name),
			])}
		>
			{type === "country" ? (
				<CountryFlag className="me-1" country={g.name} />
			) : null}
			{groupName(type, g)}
		</a>
	),
});

const BestCell = ({
	g,
	abbrevOf,
}: {
	g: Group;
	abbrevOf: (tid: number) => string | undefined;
}) => (
	<PlayerCell
		pid={g.p.pid}
		name={fullName(g.p)}
		sub={[g.p.bestPos, abbrevOf(g.p.legacyTid), statusText(g.p)]}
	/>
);

const columns = (
	type: GroupType,
	view: GroupsView,
	abbrevOf: (tid: number) => string | undefined,
): Column<Group>[] => {
	const stat = getCols([`stat:${view.displayStat}`])[0]!;
	return [
		groupColumn(type),
		{
			key: "players",
			label: copy.terms.players.label,
			sortValue: (g) => g.numPlayers,
			cell: (g) => g.numPlayers,
		},
		{
			key: "active",
			label: copy.colleges.columns.active,
			sortValue: (g) => g.numActivePlayers,
			cell: (g) => g.numActivePlayers,
		},
		...(type === "jerseyNumbers"
			? [
					{
						key: "retired",
						label: copy.colleges.columns.retired,
						tip: copy.colleges.columns.retiredTip,
						sortValue: (g: Group) => g.numRetired,
						cell: (g: Group) => g.numRetired,
					},
				]
			: []),
		{
			key: "hof",
			label: copy.players.shared.hallOfFame,
			sortValue: (g) => g.numHof,
			cell: (g) => g.numHof,
		},
		{
			key: "total",
			label: stat.title,
			tip: fill(copy.colleges.columns.totalTip, {
				desc: stat.desc ?? stat.title,
			}),
			sortValue: (g) => g.displayStat,
			cell: (g) => (
				<strong>{helpers.roundStat(g.displayStat, view.displayStat)}</strong>
			),
		},
		{
			key: "per",
			label: copy.colleges.columns.perPlayer,
			sortValue: (g) => perPlayer(g.displayStat, g.numPlayers),
			cell: (g) => perPlayer(g.displayStat, g.numPlayers).toFixed(1),
		},
		{
			key: "best",
			label: copy.colleges.columns.bestPlayer,
			align: "left",
			cell: (g) => <BestCell g={g} abbrevOf={abbrevOf} />,
		},
	];
};

// Groups of players, such as a college or a jersey number, ranked by what their players produced
export const genView = (type: GroupType) => {
	const Groups = (view: GroupsView) => {
		useTitleBar({
			title: copy.colleges.pageTitles[type],
			customMenu: frivolitiesMenu,
			hideBar: true,
		});
		const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
		const abbrevOf = (tid: number) => teamInfoCache[tid]?.abbrev;
		const cols = columns(type, view, abbrevOf);
		const { sort, rows } = useColumnSort(view.infos, cols, {
			key: "total",
			dir: "desc",
		});
		const { shown, pager } = usePages(rows, PAGE);
		return (
			<Page>
				<FrivolityHeader title={TITLES[type]} />
				<Panel
					title={fill(copy.colleges.panelTitle, {
						count: view.infos.length,
						plural: PLURALS[type],
					})}
					meta={copy.colleges.meta}
					flush
				>
					<Table
						columns={cols}
						rows={shown}
						rowKey={(g) => g.name}
						isSubject={(g) => g.p.statsTids.includes(userTid)}
						sort={sort}
						empty={copy.colleges.empty}
					/>
					{pager}
				</Panel>
			</Page>
		);
	};
	return Groups;
};

export default genView("college");

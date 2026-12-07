import { copy, fill } from "../../copy.ts";
import { getCols } from "../../util/getCols.ts";
import { ExplorerLayout, Panel, Table, usePages, useColumnSort } from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import { frivolityHeader } from "../Frivolities/shared.tsx";
import { columns } from "./columns.tsx";
import { PLURALS, TITLES, type GroupType, type GroupsView } from "./model.ts";

const PAGE = 50;

const rankedBy = (view: GroupsView) => {
	const stat = getCols([`stat:${view.displayStat}`])[0]!;
	return { label: copy.colleges.rankedBy, value: stat.title, tip: stat.desc };
};

// Groups of players, such as a college or a jersey number, ranked by what their players produced
export const genView = (type: GroupType) => {
	const Groups = (view: GroupsView) => {
		const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
		const abbrevOf = (tid: number) => teamInfoCache[tid]?.abbrev;
		const cols = columns(type, view, abbrevOf);
		const { sort, rows } = useColumnSort(
			view.infos,
			cols,
			{
				key: "total",
				dir: "desc",
			},
			"groups",
		);
		const { shown, pager } = usePages(rows, PAGE, "", "groups");
		return (
			<ExplorerLayout
				header={frivolityHeader({
					title: TITLES[type],
					meta: copy.colleges.descriptions[type],
					facts: [rankedBy(view)],
				})}
			>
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
			</ExplorerLayout>
		);
	};
	return Groups;
};

export default genView("college");

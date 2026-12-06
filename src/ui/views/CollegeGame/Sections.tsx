import { useState } from "react";
import { Panel, Segmented } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { CompareKey, CompareTable } from "./Compare.tsx";
import { SideBySide, categoryHasRows } from "./Tables.tsx";
import {
	BOX_TABS,
	TAB_GROUPS,
	categoryRows,
	groupRows,
	summaryRows,
	type BoxTab,
	type Game,
	type StatGroup,
} from "./model.ts";

const B = copy.college.box;

export const TeamComparison = ({ game }: { game: Game }) => (
	<Panel title={B.comparison} meta={<CompareKey game={game} />} span={7} flush>
		<CompareTable game={game} rows={summaryRows(game)} />
	</Panel>
);

const tabsOf = (game: Game) =>
	BOX_TABS.filter((tab) =>
		TAB_GROUPS[tab].some((category) => categoryHasRows(category, game)),
	).map((tab) => ({ id: tab, label: B.categories[tab] }));

// One category at a time for both teams, the rates that compare them first and each team's table after
export const CategoryBox = ({ game }: { game: Game }) => {
	const items = tabsOf(game);
	const [tab, setTab] = useState<BoxTab>(items[0]?.id ?? "passing");
	const categories = TAB_GROUPS[tab].filter((category) =>
		categoryHasRows(category, game),
	);
	return (
		<>
			<Panel
				title={fill(B.categoryComparison, { category: B.categories[tab] })}
				meta={<CompareKey game={game} />}
				span={12}
				flush
				actions={
					<Segmented
						items={items}
						value={tab}
						onChange={setTab}
						label={B.categories.label}
					/>
				}
			>
				<CompareTable game={game} rows={categoryRows(game, tab)} />
			</Panel>
			{categories.map((category) => (
				<SideBySide key={category} game={game} category={category} />
			))}
		</>
	);
};

const GROUPS: { id: StatGroup; label: string }[] = [
	{ id: "offense", label: B.groups.offense },
	{ id: "discipline", label: B.groups.discipline },
];

export const TeamStatistics = ({ game }: { game: Game }) => {
	const [group, setGroup] = useState<StatGroup>("offense");
	return (
		<Panel
			title={B.teamStatistics}
			meta={<CompareKey game={game} />}
			span={12}
			flush
			actions={
				<Segmented
					items={GROUPS}
					value={group}
					onChange={setGroup}
					label={B.groups.label}
				/>
			}
		>
			<CompareTable game={game} rows={groupRows(game, group)} />
		</Panel>
	);
};

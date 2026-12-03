import { useState } from "react";
import { Panel, Segmented, Stack, Tabs, TeamMark } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { markOf } from "../College/model.ts";
import { MirrorBars, PairBars } from "./Compare.tsx";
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

const NameHead = ({ game }: { game: Game }) => (
	<>
		<span className="cg-away-ink">{game.away.name}</span>
		<span className="cg-home-ink">{game.home.name}</span>
	</>
);

export const TeamComparison = ({ game }: { game: Game }) => (
	<Panel title={B.comparison} span={7}>
		<MirrorBars
			rows={summaryRows(game)}
			label={B.comparison}
			head={<NameHead game={game} />}
		/>
	</Panel>
);

const tabsOf = (game: Game) =>
	BOX_TABS.filter((tab) =>
		TAB_GROUPS[tab].some((category) => categoryHasRows(category, game)),
	).map((tab) => ({ id: tab, label: B.categories[tab] }));

// One category at a time for both teams, then the rates that compare them
export const CategoryBox = ({ game }: { game: Game }) => {
	const items = tabsOf(game);
	const [tab, setTab] = useState<BoxTab>(items[0]?.id ?? "passing");
	const categories = TAB_GROUPS[tab].filter((category) =>
		categoryHasRows(category, game),
	);
	return (
		<Panel title={B.tabs.boxScore} span={12}>
			<Tabs
				items={items}
				value={tab}
				onChange={setTab}
				label={B.categories.label}
			/>
			<Stack gap="md">
				{categories.map((category) => (
					<SideBySide key={category} game={game} category={category} />
				))}
			</Stack>
			<PairBars
				rows={categoryRows(game, tab)}
				title={fill(B.categoryComparison, { category: B.categories[tab] })}
			/>
		</Panel>
	);
};

const GROUPS: { id: StatGroup; label: string }[] = [
	{ id: "offense", label: B.groups.offense },
	{ id: "discipline", label: B.groups.discipline },
];

const MarkHead = ({ game }: { game: Game }) => (
	<>
		<span className="cg-mark-name">
			<TeamMark team={markOf(game.away.abbrev)} size="sm" />
			{game.away.name}
		</span>
		<span className="cg-mark-name">
			{game.home.name}
			<TeamMark team={markOf(game.home.abbrev)} size="sm" />
		</span>
	</>
);

export const TeamStatistics = ({ game }: { game: Game }) => {
	const [group, setGroup] = useState<StatGroup>("offense");
	return (
		<Panel
			title={B.teamStatistics}
			span={12}
			actions={
				<Segmented
					items={GROUPS}
					value={group}
					onChange={setGroup}
					label={B.groups.label}
				/>
			}
		>
			<div className="cg-team-stats">
				<MirrorBars
					rows={groupRows(game, group)}
					label={B.teamStatistics}
					head={<MarkHead game={game} />}
				/>
			</div>
		</Panel>
	);
};

import type { ReactNode } from "react";
import type { View } from "@fne/contract";
import {
	EmptyState,
	OverviewLayout,
	Panel,
	Select,
	Tabs,
	type LayoutHeader,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { overviewParts } from "./Overview.tsx";
import { postseasonParts } from "./Postseason.tsx";
import { rankingsParts } from "./Rankings.tsx";
import { ScoresTab } from "./Scores.tsx";
import { StandingsTab } from "./Standings.tsx";
import { TAB_ITEMS, headerFacts, type Ready, type Tab } from "./model.ts";

const text = copy.college.league;
const common = copy.college.common;

const goTo = (season: number, tab: Tab) =>
	realtimeUpdate([], helpers.leagueUrl(["college", season, tab]));

const NO_SEASON = "";

const SeasonPicker = ({
	seasons,
	value,
	tab,
}: {
	seasons: number[];
	value: number | undefined;
	tab: Tab;
}) => (
	<Select
		aria-label={copy.terms.season.label}
		value={value ?? NO_SEASON}
		onChange={(e) => void goTo(Number(e.target.value), tab)}
	>
		{value === undefined ? (
			<option value={NO_SEASON} disabled>
				{copy.terms.season.label}
			</option>
		) : null}
		{seasons.map((season) => (
			<option key={season} value={season}>
				{season}
			</option>
		))}
	</Select>
);

type Parts = {
	figures?: ReactNode;
	lead?: ReactNode;
	main?: ReactNode;
	side?: ReactNode;
	rows?: ReactNode;
};

const partsOf = (view: Ready): Parts => {
	const { body } = view;
	switch (body.tab) {
		case "overview":
			return overviewParts(view, body);
		case "scores":
			return { main: <ScoresTab key={view.season} view={view} body={body} /> };
		case "standings":
			return { rows: <StandingsTab body={body} /> };
		case "rankings":
			return rankingsParts(view, body);
		case "postseason":
			return postseasonParts(body, view.season);
	}
};

const readyHeader = (view: Ready): LayoutHeader => ({
	title: text.title,
	facts: headerFacts(view),
	actions: (
		<SeasonPicker
			seasons={view.seasons}
			value={view.season}
			tab={view.body.tab}
		/>
	),
	tabs: (
		<Tabs
			label={text.sectionsLabel}
			items={TAB_ITEMS}
			value={view.body.tab}
			onChange={(tab) => void goTo(view.season, tab)}
		/>
	),
});

type Building = Extract<View<"college">, { building: true }>;

const buildingText = (progress: Building["progress"]) =>
	progress ? fill(common.buildingProgress, progress) : common.building;

const notice = (message: string): Parts => ({
	main: (
		<Panel>
			<EmptyState>{message}</EmptyState>
		</Panel>
	),
});

const waitingParts = (props: Building): Parts =>
	notice(
		props.known
			? buildingText(props.progress)
			: fill(text.noSeason, { season: props.season }),
	);

type Frame = { header: LayoutHeader; parts: Parts };

const frameOf = (props: View<"college">): Frame => {
	if (!props.enabled) {
		return { header: { title: text.title }, parts: notice(common.off) };
	}
	if (props.building) {
		const { seasons, season, known } = props;
		const picker = (
			<SeasonPicker
				seasons={seasons}
				value={known ? season : undefined}
				tab="overview"
			/>
		);
		return {
			header: { title: text.title, actions: picker },
			parts: waitingParts(props),
		};
	}
	return { header: readyHeader(props), parts: partsOf(props) };
};

// One overview whose tabs open the lists: the overview tab fills the layout's figures and panels, and the other tabs use the same header, tabs and rows for their tables
const College = (props: View<"college">) => {
	const { header, parts } = frameOf(props);
	const { rows, ...slots } = parts;
	return (
		<OverviewLayout header={header} {...slots}>
			{rows}
		</OverviewLayout>
	);
};

export default College;

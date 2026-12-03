import type { View } from "@fne/contract";
import {
	EmptyState,
	Grid,
	Page,
	PageHeader,
	Panel,
	Select,
	Tabs,
} from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { OverviewTab } from "./Overview.tsx";
import { PostseasonTab } from "./Postseason.tsx";
import { RankingsTab } from "./Rankings.tsx";
import { ScoresTab } from "./Scores.tsx";
import { StandingsTab } from "./Standings.tsx";
import { TAB_ITEMS, headerFacts, type Ready, type Tab } from "./model.ts";

const text = copy.college.league;
const common = copy.college.common;
const TITLE = text.title;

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

const Notice = ({
	picker,
	children,
}: {
	picker?: { seasons: number[]; value: number | undefined };
	children: string;
}) => (
	<Page>
		<PageHeader
			title={TITLE}
			actions={picker ? <SeasonPicker {...picker} tab="overview" /> : undefined}
		/>
		<Grid>
			<Panel span={12}>
				<EmptyState>{children}</EmptyState>
			</Panel>
		</Grid>
	</Page>
);

const TabBody = ({ view }: { view: Ready }) => {
	const { body } = view;
	switch (body.tab) {
		case "overview":
			return <OverviewTab view={view} body={body} />;
		case "scores":
			return <ScoresTab key={view.season} view={view} body={body} />;
		case "standings":
			return <StandingsTab body={body} />;
		case "rankings":
			return <RankingsTab view={view} body={body} />;
		case "postseason":
			return <PostseasonTab body={body} season={view.season} />;
	}
};

const CollegeBody = ({ view }: { view: Ready }) => (
	<Page>
		<PageHeader
			title={TITLE}
			facts={headerFacts(view)}
			actions={
				<SeasonPicker
					seasons={view.seasons}
					value={view.season}
					tab={view.body.tab}
				/>
			}
		/>
		<Tabs
			label={text.sectionsLabel}
			items={TAB_ITEMS}
			value={view.body.tab}
			onChange={(tab) => void goTo(view.season, tab)}
		/>
		<TabBody view={view} />
	</Page>
);

type Building = Extract<View<"college">, { building: true }>;

const buildingText = (progress: Building["progress"]) =>
	progress ? fill(common.buildingProgress, progress) : common.building;

const College = (props: View<"college">) => {
	useTitleBar({ title: text.navTitle, hideBar: true });
	if (!props.enabled) {
		return <Notice>{common.off}</Notice>;
	}
	if (props.building) {
		const { season, seasons, known } = props;
		return (
			<Notice picker={{ seasons, value: known ? season : undefined }}>
				{known ? buildingText(props.progress) : fill(text.noSeason, { season })}
			</Notice>
		);
	}
	return <CollegeBody view={props} />;
};

export default College;

import { copy } from "../../copy.ts";
import { useLayoutEffect, useRef, useState } from "react";
import {
	EmptyState,
	Grid,
	GridColumn,
	Page,
	Panel,
	Tabs,
	TextLink,
} from "@fne/ui";
import type { FootballProfile, ProfileStatus } from "@fne/football";
import type { View } from "@fne/contract";
import { SeasonTable } from "./SeasonTable.tsx";
import { PLAYER } from "../../../common/constants.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { teamAccentVars } from "@fne/ui";
import { CollegeBlock } from "./College.tsx";
import { RosterFit } from "./Fit.tsx";
import { Header } from "./Header.tsx";
import {
	AvailabilityBlock,
	hasInjuryHistory,
	ContractTerms,
	Development,
	DevelopmentTable,
} from "./History.tsx";
import {
	GameLog,
	GamesBlock,
	hasGameValues,
	KickBlock,
	LeadBlock,
	MarketBlock,
	SeasonBlock,
} from "./Performance.tsx";
import { Confidence, ScoutingProfile } from "./Scouting.tsx";
import { ScoutingWorkspace } from "./Workspace.tsx";
import { AwardsBlock, InjuriesBlock, TimelineBlock } from "./Record.tsx";
import { ContractLedger } from "./ContractLedger.tsx";

const TABS = [
	["overview", copy.player.tabs.overview],
	["scouting", copy.player.tabs.scouting],
	["performance", copy.player.tabs.performance],
	["development", copy.player.tabs.development],
	["contract", copy.player.tabs.contract],
	["games", copy.player.tabs.games],
	["history", copy.player.tabs.history],
] as const;

type TabKey = (typeof TABS)[number][0];

// A prospect has played no games and signed nothing, so only the tabs his scouting can fill appear
const PROSPECT_TABS = new Set<TabKey>(["overview", "scouting", "development"]);

const tabsFor = (status: ProfileStatus) =>
	TABS.filter(([id]) => status !== "prospect" || PROSPECT_TABS.has(id)).map(
		([id, label]) => ({ id, label }),
	);

const DEV_HEIGHT = 240;
const DEV_HEIGHT_LARGE = 260;

type Props = Pick<
	View<"player">,
	| "player"
	| "teamColors"
	| "teamJersey"
	| "teamName"
	| "teamURL"
	| "franchise"
	| "willingToSign"
	| "scoutingReport"
	| "events"
	| "feats"
> & {
	profile: FootballProfile;
};

type TabProps = { props: Props; name: string; abbrev: string | undefined };

const SectionTabs = ({
	items,
	tab,
	setTab,
}: {
	items: { id: TabKey; label: string }[];
	tab: TabKey;
	setTab: (tab: TabKey) => void;
}) => (
	<Tabs
		label={copy.player.tabs.label}
		items={items}
		value={tab}
		onChange={setTab}
	/>
);

const PerformanceCharts = ({ props: { profile }, name, abbrev }: TabProps) => {
	const perf = profile.performance;
	if (!perf) {
		return null;
	}
	const games = hasGameValues(perf.games) ? perf.games : undefined;
	return (
		<>
			{perf.lead ? (
				<LeadBlock
					lead={perf.lead}
					name={name}
					abbrev={abbrev}
					span={games ? 7 : 12}
					season={perf.season}
				/>
			) : null}
			{games ? <GamesBlock games={games} span={perf.lead ? 5 : 12} /> : null}
			{perf.kicks ? <KickBlock kicks={perf.kicks} /> : null}
		</>
	);
};

const Career = ({ profile }: { profile: FootballProfile }) =>
	profile.career ? (
		<Panel title={copy.terms.career.label} span={12}>
			<SeasonTable table={profile.career} />
		</Panel>
	) : null;

const heightOf = (el: Element | null | undefined) =>
	el?.getBoundingClientRect().height ?? 0;

const pixels = (value: string) => Number.parseFloat(value) || 0;

// Summed from its parts, because the grid stretches a panel to its row and the stretched height says nothing about the content
const naturalHeight = (panel: Element) => {
	const style = getComputedStyle(panel);
	const parts = [...panel.children];
	return (
		pixels(style.paddingTop) +
		pixels(style.paddingBottom) +
		parts.reduce((sum, part) => sum + heightOf(part), 0) +
		pixels(style.rowGap) * Math.max(0, parts.length - 1)
	);
};

// Grades and depth chart both grow with the position, so confidence stays under the depth chart only when that leaves the two columns closer in height
const confidenceFitsBeside = (grid: HTMLElement) => {
	const [grades, column] = grid.children;
	const [fit, confidence] = column?.children ?? [];
	if (!grades || !column || !fit || !confidence) {
		return true;
	}
	const sideBySide =
		grades.getBoundingClientRect().top === column.getBoundingClientRect().top;
	const gap = pixels(getComputedStyle(column).rowGap);
	const g = naturalHeight(grades);
	const d = heightOf(fit);
	const c = heightOf(confidence);
	return !sideBySide || Math.abs(g - d - gap - c) <= Math.abs(g - d);
};

// Measured before paint, so the page never shows the first arrangement
export const useConfidenceBeside = () => {
	const gridRef = useRef<HTMLDivElement>(null);
	const [beside, setBeside] = useState(true);
	useLayoutEffect(() => {
		if (gridRef.current) {
			setBeside(confidenceFitsBeside(gridRef.current));
		}
	}, []);
	return { gridRef, beside };
};

// A prospect has no Performance tab, so his college seasons, the only games he has played, sit on his overview
const College = ({ profile }: { profile: FootballProfile }) =>
	profile.college ? <CollegeBlock college={profile.college} /> : null;

// Each estimate appears once: the header holds ability and projection, the grades hold the attributes
const Overview = ({ props: { profile } }: TabProps) => {
	const { gridRef, beside } = useConfidenceBeside();
	return (
		<Grid ref={gridRef}>
			<ScoutingProfile
				title={copy.player.scouting.attributeGrades}
				groups={profile.ratingGroups}
				span={7}
			/>
			<GridColumn span={5}>
				{profile.fit ? <RosterFit profile={profile} fit={profile.fit} /> : null}
				{beside ? <Confidence profile={profile} /> : null}
			</GridColumn>
			{profile.performance ? (
				<SeasonBlock performance={profile.performance} pos={profile.pos} />
			) : null}
			{profile.status === "prospect" ? <College profile={profile} /> : null}
			<Development
				profile={profile}
				height={DEV_HEIGHT}
				span={beside ? 12 : 7}
			/>
			{beside ? null : <Confidence profile={profile} span={5} />}
		</Grid>
	);
};

const NoGames = ({ title }: { title: string }) => (
	<Panel title={title} span={12}>
		<EmptyState>{copy.player.performance.noGames}</EmptyState>
	</Panel>
);

// Comparing is about what a player produced, so the link opens the season he is being judged on
const CompareLink = ({ player }: { player: Props["player"] }) => {
	const { season } = useLocal(["season"]);
	const key = player.tid === PLAYER.RETIRED ? "career" : season;
	return (
		<TextLink
			href={helpers.leagueUrl(["compare_players", `${player.pid}-${key}-r`])}
		>
			{copy.player.header.compare}
		</TextLink>
	);
};

const PerformanceTab = (tab: TabProps) => {
	const { profile } = tab.props;
	if (!profile.performance && !profile.advanced && !profile.career) {
		return (
			<Grid>
				<NoGames title={copy.player.tabs.performance} />
				<College profile={profile} />
			</Grid>
		);
	}
	return (
		<Grid>
			{profile.performance ? (
				<SeasonBlock
					performance={profile.performance}
					pos={profile.pos}
					actions={<CompareLink player={tab.props.player} />}
				/>
			) : null}
			<PerformanceCharts {...tab} />
			{profile.advanced ? (
				<Panel title={copy.player.performance.advancedStats} span={12}>
					<SeasonTable table={profile.advanced} />
				</Panel>
			) : null}
			<Career profile={profile} />
			<College profile={profile} />
		</Grid>
	);
};

// Two columns that end level, so a short block never leaves a hole beside a tall one
const ContractTab = ({ props: { profile }, name, abbrev }: TabProps) => {
	const market = profile.performance?.market;
	return (
		<Grid>
			<GridColumn span={7}>
				<ContractLedger profile={profile} name={name} />
				{market ? (
					<MarketBlock market={market} name={name} abbrev={abbrev} />
				) : null}
			</GridColumn>
			<GridColumn span={5}>
				<ContractTerms profile={profile} />
				{profile.fit ? <RosterFit profile={profile} fit={profile.fit} /> : null}
				{hasInjuryHistory(profile) ? (
					<AvailabilityBlock profile={profile} />
				) : null}
			</GridColumn>
		</Grid>
	);
};

const ScoutingTab = ({ props }: TabProps) => (
	<ScoutingWorkspace
		profile={props.profile}
		summary={props.scoutingReport}
		pid={props.player.pid}
	/>
);

const HistoryTab = ({ props }: TabProps) => (
	<Grid>
		<AwardsBlock awards={props.player.awards} span={4} />
		<InjuriesBlock injuries={props.player.injuries} span={8} />
		<TimelineBlock
			title={copy.terms.transactions.label}
			entries={props.events}
			empty={copy.player.history.noTransactions}
			span={7}
		/>
		<TimelineBlock
			title={copy.player.history.feats}
			entries={props.feats}
			empty={copy.player.history.noFeats}
			span={5}
		/>
	</Grid>
);

const TabBody = ({ tab, ...rest }: TabProps & { tab: TabKey }) => {
	const { profile } = rest.props;
	switch (tab) {
		case "scouting":
			return <ScoutingTab {...rest} />;
		case "performance":
			return <PerformanceTab {...rest} />;
		case "development":
			return (
				<>
					<Grid>
						<Development profile={profile} height={DEV_HEIGHT_LARGE} span={8} />
						<DevelopmentTable rows={profile.development} />
					</Grid>
				</>
			);
		case "history":
			return <HistoryTab {...rest} />;
		case "contract":
			return <ContractTab {...rest} />;
		case "games":
			return (
				<Grid>
					{profile.performance?.games ? (
						<GameLog games={profile.performance.games} />
					) : (
						<NoGames title={copy.player.tabs.games} />
					)}
				</Grid>
			);
		default:
			return <Overview key={rest.props.player.pid} {...rest} />;
	}
};

export const PlayerProfile = (props: Props) => {
	const [chosen, setTab] = useState<TabKey>("overview");
	const items = tabsFor(props.profile.status);
	const tab = items.some((item) => item.id === chosen) ? chosen : "overview";
	const style = teamAccentVars(props.teamColors);
	const name = props.player.name;
	return (
		<Page accent={style}>
			<Header
				{...props}
				tabs={<SectionTabs items={items} tab={tab} setTab={setTab} />}
			/>
			<TabBody
				tab={tab}
				props={props}
				name={name}
				abbrev={props.profile.fit?.abbrev}
			/>
		</Page>
	);
};

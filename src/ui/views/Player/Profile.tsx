import { copy } from "../../copy.ts";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { EmptyState, Panel, Tabs, TextLink, useViewState } from "@fne/ui";
import type { FootballProfile, ProfileStatus } from "@fne/football";
import type { View } from "@fne/contract";
import { SeasonTable } from "./SeasonTable.tsx";
import { PLAYER } from "../../../common/constants.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { teamAccentVars } from "@fne/ui";
import { CollegeBlock } from "./College.tsx";
import { RosterFit } from "./Fit.tsx";
import { playerIdentity } from "./Header.tsx";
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
import { scoutingPanels } from "./Workspace.tsx";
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

export type Props = Pick<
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

type Body = { side?: ReactNode; main: ReactNode };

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

// Where he fits and how sure the scouts are come first, in the narrow column, because they frame the grades beside them
const overviewBody = ({ props: { profile } }: TabProps): Body => ({
	side: (
		<>
			{profile.fit ? <RosterFit profile={profile} fit={profile.fit} /> : null}
			<Confidence profile={profile} />
		</>
	),
	main: (
		<>
			<ScoutingProfile
				title={copy.player.scouting.attributeGrades}
				groups={profile.ratingGroups}
				span={12}
			/>
			{profile.performance ? (
				<SeasonBlock performance={profile.performance} pos={profile.pos} />
			) : null}
			{profile.status === "prospect" ? <College profile={profile} /> : null}
			<Development profile={profile} height={DEV_HEIGHT} />
		</>
	),
});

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

const performanceBody = (tab: TabProps): Body => {
	const { profile } = tab.props;
	if (!profile.performance && !profile.advanced && !profile.career) {
		return {
			main: (
				<>
					<NoGames title={copy.player.tabs.performance} />
					<College profile={profile} />
				</>
			),
		};
	}
	const perf = profile.performance;
	const games = perf && hasGameValues(perf.games) ? perf.games : undefined;
	return {
		side: games ? <GamesBlock games={games} span={12} /> : undefined,
		main: (
			<>
				{perf ? (
					<SeasonBlock
						performance={perf}
						pos={profile.pos}
						actions={<CompareLink player={tab.props.player} />}
					/>
				) : null}
				{perf?.lead ? (
					<LeadBlock
						lead={perf.lead}
						name={tab.name}
						abbrev={tab.abbrev}
						span={12}
						season={perf.season}
					/>
				) : null}
				{perf?.kicks ? <KickBlock kicks={perf.kicks} /> : null}
				{profile.advanced ? (
					<Panel title={copy.player.performance.advancedStats} span={12}>
						<SeasonTable table={profile.advanced} />
					</Panel>
				) : null}
				<Career profile={profile} />
				<College profile={profile} />
			</>
		),
	};
};

// The contract and where he fits are who he is to the cap, so they stand beside the ledger and the market that explain them
const contractBody = ({ props: { profile }, name, abbrev }: TabProps): Body => {
	const market = profile.performance?.market;
	return {
		side: (
			<>
				<ContractTerms profile={profile} />
				{profile.fit ? <RosterFit profile={profile} fit={profile.fit} /> : null}
				{hasInjuryHistory(profile) ? (
					<AvailabilityBlock profile={profile} />
				) : null}
			</>
		),
		main: (
			<>
				<ContractLedger profile={profile} name={name} />
				{market ? (
					<MarketBlock market={market} name={name} abbrev={abbrev} />
				) : null}
			</>
		),
	};
};

// The evaluation first, then what the department can do about it: the attributes with their ranges against the starter, the uncertainty they carry, and the request that narrows them
const scoutingBody = ({ props }: TabProps): Body => ({
	...scoutingPanels({
		profile: props.profile,
		summary: props.scoutingReport,
		pid: props.player.pid,
	}),
});

const historyBody = ({ props }: TabProps): Body => ({
	side: (
		<>
			<AwardsBlock awards={props.player.awards} span={12} />
			<TimelineBlock
				title={copy.player.history.feats}
				entries={props.feats}
				empty={copy.player.history.noFeats}
				span={12}
			/>
		</>
	),
	main: (
		<>
			<InjuriesBlock injuries={props.player.injuries} span={12} />
			<TimelineBlock
				title={copy.terms.transactions.label}
				entries={props.events}
				empty={copy.player.history.noTransactions}
				span={12}
			/>
		</>
	),
});

const developmentBody = ({ props: { profile } }: TabProps): Body => ({
	side: <DevelopmentTable rows={profile.development} />,
	main: <Development profile={profile} height={DEV_HEIGHT_LARGE} />,
});

const gamesBody = ({ props: { profile } }: TabProps): Body => ({
	main: profile.performance?.games ? (
		<GameLog games={profile.performance.games} />
	) : (
		<NoGames title={copy.player.tabs.games} />
	),
});

const BODIES: Record<TabKey, (tab: TabProps) => Body> = {
	overview: overviewBody,
	scouting: scoutingBody,
	performance: performanceBody,
	development: developmentBody,
	contract: contractBody,
	games: gamesBody,
	history: historyBody,
};

// What the profile layout draws for one player on the tab he is on, so the screen itself holds only the layout
export const usePlayerPage = (props: Props) => {
	const [chosen, setTab] = useViewState<TabKey>("tab", "overview");
	const items = tabsFor(props.profile.status);
	const tab = items.some((item) => item.id === chosen) ? chosen : "overview";
	const body = BODIES[tab]({
		props,
		name: props.player.name,
		abbrev: props.profile.fit?.abbrev,
	});
	return {
		identity: playerIdentity(
			props,
			<SectionTabs items={items} tab={tab} setTab={setTab} />,
		),
		accent: teamAccentVars(props.teamColors),
		...body,
	};
};

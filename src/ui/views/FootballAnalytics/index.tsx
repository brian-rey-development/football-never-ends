import { Fragment, type ReactNode } from "react";
import { signed } from "@fne/kernel";
import {
	ANALYTICS_TABS,
	BOX_SCORE_TABS,
	type AnalyticsTab,
	type FootballAnalytics as Data,
} from "@fne/football";
import type { View } from "@fne/contract";
import {
	AnalyticsLayout,
	EmptyState,
	Panel,
	Tabs,
	TeamMark,
	teamAccentVars,
	type LayoutHeader,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { teamUrl } from "./format.ts";
import type { Frame } from "./parts.ts";
import { CompareTab } from "./CompareTab.tsx";
import { GamesTab } from "./GamesTab.tsx";
import { LeagueTab } from "./LeagueTab.tsx";
import { PlayersTab } from "./PlayersTab.tsx";
import { TeamTab } from "./TeamTab.tsx";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.footballAnalytics;

const TAB_LABEL: Record<AnalyticsTab, string> = {
	team: copy.terms.team.label,
	league: TEXT.tabs.league,
	players: copy.terms.players.label,
	compare: TEXT.tabs.compare,
	games: copy.terms.games.label,
};

type Body = (data: Data, frame: Frame) => ReactNode;

const TAB_BODY: Record<AnalyticsTab, Body> = {
	team: (data, frame) =>
		data.teamTab ? (
			<TeamTab data={data} tab={data.teamTab} frame={frame} />
		) : null,
	league: (data, frame) =>
		data.league ? (
			<LeagueTab data={data} tab={data.league} frame={frame} />
		) : null,
	players: (data, frame) =>
		data.players ? (
			<PlayersTab data={data} tab={data.players} frame={frame} />
		) : null,
	compare: (data, frame) =>
		data.compare ? (
			<CompareTab data={data} tab={data.compare} frame={frame} />
		) : null,
	games: (data, frame) =>
		data.games ? <GamesTab data={data} tab={data.games} frame={frame} /> : null,
};

const notPlayed = (frame: Frame) =>
	frame({
		chart: (
			<Panel>
				<EmptyState>{TEXT.notPlayed}</EmptyState>
			</Panel>
		),
	});

const tabsOf = (data: Data) =>
	(data.tracked ? ANALYTICS_TABS : BOX_SCORE_TABS).map((id) => ({
		id,
		label: TAB_LABEL[id],
	}));

const go = (url: string) => void realtimeUpdate([], url);

const Selectors = ({ data }: { data: Data }) => (
	<>
		<TeamSelect
			value={data.team.tid}
			onChange={(_tid, slug) =>
				go(helpers.leagueUrl(["analytics", data.tab, slug, data.season]))
			}
		/>
		<SeasonSelect
			value={data.season}
			onChange={(season) => go(teamUrl(data.tab, data.team, season))}
		/>
	</>
);

const facts = ({ header }: Data) => [
	{ label: copy.terms.record.label, value: header.record },
	{ label: TEXT.games.control.oneScore, value: header.oneScore },
	{
		label: copy.terms.pointDifferential.label,
		value: signed(header.pointDiff, 0),
	},
];

const useHeader = (data: Data): LayoutHeader => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[data.team.tid];
	return {
		title: TEXT.title,
		context: fill(TEXT.context, {
			team: `${data.team.region} ${data.team.name}`,
			season: data.season,
		}),
		media: (
			<TeamMark
				team={{
					abbrev: data.team.abbrev,
					imgURL: info?.imgURL,
					imgURLSmall: info?.imgURLSmall,
					color: data.team.colors?.[0],
				}}
				size="lg"
			/>
		),
		facts: facts(data),
		accent: teamAccentVars(data.team.colors ?? info?.colors ?? []),
		actions: <Selectors data={data} />,
		tabs: data.played ? (
			<Tabs
				label={TEXT.viewsLabel}
				items={tabsOf(data)}
				value={data.tab}
				onChange={(tab) => go(teamUrl(tab, data.team, data.season))}
			/>
		) : null,
	};
};

// Every tab reads the same way: the team and season first, the controls that pick the measure, one chart across the page, then the table of the same numbers
const FootballAnalytics = (data: View<"footballAnalytics">) => {
	const header = useHeader(data);
	const frame: Frame = ({ controls, chart, body }) => (
		<AnalyticsLayout header={header} controls={controls} chart={chart}>
			{body}
		</AnalyticsLayout>
	);
	return (
		<Fragment
			key={[data.tab, data.team.tid, data.season, data.detail].join("/")}
		>
			{(data.played ? TAB_BODY[data.tab](data, frame) : null) ??
				notPlayed(frame)}
		</Fragment>
	);
};

export default FootballAnalytics;

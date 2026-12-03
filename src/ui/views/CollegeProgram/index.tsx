import type { View } from "@fne/contract";
import {
	EntityHeader,
	Grid,
	Page,
	StatGrid,
	Tabs,
	TeamMark,
	recordText,
	type DetailPair,
	type EntityBrand,
	type Option,
	type StatItem,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { OverviewTab } from "./Overview.tsx";
import { markOf, NoProgram, Notice, programUrl, Stars } from "./parts.tsx";
import { RosterTab } from "./Roster.tsx";
import { ScheduleTab } from "./Schedule.tsx";

type Ready = Extract<View<"collegeProgram">, { building: false }>;
type Page = NonNullable<Ready["page"]>;
type Tab = Ready["tab"];

const PROGRAM = copy.college.program;
const TABS: Option<Tab>[] = [
	{ id: "overview", label: PROGRAM.tabs.overview },
	{ id: "roster", label: PROGRAM.tabs.roster },
	{ id: "schedule", label: PROGRAM.tabs.schedule },
];
const NO_FIGURE = "–";

const figureText = (value: number | undefined, digits: number) =>
	value === undefined ? NO_FIGURE : value.toFixed(digits);

const POINT_DIGITS = 1;
const YARD_DIGITS = 0;

const PAIRS = PROGRAM.header.pairs;

const rankPair = ({ rank, finalRank }: Page["header"]): DetailPair[] =>
	rank === undefined
		? []
		: [
				{
					label: finalRank ? PAIRS.finalRanking : PAIRS.ranking,
					value: fill(PROGRAM.header.rankValue, { rank }),
				},
			];

const titlesPair = (header: Page["header"]): DetailPair[] => {
	const titles = [
		...(header.nationalChampion ? [PROGRAM.header.nationalChampion] : []),
		...(header.conferenceChampion ? [PROGRAM.header.conferenceChampion] : []),
	];
	return titles.length === 0
		? []
		: [{ label: PAIRS.titles, value: titles.join(", ") }];
};

const standingPairs = ({ header }: Page): DetailPair[] => [
	{ label: PAIRS.record, value: recordText(header.won, header.lost) },
	...rankPair(header),
	...(header.seed === undefined
		? []
		: [{ label: PAIRS.seed, value: header.seed }]),
	...titlesPair(header),
];

const staffPairs = ({ header }: Page): DetailPair[] => [
	{
		label: PAIRS.coach,
		value: fill(PROGRAM.header.coachSince, {
			name: header.coach,
			year: header.coachSince,
		}),
	},
	...(header.coachWon + header.coachLost === 0
		? []
		: [
				{
					label: PAIRS.coachRecord,
					value: recordText(header.coachWon, header.coachLost),
				},
			]),
	...(header.scheme === ""
		? []
		: [{ label: PAIRS.offense, value: header.scheme }]),
];

const brandOf = ({ abbrev, jersey }: Page["header"]): EntityBrand | undefined =>
	jersey ? { colors: jersey, watermark: abbrev } : undefined;

const titlesText = (count: number) =>
	fill(PROGRAM.tiles.conferenceTitles[count === 1 ? "one" : "many"], {
		count,
	});

// A program with no drafted player on record yet, as in a league's first college seasons, has no figure to show, and an empty tile explains nothing
const draftPicksTile = ({ draftPicks }: Page["tiles"]): StatItem[] =>
	draftPicks
		? [
				{
					label: PROGRAM.tiles.draftPicks,
					value: draftPicks.total,
					note: fill(PROGRAM.tiles.firstRound, {
						count: draftPicks.firstRound,
					}),
				},
			]
		: [];

const tilesOf = ({ header, tiles }: Page, season: number): StatItem[] => [
	{
		label: fill(PROGRAM.tiles.record, { season }),
		value: recordText(tiles.won, tiles.lost),
		note: fill(PROGRAM.tiles.conferenceRecord, {
			record: recordText(tiles.confWon, tiles.confLost),
			conference: header.conference,
		}),
	},
	{
		label: fill(PROGRAM.tiles.points, { season }),
		value: figureText(tiles.pointsFor, POINT_DIGITS),
		note: fill(PROGRAM.tiles.pointsAllowed, {
			points: figureText(tiles.pointsAgainst, POINT_DIGITS),
		}),
	},
	{
		label: fill(PROGRAM.tiles.yards, { season }),
		value: figureText(tiles.yardsFor, YARD_DIGITS),
		note: fill(PROGRAM.tiles.yardsAllowed, {
			yards: figureText(tiles.yardsAgainst, YARD_DIGITS),
		}),
	},
	{
		...PROGRAM.tiles.prestige,
		value: <Stars count={tiles.prestigeStars} />,
		note: fill(PROGRAM.tiles.prestigeRank, {
			rank: tiles.prestigeRank,
			programs: tiles.programs,
		}),
	},
	{
		label: PROGRAM.tiles.nationalTitles,
		value: tiles.nationalTitles,
		note: titlesText(tiles.conferenceTitles),
	},
	...draftPicksTile(tiles),
];

const goTo = (abbrev: string, tab: Tab) =>
	realtimeUpdate([], programUrl(abbrev, tab));

const ProgramHeader = ({
	page,
	season,
	tab,
}: {
	page: Page;
	season: number;
	tab: Tab;
}) => {
	const { header } = page;
	return (
		<EntityHeader
			brand={brandOf(header)}
			media={<TeamMark team={markOf(header.abbrev)} size="hero" />}
			context={`${header.conference} ${header.division}`}
			title={`${header.name} ${header.nickname}`.trim()}
			facts={[standingPairs(page), staffPairs(page)]}
			summary={<StatGrid items={tilesOf(page, season)} />}
			tabs={
				<Tabs
					label={PROGRAM.tabsLabel}
					items={TABS}
					value={tab}
					onChange={(next) => void goTo(header.abbrev, next)}
				/>
			}
		/>
	);
};

const TabBody = ({
	page,
	season,
	tab,
}: {
	page: Page;
	season: number;
	tab: Tab;
}) => {
	if (tab === "roster") {
		return <RosterTab roster={page.roster} />;
	}
	if (tab === "schedule") {
		return (
			<ScheduleTab
				schedule={page.schedule}
				season={season}
				kept={page.resultsKept}
			/>
		);
	}
	return <OverviewTab page={page} season={season} />;
};

const ProgramBody = ({
	page,
	season,
	tab,
}: {
	page: Page;
	season: number;
	tab: Tab;
}) => (
	<Page
		accent={teamAccentVars(
			[markOf(page.header.abbrev).color].filter(
				(color): color is string => color !== undefined,
			),
		)}
	>
		<ProgramHeader page={page} season={season} tab={tab} />
		<Grid>
			<TabBody page={page} season={season} tab={tab} />
		</Grid>
	</Page>
);

const CollegeProgram = (props: View<"collegeProgram">) => {
	useTitleBar({ title: PROGRAM.titleBar, hideBar: true });
	if (!props.enabled) {
		return <Notice title={PROGRAM.notice.title}>{PROGRAM.notice.off}</Notice>;
	}
	if (props.building) {
		return (
			<Notice title={PROGRAM.notice.title}>{PROGRAM.notice.building}</Notice>
		);
	}
	return props.page ? (
		<ProgramBody page={props.page} season={props.season} tab={props.tab} />
	) : (
		<NoProgram />
	);
};

export default CollegeProgram;

import { signed } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { useState } from "react";
import { linear } from "@fne/ui";
import {
	Bracket,
	Button,
	Stack,
	EntityHeader,
	Frame,
	Grid,
	GridColumn,
	Key,
	KeyItem,
	Panel,
	Pregame,
	RefLine,
	Scoreboard,
	StatGrid,
	Tabs,
	TeamMark,
	XAxis,
	YGrid,
	rangeText,
	TeamLabel,
	type BracketSeries,
	type BracketTeam,
} from "@fne/ui";
import { SEASONS, TEAMS } from "./fixtures.ts";
import { money } from "../../components/domain/money.ts";
import { Workspaces } from "./Workspaces.tsx";

const HEADER = copy.designPatterns.header;

const PLAYER_TABS = [
	{ id: "overview", label: copy.designPatterns.tabs.overview },
	{ id: "stats", label: copy.terms.stats.label },
	{ id: "scouting", label: copy.designPatterns.tabs.scouting },
	{ id: "contract", label: copy.terms.contract.label },
] as const;

type PlayerTab = (typeof PLAYER_TABS)[number]["id"];

const PlayerHeader = () => {
	const [tab, setTab] = useState<PlayerTab>("overview");
	return (
		<EntityHeader
			media={<TeamMark team={TEAMS.atl!} size="xl" />}
			context={<a href="#atl">{HEADER.context}</a>}
			title={HEADER.name}
			facts={[
				[
					{ label: copy.terms.position.label, value: "Quarterback" },
					{ label: HEADER.archetype, value: "Field general" },
					{ label: copy.terms.jerseyNumber.label, value: "#12" },
					{ label: HEADER.experience, value: "5th season" },
				],
				[
					{ label: copy.terms.age.label, value: 27 },
					{ label: HEADER.size, value: "6'3\", 221 lbs" },
					{ label: HEADER.college, value: "Oregon" },
					{ label: copy.terms.drafted.label, value: "2022 round 1, pick 9" },
				],
			]}
			actions={
				<>
					<Button variant="quiet">{HEADER.watch}</Button>
					<Button>{HEADER.compare}</Button>
					<Button variant="primary">{HEADER.addToBlock}</Button>
				</>
			}
			summary={
				<StatGrid
					items={[
						{
							label: copy.terms.abilityRange.label,
							value: rangeText(70, 80),
							note: fill(HEADER.starterAverage, { value: 70 }),
						},
						{
							label: HEADER.projection,
							value: "Franchise starter",
							note: HEADER.potential,
						},
						{
							label: copy.terms.contract.label,
							value: money(31200),
							note: HEADER.perYear,
						},
						{
							label: copy.terms.status.label,
							value: "Healthy",
							note: HEADER.mood,
						},
					]}
				/>
			}
			tabs={
				<Tabs
					label={copy.designPatterns.tabs.label}
					items={[...PLAYER_TABS]}
					value={tab}
					onChange={setTab}
				/>
			}
		/>
	);
};

const Boards = () => (
	<Stack gap="sm">
		<Scoreboard
			game={{
				status: "final",
				detail: "Final",
				sides: [
					{ ...TEAMS.bos!, record: "6–5", score: 20 },
					{ ...TEAMS.atl!, record: "8–3", score: 27 },
				],
			}}
		/>
		<Scoreboard
			game={{
				status: "live",
				detail: "Q3 4:12",
				sides: [
					{ ...TEAMS.exp!, record: "2–9", score: 3 },
					{ ...TEAMS.bos!, record: "6–5", score: 10 },
				],
			}}
		/>
		<Scoreboard
			game={{
				status: "scheduled",
				detail: "Week 13",
				sides: [
					{ ...TEAMS.atl!, record: "8–3" },
					{ ...TEAMS.exp!, record: "2–9" },
				],
			}}
		/>
	</Stack>
);

const COLORS = [
	"#2f5d8a",
	"#8a2f3c",
	"#3c7a4b",
	"#7a4b9c",
	"#a06b1f",
	"#2f7a7a",
	"#5a5a5a",
	"#9c4b7a",
];
const CITIES = [
	"Atlanta",
	"Boston",
	"Chicago",
	"Denver",
	"El Paso",
	"Fresno",
	"Gary",
	"Houston",
];

const entrant = (
	seed: number,
	score?: number,
	outcome?: BracketTeam["outcome"],
): BracketTeam => {
	const region = CITIES[seed - 1]!;
	const abbrev = region.slice(0, 3).toUpperCase();
	return {
		key: seed,
		seed,
		name: region,
		short: abbrev,
		score,
		outcome,
		team: { abbrev, color: COLORS[seed - 1] },
		subject: seed === 3,
	};
};

const game = (
	key: string,
	[a, as]: [number, number],
	[b, bs]: [number, number],
): BracketSeries => ({
	key,
	teams: [
		entrant(a, as, as > bs ? "won" : "lost"),
		entrant(b, bs, bs > as ? "won" : "lost"),
	],
});

const BRACKET = copy.designPatterns.bracket;

// Eight teams, each half of the field running in from its own side, with the user's team (seed 3) highlighted and the champion under the final
const BracketPattern = () => (
	<Panel title={copy.terms.playoffs.label} meta={BRACKET.meta} span={12}>
		<Bracket
			label={BRACKET.label}
			sides={[BRACKET.east, BRACKET.west]}
			champion={
				<TeamLabel team={{ abbrev: "ATL", color: COLORS[0] }} name="Atlanta" />
			}
			rounds={[
				{
					key: "1",
					label: BRACKET.quarterfinals,
					series: [
						game("a", [1, 31], [8, 10]),
						game("b", [4, 20], [5, 23]),
						game("c", [2, 17], [7, 14]),
						game("d", [3, 27], [6, 24]),
					],
				},
				{
					key: "2",
					label: BRACKET.semifinals,
					series: [game("e", [1, 28], [5, 21]), game("f", [2, 13], [3, 20])],
				},
				{
					key: "3",
					label: BRACKET.final,
					series: [game("g", [1, 24], [3, 20])],
				},
			]}
		/>
	</Panel>
);

const CHART_HEIGHT = 220;
const EPA_DOMAIN = [-0.1, 0.3] as const;
const LEAGUE_AVERAGE = 0.05;
const CHART_INSET = 16;

const CHART = copy.designPatterns.chart;

const ChartPattern = () => (
	<Panel title={CHART.title} meta={CHART.meta} span={6}>
		<Frame height={CHART_HEIGHT} label={CHART.label}>
			{({ inner }) => {
				const x = linear(
					[2022, 2026],
					[CHART_INSET, inner.width - CHART_INSET],
				);
				const y = linear(EPA_DOMAIN, [inner.height, 0]);
				const path = SEASONS.map(
					(s, i) => `${i === 0 ? "M" : "L"}${x(s.season)},${y(s.epa)}`,
				).join("");
				return (
					<>
						<YGrid
							values={[0, 0.1, 0.2, 0.3]}
							y={y}
							width={inner.width}
							format={(v) => signed(v, 1)}
						/>
						<XAxis
							values={SEASONS.map((s) => s.season)}
							x={x}
							height={inner.height}
							width={inner.width}
							format={String}
						/>
						<RefLine y1={y(LEAGUE_AVERAGE)} x2={inner.width} />
						<path d={path} className="ds-series" />
						{SEASONS.map((s) => (
							<circle
								key={s.season}
								cx={x(s.season)}
								cy={y(s.epa)}
								r={3.5}
								className="ds-series-dot"
							/>
						))}
					</>
				);
			}}
		</Frame>
		<Key>
			<KeyItem kind="line" color="var(--accent)">
				{CHART.hale}
			</KeyItem>
			<KeyItem kind="dashed">{CHART.leagueAverage}</KeyItem>
		</Key>
	</Panel>
);

const PREGAME = copy.designPatterns.pregame;

const PregamePattern = () => (
	<Panel title={PREGAME.title}>
		<Pregame
			week="Week 13"
			away={{ ...TEAMS.atl!, record: "8–3" }}
			home={{ ...TEAMS.exp!, record: "2–9" }}
			chance={{
				away: { value: 0.58, text: "58%", tone: "accent" },
				home: { value: 0.42, text: "42%", tone: "grey" },
				label: PREGAME.chance,
				favorite: "ATL favored by 6.5 points",
			}}
			lines={[
				{
					key: "pts",
					label: PREGAME.pointsFor,
					away: "24.6",
					home: "17.1",
					better: "away",
				},
				{
					key: "opp",
					label: PREGAME.pointsAgainst,
					away: "19.8",
					home: "26.3",
					better: "away",
				},
			]}
			injuries={[
				{ key: 1, name: "Craig Alexander", pos: "QB", side: "away", games: 3 },
			]}
		/>
	</Panel>
);

export const Patterns = () => (
	<Grid>
		<PlayerHeader />
		<Boards />
		<PregamePattern />
		<BracketPattern />
		<ChartPattern />
		<GridColumn span={12}>
			<Workspaces />
		</GridColumn>
	</Grid>
);

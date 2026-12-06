import {
	BarList,
	Button,
	Meter,
	Metric,
	OverviewLayout,
	Panel,
	TeamMark,
	Text,
	Timeline,
} from "@fne/ui";
import { copy, fill } from "../../../copy.ts";
import { PACKERS } from "./data.ts";

const TEXT = copy.designArchetypes.overview;
const TEAMS = TEXT.teams;
const CAP = { used: 238.4, limit: 255.4 };

const NEEDS = [
	{ pos: "CB", gap: 9 },
	{ pos: "EDGE", gap: 6 },
	{ pos: "S", gap: 4 },
	{ pos: "OL", gap: 2 },
];

const Needs = () => (
	<Panel title={TEXT.needs} sub={TEXT.needsSub}>
		<BarList
			label={TEXT.needs}
			head={{ label: TEXT.position, bar: TEXT.gapBar, value: TEXT.gap }}
			rows={NEEDS.map((need) => ({
				key: need.pos,
				label: need.pos,
				bar: <Meter value={need.gap} domain={[0, 10]} tone="worse" />,
				value: fill(TEXT.points, { n: need.gap }),
			}))}
		/>
	</Panel>
);

const TODAY = [
	{
		key: "contract",
		when: TEXT.today.contractWhen,
		content: TEXT.today.contract,
	},
	{ key: "injury", when: TEXT.today.injuryWhen, content: TEXT.today.injury },
	{ key: "scouts", when: TEXT.today.scoutsWhen, content: TEXT.today.scouts },
];

const Today = () => (
	<Panel
		title={TEXT.todayTitle}
		actions={<Button variant="quiet">{TEXT.allTasks}</Button>}
	>
		<Timeline label={TEXT.todayTitle} items={TODAY} wide />
	</Panel>
);

// Overview: the office of the user's concept, four figures with their rank and distance from the average, the needs that drive this week's work, then what needs an answer today
export const OverviewExample = () => (
	<OverviewLayout
		header={{
			title: TEXT.title,
			context: TEXT.context,
			media: <TeamMark team={PACKERS} size="lg" />,
			facts: [
				{ label: TEXT.record, value: "9–4" },
				{ label: TEXT.division, value: TEXT.divisionValue },
			],
		}}
		figures={[
			<Metric
				key="pf"
				label={TEXT.pointsFor}
				value="27.4"
				rank={{ rank: 4, count: 32, group: TEAMS }}
				average={{ diff: 4.1, text: "+4.1", higherIsBetter: true }}
			/>,
			<Metric
				key="pa"
				label={TEXT.pointsAgainst}
				value="23.9"
				rank={{ rank: 21, count: 32, group: TEAMS }}
				average={{ diff: 0.6, text: "+0.6", higherIsBetter: false }}
			/>,
			<Metric
				key="cap"
				label={TEXT.capSpace}
				value={fill(TEXT.money, { m: (CAP.limit - CAP.used).toFixed(1) })}
				rank={{ rank: 18, count: 32, group: TEAMS }}
			/>,
			<Metric
				key="win"
				label={TEXT.playoffOdds}
				value="81%"
				rank={{ rank: 6, count: 32, group: TEAMS }}
			/>,
		]}
		main={<Needs />}
		side={<Today />}
	>
		<Text tone="muted">{TEXT.note}</Text>
	</OverviewLayout>
);

import {
	ONE_SCORE_MARGIN,
	type FootballAnalytics,
	type GamesTabData,
} from "@fne/football";
import { EmptyState, Lines, Panel, Stack, StatGrid } from "@fne/ui";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { GameDetail } from "./GameDetail.tsx";
import { GameList } from "./GameList.tsx";
import { OUTCOME_CLASS } from "./format.ts";
import { gameLine, gameUrl, percent } from "./gamesModel.ts";
import type { TabProps } from "./parts.ts";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.footballAnalytics.games;
const WEEK_HEIGHT = 260;
const COMEBACK = "25%";
const BLOWN = "75%";
const EVEN = 0.5;

type Props = { data: FootballAnalytics; tab: GamesTabData };

const Control = ({ data, tab }: Props) => (
	<StatGrid
		columns={3}
		items={[
			{
				label: TEXT.control.oneScore,
				value: tab.control.oneScore,
				note: fill(TEXT.control.oneScoreNote, { margin: ONE_SCORE_MARGIN }),
			},
			{
				label: TEXT.control.comebacks,
				value: tab.control.comebacks,
				note: fill(TEXT.control.comebacksNote, {
					team: data.team.abbrev,
					pct: COMEBACK,
				}),
			},
			{
				label: TEXT.control.blown,
				value: tab.control.blown,
				note: fill(TEXT.control.blownNote, {
					team: data.team.abbrev,
					pct: BLOWN,
				}),
			},
		]}
	/>
);

const WpLines = ({ data, tab }: Props) => {
	const rows = tab.games.filter((row) => row.avgWp !== undefined);
	return rows.length === 0 ? (
		<EmptyState>{TEXT.weekly.notSaved}</EmptyState>
	) : (
		<Lines
			height={WEEK_HEIGHT}
			label={TEXT.weekly.label}
			format={percent}
			xTitle={copy.terms.week.label}
			yTitle={TEXT.weekly.yTitle}
			references={[{ value: EVEN, label: TEXT.weekly.even }]}
			x={rows.map((row) => ({
				key: row.gid,
				label: String(row.week),
				sub: row.result,
				subClass: OUTCOME_CLASS[row.result],
			}))}
			series={[
				{
					key: "wp",
					label: data.team.abbrev,
					tone: "accent",
					values: rows.map((r) => r.avgWp),
				},
			]}
			tip={(i) => (rows[i] ? gameLine(rows[i]) : "")}
			onPick={(i) => {
				const row = rows[i];
				if (row) {
					void realtimeUpdate([], gameUrl(data, row.gid));
				}
			}}
		/>
	);
};

const WeeklyChart = (props: Props) => (
	<Panel
		title={copy.terms.winProbability.label}
		sub={TEXT.weekly.meta}
		tip={TEXT.weekly.tip}
	>
		<Stack gap="lg">
			<Control {...props} />
			<WpLines {...props} />
		</Stack>
	</Panel>
);

// The games tab is a list: the season's win probability by week leads it, an opened game shows how it swung, and every game sits in the table under them
export const GamesTab = ({ data, tab, frame }: TabProps<GamesTabData>) =>
	frame({
		chart: <WeeklyChart data={data} tab={tab} />,
		body: (
			<>
				{tab.game ? <GameDetail data={data} game={tab.game} /> : null}
				<GameList data={data} tab={tab} />
			</>
		),
	});

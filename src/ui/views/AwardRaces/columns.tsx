import type { Column } from "@fne/ui";
import { Icon, StateMark, Tag, Text, VisuallyHidden } from "@fne/ui";
import { PlayerCell, TeamCell } from "../../components/Cells.tsx";
import { copy, fill } from "../../copy.ts";
import { getCols } from "../../util/getCols.ts";
import { helpers } from "../../util/helpers.ts";
import type { InputAward } from "./awards.ts";
import {
	gapToLeader,
	isTeamAward,
	pickText,
	playerName,
	previousStats,
	recordText,
	shownStat,
	valueOf,
	type Candidate,
	type RacesView,
} from "./model.ts";

export type CandidateRow = { rank: number; p: Candidate };

type Context = {
	award: InputAward;
	season: number;
	currentSeason: number;
	teams: RacesView["teams"];
};

export const rowsOf = (award: InputAward): CandidateRow[] =>
	award.players.map((p, i) => ({ rank: i + 1, p }));

const NameCell = ({ p, injured }: { p: Candidate; injured: boolean }) => (
	<PlayerCell
		pid={p.pid}
		name={playerName(p)}
		marks={
			<>
				{p.watch ? (
					<StateMark
						icon="starFilled"
						label={copy.players.shared.onWatchlist}
					/>
				) : null}
				{injured && p.injury && p.injury.gamesRemaining > 0 ? (
					<>
						{" "}
						<Tag tone="alert">
							<Icon name="injury" />
							{fill(copy.market.marks.out, {
								games: p.injury.gamesRemaining,
							})}
						</Tag>
					</>
				) : null}
			</>
		}
		sub={[p.hof ? copy.players.shared.hallOfFame : undefined]}
	/>
);

const Change = ({ change, stat }: { change: number; stat: string }) =>
	change === 0 ? null : (
		<>
			{" "}
			<Text tone={change > 0 ? "better" : "worse"}>
				({change > 0 ? "+" : ""}
				{helpers.roundStat(change, stat)})
			</Text>
		</>
	);

const StatCell = ({
	row,
	stat,
	context,
}: {
	row: CandidateRow;
	stat: string;
	context: Context;
}) => {
	const value = shownStat(row.p, stat);
	const before = context.award.mip
		? previousStats(row.p, context.award, context.season)
		: undefined;
	const previous = before ? valueOf(before, stat) : undefined;
	const showChange =
		typeof value === "number" &&
		typeof previous === "number" &&
		stat !== "score" &&
		stat !== "keyStats";
	return (
		<>
			{helpers.roundStat(value, stat)}
			{showChange ? <Change change={value - previous} stat={stat} /> : null}
		</>
	);
};

const statColumns = (context: Context): Column<CandidateRow>[] =>
	context.award.stats.map((stat) => {
		const col = getCols([`stat:${stat}`])[0]!;
		return {
			key: stat,
			label: col.title,
			tip: col.desc,
			sortValue: (row) => shownStat(row.p, stat),
			cell: (row) => <StatCell row={row} stat={stat} context={context} />,
		};
	});

const GAP_DECIMALS = 1;

const gapColumns = (award: InputAward): Column<CandidateRow>[] =>
	award.stats.includes("score") && !isTeamAward(award)
		? [
				{
					key: "gap",
					label: copy.awardRaces.columns.gap,
					tip: copy.awardRaces.columns.gapTip,
					ascendingFirst: true,
					sortValue: (row) => gapToLeader(award, row.p),
					cell: (row) => {
						const gap = gapToLeader(award, row.p);
						return gap === 0
							? copy.awardRaces.leader
							: gap?.toFixed(GAP_DECIMALS);
					},
				},
			]
		: [];

const compareHref = (p: Candidate, context: Context) => {
	const range =
		context.award.statRange === "playoffs"
			? "p"
			: context.award.statRange === "combined"
				? "c"
				: "r";
	const { season } = context;
	return helpers.leagueUrl([
		"compare_players",
		`${p.pid}-${season - 1}-${range},${p.pid}-${season}-${range}`,
	]);
};

export const candidateColumns = (context: Context): Column<CandidateRow>[] => [
	{
		key: "rank",
		label: copy.league.shared.rank,
		ascendingFirst: true,
		sortValue: (row) => row.rank,
		cell: (row) => row.rank,
	},
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (row) => row.p.lastName,
		cell: (row) => (
			<NameCell p={row.p} injured={context.season === context.currentSeason} />
		),
	},
	{
		key: "pos",
		...copy.terms.pos,
		align: "left",
		ascendingFirst: true,
		sortValue: (row) => row.p.pos,
		cell: (row) => row.p.pos,
	},
	{
		key: "age",
		...copy.terms.age,
		ascendingFirst: true,
		sortValue: (row) => row.p.age,
		cell: (row) => row.p.age,
	},
	{
		key: "team",
		...copy.terms.team,
		align: "left",
		ascendingFirst: true,
		sortValue: (row) => row.p.currentStats.abbrev,
		cell: (row) => (
			<TeamCell
				tid={row.p.currentStats.tid}
				name={{ text: row.p.currentStats.abbrev }}
				season={context.season}
			/>
		),
	},
	{
		key: "origin",
		...(context.award.rookie ? copy.terms.pick : copy.terms.record),
		align: "left",
		cell: (row) =>
			context.award.rookie
				? pickText(row.p, context.season)
				: recordText(context, row.p),
	},
	...statColumns(context),
	...gapColumns(context.award),
	...(context.award.mip
		? [
				{
					key: "compare",
					label: <VisuallyHidden>{copy.awardRaces.compare}</VisuallyHidden>,
					cell: (row: CandidateRow) => (
						<a href={compareHref(row.p, context)}>{copy.awardRaces.compare}</a>
					),
				},
			]
		: []),
];

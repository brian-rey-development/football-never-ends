import { pct, signed, sum } from "@fne/kernel";
import type { ReactNode } from "react";
import type { TeamNum } from "@fne/football";
import {
	DropbackBars,
	EmptyState,
	Panel,
	PlayerCell,
	PlayerSplit,
	PlayerStack,
	ShareBars,
	StatTable,
	Text,
	Tip,
	type StatColumn,
	type StatRow,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import type { Play } from "../../util/matchCenter/index.ts";
import {
	LeaderAvatar,
	stat,
	type LeaderPlayer,
	type Pictures,
	type RosterTeam,
} from "./Leaders.tsx";
import { copy, fill } from "../../copy.ts";

type Ctx = { plays: readonly Play[]; t: TeamNum };

type Column = {
	label: string;
	title?: string;
	cell: (p: LeaderPlayer, ctx: Ctx) => ReactNode;
};

type Position = {
	title: string;
	include: (p: LeaderPlayer) => boolean;
	rank: (p: LeaderPlayer) => number;
	columns: Column[];
	chart?: (rows: readonly LeaderPlayer[], ctx: Ctx) => ReactNode;
};

const avg = (a: number, b: number) => (b === 0 ? "–" : (a / b).toFixed(1));

type Role = (play: Play, name: string) => boolean;

const passed: Role = (x, name) =>
	x.passer === name && (x.kind === "pass" || x.kind === "sack");
const rushed: Role = (x, name) => x.kind === "run" && x.run?.rusher === name;
const targeted: Role = (x, name) =>
	x.kind === "pass" && x.pass?.target === name;

const epaColumn = (role: Role, per: string): Column => ({
	label: copy.terms.epa.label,
	title: fill(copy.liveGame.players.epaTip, { per }),
	cell: (p, { plays, t }) => {
		const own = plays.filter((x) => x.t === t && role(x, p.name));
		const values = own.flatMap((x) => (x.epa === undefined ? [] : [x.epa]));
		if (values.length === 0) {
			return "–";
		}
		const total = sum(values);
		return <Text tone={total >= 0 ? "win" : "loss"}>{signed(total, 1)}</Text>;
	},
});

const plain = (label: string, key: string, title?: string): Column => ({
	label,
	title,
	cell: (p) => stat(p, key),
});

const ShareChart = ({
	title,
	rows,
	value,
}: {
	title: string;
	rows: readonly LeaderPlayer[];
	value: (p: LeaderPlayer) => number;
}) => {
	const total = sum(rows.map(value));
	if (total === 0) {
		return null;
	}
	return (
		<ShareBars
			title={title}
			rows={rows
				.toSorted((a, b) => value(b) - value(a))
				.map((p) => ({
					key: p.pid,
					name: p.name,
					share: value(p) / total,
					text: pct(value(p) / total),
				}))}
		/>
	);
};

const OUTCOMES = [
	["complete", copy.liveGame.players.outcomes.complete],
	["incomplete", copy.liveGame.players.outcomes.incomplete],
	["sack", copy.liveGame.players.outcomes.sack],
	["int", copy.liveGame.players.outcomes.int],
] as const;

type Outcome = (typeof OUTCOMES)[number][0];

const outcomeOf = (play: Play): Outcome =>
	play.kind === "sack"
		? "sack"
		: play.pass?.intercepted
			? "int"
			: play.pass?.complete
				? "complete"
				: "incomplete";

const dropbackRow = (p: LeaderPlayer, plays: readonly Play[], t: TeamNum) => {
	const own = plays.filter((x) => x.t === t && passed(x, p.name));
	return {
		key: p.pid,
		name: p.name,
		segments: OUTCOMES.flatMap(([key, label]) => {
			const count = own.filter((x) => outcomeOf(x) === key).length;
			return count === 0
				? []
				: [
						{
							key,
							count,
							title: fill(copy.liveGame.players.outcomeTitle, {
								label,
								n: count,
							}),
						},
					];
		}),
		plays: own.length,
	};
};

const Dropbacks = ({
	rows,
	plays,
	t,
}: Ctx & { rows: readonly LeaderPlayer[] }) => (
	<DropbackBars
		title={copy.liveGame.players.dropbackOutcomes}
		outcomes={OUTCOMES.map(([key, label]) => ({ key, label }))}
		rows={rows.map((p) => dropbackRow(p, plays, t)).filter((r) => r.plays > 0)}
	/>
);

const tackles = (p: LeaderPlayer) =>
	stat(p, "defTckSolo") + stat(p, "defTckAst");

const POSITIONS: Position[] = [
	{
		title: copy.terms.passing.label,
		include: (p) => stat(p, "pss") + stat(p, "pssSk") > 0,
		rank: (p) => stat(p, "pss"),
		columns: [
			{
				label: copy.liveGame.columns.cAtt,
				cell: (p) => `${stat(p, "pssCmp")}/${stat(p, "pss")}`,
			},
			plain(copy.liveGame.columns.yds, "pssYds"),
			{
				label: copy.liveGame.columns.ya,
				title: copy.terms.yardsPerAttempt.label,
				cell: (p) => avg(stat(p, "pssYds"), stat(p, "pss")),
			},
			plain(copy.liveGame.columns.td, "pssTD"),
			plain(copy.liveGame.columns.int, "pssInt"),
			plain(copy.liveGame.columns.sk, "pssSk", copy.liveGame.tips.sacked),
			epaColumn(passed, copy.liveGame.players.per.dropback),
		],
		chart: (rows, ctx) => <Dropbacks rows={rows} {...ctx} />,
	},
	{
		title: copy.terms.rushing.label,
		include: (p) => stat(p, "rus") > 0,
		rank: (p) => stat(p, "rusYds"),
		columns: [
			plain(copy.liveGame.columns.car, "rus"),
			plain(copy.liveGame.columns.yds, "rusYds"),
			{
				label: copy.liveGame.columns.ypc,
				title: copy.terms.yardsPerCarry.label,
				cell: (p) => avg(stat(p, "rusYds"), stat(p, "rus")),
			},
			plain(copy.liveGame.columns.td, "rusTD"),
			plain(copy.liveGame.columns.lng, "rusLng", copy.liveGame.tips.longestRun),
			epaColumn(rushed, copy.liveGame.players.per.carry),
		],
		chart: (rows) => (
			<ShareChart
				title={copy.liveGame.players.carryShare}
				rows={rows}
				value={(p) => stat(p, "rus")}
			/>
		),
	},
	{
		title: copy.terms.receiving.label,
		include: (p) => stat(p, "tgt") > 0,
		rank: (p) => stat(p, "recYds"),
		columns: [
			plain(copy.liveGame.columns.tgt, "tgt", copy.liveGame.tips.targets),
			plain(copy.liveGame.columns.rec, "rec"),
			plain(copy.liveGame.columns.yds, "recYds"),
			{
				label: copy.liveGame.columns.yr,
				title: copy.liveGame.tips.yardsPerReception,
				cell: (p) => avg(stat(p, "recYds"), stat(p, "rec")),
			},
			plain(copy.liveGame.columns.td, "recTD"),
			plain(
				copy.liveGame.columns.lng,
				"recLng",
				copy.liveGame.tips.longestReception,
			),
			epaColumn(targeted, copy.liveGame.players.per.target),
		],
		chart: (rows) => (
			<ShareChart
				title={copy.liveGame.players.targetDistribution}
				rows={rows}
				value={(p) => stat(p, "tgt")}
			/>
		),
	},
	{
		title: copy.terms.defense.label,
		include: (p) =>
			tackles(p) + stat(p, "defSk") + stat(p, "defInt") + stat(p, "defPssDef") >
			0,
		rank: (p) => tackles(p) + 4 * stat(p, "defSk") + 5 * stat(p, "defInt"),
		columns: [
			{
				label: copy.liveGame.columns.tkl,
				title: copy.liveGame.tips.tackles,
				cell: tackles,
			},
			plain(
				copy.liveGame.columns.tfl,
				"defTckLoss",
				copy.liveGame.tips.tacklesForLoss,
			),
			plain(copy.liveGame.columns.sk, "defSk", copy.liveGame.tips.sacks),
			plain(
				copy.liveGame.columns.int,
				"defInt",
				copy.liveGame.tips.interceptions,
			),
			plain(
				copy.liveGame.columns.pd,
				"defPssDef",
				copy.liveGame.tips.passesDefended,
			),
			plain(
				copy.liveGame.columns.ff,
				"defFmbFrc",
				copy.liveGame.tips.forcedFumbles,
			),
		],
	},
];

const columnsOf = (position: Position): StatColumn[] =>
	position.columns.map((c) => ({
		key: c.label,
		label: c.title ? <Tip tip={c.title}>{c.label}</Tip> : c.label,
	}));

const rowOf =
	(
		position: Position,
		team: RosterTeam,
		ctx: Ctx,
		pictures: Pictures | undefined,
	) =>
	(p: LeaderPlayer): StatRow => ({
		key: p.pid,
		lead: (
			<PlayerCell
				avatar={
					<LeaderAvatar pid={p.pid} team={team} t={ctx.t} pictures={pictures} />
				}
				href={helpers.leagueUrl(["player", p.pid])}
				name={p.name}
				pos={p.pos}
			/>
		),
		cells: position.columns.map((c) => c.cell(p, ctx)),
	});

const PositionTable = ({
	position,
	rows,
	team,
	ctx,
	pictures,
}: {
	position: Position;
	rows: readonly LeaderPlayer[];
	team: RosterTeam;
	ctx: Ctx;
	pictures: Pictures | undefined;
}) => (
	<StatTable
		players
		first={copy.terms.player.label}
		columns={columnsOf(position)}
		rows={rows.map(rowOf(position, team, ctx, pictures))}
	/>
);

export const Players = ({
	team,
	t,
	plays,
	pictures,
}: {
	team: RosterTeam;
	t: TeamNum;
	plays: readonly Play[];
	pictures: Pictures | undefined;
}) => {
	const ctx: Ctx = { plays, t };
	return (
		<PlayerStack side={t}>
			{POSITIONS.map((position) => {
				const rows = team.players
					.filter(position.include)
					.toSorted((a, b) => position.rank(b) - position.rank(a));
				return (
					<Panel key={position.title} title={position.title}>
						{rows.length === 0 ? (
							<EmptyState>{copy.liveGame.players.none}</EmptyState>
						) : position.chart ? (
							<PlayerSplit>
								<PositionTable
									position={position}
									rows={rows}
									team={team}
									ctx={ctx}
									pictures={pictures}
								/>
								{position.chart(rows, ctx)}
							</PlayerSplit>
						) : (
							<PositionTable
								position={position}
								rows={rows}
								team={team}
								ctx={ctx}
								pictures={pictures}
							/>
						)}
					</Panel>
				);
			})}
		</PlayerStack>
	);
};

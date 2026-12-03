import { pct, signed, sum } from "@fne/kernel";
import type { ReactNode } from "react";
import type { TeamNum } from "@fne/football";
import { Panel, EmptyState, Tip, Text } from "@fne/ui";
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
		return (
			<span className={total >= 0 ? "ds-win" : "ds-loss"}>
				{signed(total, 1)}
			</span>
		);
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
		<div className="mc-shares">
			<h3 className="mc-h3">{title}</h3>
			<ul>
				{rows
					.toSorted((a, b) => value(b) - value(a))
					.map((p) => (
						<li key={p.pid}>
							<span>{p.name}</span>
							<i>
								<u style={{ width: `${(value(p) / total) * 100}%` }} />
							</i>
							<b>{pct(value(p) / total)}</b>
						</li>
					))}
			</ul>
		</div>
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

const Dropbacks = ({
	rows,
	plays,
	t,
}: Ctx & { rows: readonly LeaderPlayer[] }) => (
	<div className="mc-dropbacks">
		<h3 className="mc-h3">{copy.liveGame.players.dropbackOutcomes}</h3>
		{rows.map((p) => {
			const own = plays.filter((x) => x.t === t && passed(x, p.name));
			const counts = OUTCOMES.map(
				([key]) => own.filter((x) => outcomeOf(x) === key).length,
			);
			return own.length === 0 ? null : (
				<div key={p.pid} className="mc-db-row">
					<span>{p.name}</span>
					<span className="mc-db-bar">
						{OUTCOMES.map(([key, label], i) =>
							counts[i] === 0 ? null : (
								<i
									key={key}
									className={key}
									style={{ flexGrow: counts[i] }}
									title={fill(copy.liveGame.players.outcomeTitle, {
										label,
										n: counts[i]!,
									})}
								>
									{counts[i]}
								</i>
							),
						)}
					</span>
				</div>
			);
		})}
		<div className="ds-key">
			{OUTCOMES.map(([key, label]) => (
				<span key={key}>
					<i className={`mc-db-key ${key}`} />
					{label}
				</span>
			))}
		</div>
	</div>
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
	<div className="ds-table-wrap">
		<table className="ds-table mc-players">
			<thead>
				<tr>
					<th className="ds-left">{copy.terms.player.label}</th>
					{position.columns.map((c) => (
						<th key={c.label}>
							{c.title ? <Tip tip={c.title}>{c.label}</Tip> : c.label}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{rows.map((p) => (
					<tr key={p.pid}>
						<td className="ds-left">
							<span className="mc-who">
								<LeaderAvatar
									pid={p.pid}
									team={team}
									t={ctx.t}
									pictures={pictures}
								/>
								<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
								<Text tone="muted" as="small">
									{p.pos}
								</Text>
							</span>
						</td>
						{position.columns.map((c) => (
							<td key={c.label}>{c.cell(p, ctx)}</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	</div>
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
		<div className={`mc-stack t${t}`}>
			{POSITIONS.map((position) => {
				const rows = team.players
					.filter(position.include)
					.toSorted((a, b) => position.rank(b) - position.rank(a));
				return (
					<Panel key={position.title} title={position.title}>
						{rows.length === 0 ? (
							<EmptyState>{copy.liveGame.players.none}</EmptyState>
						) : position.chart ? (
							<div className="mc-split players ds-column-table">
								<PositionTable
									position={position}
									rows={rows}
									team={team}
									ctx={ctx}
									pictures={pictures}
								/>
								{position.chart(rows, ctx)}
							</div>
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
		</div>
	);
};

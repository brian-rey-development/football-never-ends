import { useState, type ReactNode } from "react";
import type { TeamNum } from "@fne/football";
import { helpers } from "../../util/helpers.ts";
import { Term } from "./Hint.tsx";
import { TeamLogo } from "./matchScoreboard.tsx";
import type { LeaderPlayer } from "./Leaders.tsx";
import { periodLabel, type TeamLabel } from "./format.ts";
import { copy, fill } from "../../copy.ts";
import { Panel } from "@fne/ui";

export type BoxTeam = TeamLabel & {
	tid: number;
	pts: number;
	ptsQtrs?: number[];
	imgURL?: string;
	imgURLSmall?: string;
	players: readonly LeaderPlayer[];
};

type Column = {
	label: string;
	title?: string;
	lead?: boolean;
	value: (p: LeaderPlayer) => string | number;
};

type SectionId =
	| "passing"
	| "rushing"
	| "receiving"
	| "defense"
	| "kicking"
	| "returns";

export type Section = {
	id: SectionId;
	title: string;
	columns: Column[];
	include: (p: LeaderPlayer) => boolean;
	rank: (p: LeaderPlayer) => number;
	total?: boolean;
};

// Defense lists every player who made a tackle, so long lists start at the leaders and open on demand
const VISIBLE_ROWS = 8;
// Tackles lead the defense table, so the order follows them and big plays only break ties
const TIEBREAK = 0.01;
const FG_RANGES = ["0", "20", "30", "40", "50"];

const n = (p: LeaderPlayer, key: string) => {
	const value = p[key];
	return typeof value === "number" ? value : 0;
};

const avg = (a: number, b: number) => (b === 0 ? "–" : (a / b).toFixed(1));

const sumOf = (p: LeaderPlayer, prefix: string) =>
	FG_RANGES.reduce((total, r) => total + n(p, `${prefix}${r}`), 0);

const tackles = (p: LeaderPlayer) => n(p, "defTckSolo") + n(p, "defTckAst");

export const SECTIONS: Section[] = [
	{
		id: "passing",
		title: copy.terms.passing.label,
		total: true,
		include: (p) => n(p, "pss") + n(p, "pssSk") > 0,
		rank: (p) => n(p, "pss"),
		columns: [
			{
				label: copy.liveGame.columns.cAtt,
				value: (p) => `${n(p, "pssCmp")}/${n(p, "pss")}`,
			},
			{
				label: copy.liveGame.columns.yds,
				lead: true,
				value: (p) => n(p, "pssYds"),
			},
			{
				label: copy.liveGame.columns.avg,
				title: copy.terms.yardsPerAttempt.label,
				value: (p) => avg(n(p, "pssYds"), n(p, "pss")),
			},
			{ label: copy.liveGame.columns.td, value: (p) => n(p, "pssTD") },
			{ label: copy.liveGame.columns.int, value: (p) => n(p, "pssInt") },
			{
				label: copy.liveGame.columns.sk,
				title: copy.liveGame.tips.sackedYards,
				value: (p) => `${n(p, "pssSk")}-${n(p, "pssSkYds")}`,
			},
			{ label: copy.liveGame.columns.lng, value: (p) => n(p, "pssLng") },
		],
	},
	{
		id: "rushing",
		title: copy.terms.rushing.label,
		total: true,
		include: (p) => n(p, "rus") > 0,
		rank: (p) => n(p, "rusYds"),
		columns: [
			{ label: copy.liveGame.columns.car, value: (p) => n(p, "rus") },
			{
				label: copy.liveGame.columns.yds,
				lead: true,
				value: (p) => n(p, "rusYds"),
			},
			{
				label: copy.liveGame.columns.avg,
				title: copy.terms.yardsPerCarry.label,
				value: (p) => avg(n(p, "rusYds"), n(p, "rus")),
			},
			{ label: copy.liveGame.columns.td, value: (p) => n(p, "rusTD") },
			{ label: copy.liveGame.columns.lng, value: (p) => n(p, "rusLng") },
		],
	},
	{
		id: "receiving",
		title: copy.terms.receiving.label,
		total: true,
		include: (p) => n(p, "tgt") > 0,
		rank: (p) => n(p, "recYds"),
		columns: [
			{ label: copy.liveGame.columns.rec, value: (p) => n(p, "rec") },
			{
				label: copy.liveGame.columns.tgt,
				title: copy.liveGame.tips.timesTargeted,
				value: (p) => n(p, "tgt"),
			},
			{
				label: copy.liveGame.columns.yds,
				lead: true,
				value: (p) => n(p, "recYds"),
			},
			{
				label: copy.liveGame.columns.avg,
				title: copy.liveGame.tips.yardsPerReception,
				value: (p) => avg(n(p, "recYds"), n(p, "rec")),
			},
			{ label: copy.liveGame.columns.td, value: (p) => n(p, "recTD") },
			{ label: copy.liveGame.columns.lng, value: (p) => n(p, "recLng") },
		],
	},
	{
		id: "defense",
		title: copy.terms.defense.label,
		total: true,
		include: (p) =>
			tackles(p) + n(p, "defSk") + n(p, "defInt") + n(p, "defPssDef") > 0,
		rank: (p) => tackles(p) + TIEBREAK * (n(p, "defSk") + n(p, "defInt")),
		columns: [
			{
				label: copy.liveGame.columns.tkl,
				title: copy.liveGame.tips.tackles,
				lead: true,
				value: tackles,
			},
			{
				label: copy.liveGame.columns.tfl,
				title: copy.liveGame.tips.tacklesForLoss,
				value: (p) => n(p, "defTckLoss"),
			},
			{ label: copy.liveGame.columns.sk, value: (p) => n(p, "defSk") },
			{ label: copy.liveGame.columns.int, value: (p) => n(p, "defInt") },
			{
				label: copy.liveGame.columns.pd,
				title: copy.liveGame.tips.passesDefended,
				value: (p) => n(p, "defPssDef"),
			},
			{
				label: copy.liveGame.columns.ff,
				title: copy.liveGame.tips.forcedFumbles,
				value: (p) => n(p, "defFmbFrc"),
			},
		],
	},
	{
		id: "kicking",
		title: copy.terms.kicking.label,
		include: (p) => sumOf(p, "fga") + n(p, "xpa") + n(p, "pnt") > 0,
		rank: (p) => sumOf(p, "fga") + n(p, "xpa") + n(p, "pnt"),
		columns: [
			{
				label: copy.liveGame.columns.fg,
				value: (p) => `${sumOf(p, "fg")}/${sumOf(p, "fga")}`,
			},
			{ label: copy.liveGame.columns.lng, value: (p) => n(p, "fgLng") },
			{
				label: copy.liveGame.columns.xp,
				value: (p) => `${n(p, "xp")}/${n(p, "xpa")}`,
			},
			{ label: copy.liveGame.columns.punts, value: (p) => n(p, "pnt") },
			{
				label: copy.liveGame.columns.avg,
				title: copy.liveGame.tips.yardsPerPunt,
				value: (p) => avg(n(p, "pntYds"), n(p, "pnt")),
			},
		],
	},
	{
		id: "returns",
		title: copy.terms.returns.label,
		include: (p) => n(p, "kr") + n(p, "pr") > 0,
		rank: (p) => n(p, "krYds") + n(p, "prYds"),
		columns: [
			{ label: copy.liveGame.columns.kr, value: (p) => n(p, "kr") },
			{ label: copy.liveGame.columns.yds, value: (p) => n(p, "krYds") },
			{ label: copy.liveGame.columns.pr, value: (p) => n(p, "pr") },
			{ label: copy.liveGame.columns.yds, value: (p) => n(p, "prYds") },
			{
				label: copy.liveGame.columns.td,
				value: (p) => n(p, "krTD") + n(p, "prTD"),
			},
		],
	},
];

const LONGEST = /Lng$/;

// Longest plays take the best single value, every other stat adds up, so the team line reads like one more player
const addStats = (total: LeaderPlayer, p: LeaderPlayer) =>
	Object.fromEntries(
		Object.entries(p).flatMap(([key, v]) =>
			typeof v === "number" && key !== "pid"
				? [
						[
							key,
							LONGEST.test(key)
								? Math.max(n(total, key), v)
								: n(total, key) + v,
						],
					]
				: [],
		),
	);

export const teamTotal = (players: readonly LeaderPlayer[]): LeaderPlayer =>
	players.reduce<LeaderPlayer>(
		(total, p) => ({ ...total, ...addStats(total, p) }),
		{
			pid: -1,
			name: copy.terms.team.label,
			pos: "",
		},
	);

const Header = ({ c }: { c: Column }) => (
	<th className={c.lead ? "lead" : undefined}>
		{c.title ? <Term tip={c.title}>{c.label}</Term> : c.label}
	</th>
);

const LineScore = ({
	teams,
	numPeriods,
}: {
	teams: readonly [BoxTeam, BoxTeam];
	numPeriods: number;
}) => {
	const periods = Math.max(
		numPeriods,
		...teams.map((t) => t.ptsQtrs?.length ?? 0),
	);
	const leader =
		teams[0].pts === teams[1].pts
			? undefined
			: teams[0].pts > teams[1].pts
				? 0
				: 1;
	return (
		<table className="mc-linescore">
			<thead>
				<tr>
					<th className="l" />
					{Array.from({ length: periods }, (_, i) => (
						<th key={i}>{periodLabel(i + 1, numPeriods)}</th>
					))}
					<th className="total">{copy.liveGame.boxScore.total}</th>
				</tr>
			</thead>
			<tbody>
				{([1, 0] as const).map((tn) => (
					<tr key={tn} className={`t${tn}${leader === tn ? " lead" : ""}`}>
						<td className="l">
							<div className="mc-ls-team">
								<TeamLogo team={teams[tn]} className="mc-ls-logo" />
								<span>
									<b>{teams[tn].region}</b>
									<small>{teams[tn].name}</small>
								</span>
							</div>
						</td>
						{Array.from({ length: periods }, (_, i) => (
							<td key={i}>{teams[tn].ptsQtrs?.[i] ?? "–"}</td>
						))}
						<td className="total">{teams[tn].pts}</td>
					</tr>
				))}
			</tbody>
		</table>
	);
};

// The scoreboard above names both teams beside their logos, so a logo alone tells the tables apart
const BoxTeamLogo = ({ team }: { team: BoxTeam }) =>
	team.imgURL ? (
		<img
			className="mc-box-logo"
			src={team.imgURL}
			alt={`${team.region} ${team.name}`}
			title={`${team.region} ${team.name}`}
		/>
	) : (
		<span className="mc-team-ink">{team.abbrev}</span>
	);

const PlayerRow = ({ p, columns }: { p: LeaderPlayer; columns: Column[] }) => (
	<tr>
		<td className="l">
			<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>{" "}
			<span className="pos">{p.pos}</span>
		</td>
		{columns.map((c, i) => (
			<td key={i} className={c.lead ? "lead" : undefined}>
				{c.value(p)}
			</td>
		))}
	</tr>
);

const TeamTable = ({
	section,
	team,
	t,
}: {
	section: Section;
	team: BoxTeam;
	t: TeamNum;
}) => {
	const [open, setOpen] = useState(false);
	const rows = team.players
		.filter(section.include)
		.toSorted((a, b) => section.rank(b) - section.rank(a));
	const shown = open ? rows : rows.slice(0, VISIBLE_ROWS);
	return (
		<div className={`ds-table-wrap t${t}`}>
			<table className="mc-box-t">
				<thead>
					<tr>
						<th className="l">
							<BoxTeamLogo team={team} />
						</th>
						{section.columns.map((c, i) => (
							<Header key={i} c={c} />
						))}
					</tr>
				</thead>
				<tbody>
					{rows.length === 0 ? (
						<tr>
							<td className="l none" colSpan={section.columns.length + 1}>
								{copy.liveGame.boxScore.none}
							</td>
						</tr>
					) : (
						shown.map((p) => (
							<PlayerRow key={p.pid} p={p} columns={section.columns} />
						))
					)}
				</tbody>
				{rows.length > 1 && section.total ? (
					<tfoot>
						<tr>
							<td className="l">{copy.terms.team.label}</td>
							{section.columns.map((c, i) => (
								<td key={i} className={c.lead ? "lead" : undefined}>
									{c.value(teamTotal(rows))}
								</td>
							))}
						</tr>
					</tfoot>
				) : null}
			</table>
			{rows.length > VISIBLE_ROWS ? (
				<button
					type="button"
					className="mc-more"
					aria-expanded={open}
					onClick={() => setOpen(!open)}
				>
					{open
						? copy.liveGame.boxScore.showFewer
						: fill(copy.liveGame.boxScore.showAll, { n: rows.length })}
				</button>
			) : null}
		</div>
	);
};

// The scoring list comes in as a slot because a live game derives it from plays, and a page that shows the line score elsewhere leaves it out
export const BoxScore = ({
	teams,
	numPeriods,
	scoring,
}: {
	teams: readonly [BoxTeam, BoxTeam];
	numPeriods: number;
	scoring?: ReactNode;
}) => (
	<div className="mc-box">
		{scoring === undefined ? null : (
			<Panel title={copy.liveGame.matchCenter.panels.boxScore}>
				<div className="mc-box-top">
					<LineScore teams={teams} numPeriods={numPeriods} />
					{scoring}
				</div>
			</Panel>
		)}
		{SECTIONS.map((section) => (
			<Panel key={section.title} title={section.title}>
				<div className="mc-box-pair">
					<TeamTable section={section} team={teams[1]} t={1} />
					<TeamTable section={section} team={teams[0]} t={0} />
				</div>
			</Panel>
		))}
	</div>
);

import { copy } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { fullName, teamUrl } from "../../util/links.ts";
import { getCols } from "../../util/getCols.ts";
import { Button, Panel, Text, type Column } from "@fne/ui";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { helpers } from "../../util/helpers.ts";
import { retireJersey } from "./Players.tsx";
import {
	careerStat,
	hasPlayed,
	isTitle,
	statusOf,
	winPct,
	type FranchisePlayer,
	type SeasonEntry,
} from "./model.ts";

// Real seasons from before the league began have no roster to open
const ResultCell = ({ h, gm }: { h: SeasonEntry; gm: boolean }) => (
	<>
		{isTitle(h) ? <strong>{h.roundsWonText}</strong> : h.roundsWonText}
		{gm || h.note ? (
			<Text tone="sub">
				{[gm ? copy.teamHistory.youWereGm : "", h.note ?? ""]
					.filter(Boolean)
					.join(". ")}
			</Text>
		) : null}
	</>
);

export const seasonColumns = (
	gmSeasons: ReadonlySet<number>,
	realSeasons: ReadonlySet<SeasonEntry> = new Set(),
): Column<SeasonEntry>[] => [
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (h) => h.season,
		cell: (h) =>
			realSeasons.has(h) ? (
				h.season
			) : (
				<a href={teamUrl("roster", h.tid, h.season)}>{h.season}</a>
			),
	},
	{
		key: "record",
		label: copy.terms.record.label,
		sortValue: (h) => (hasPlayed(h) ? winPct(h) : undefined),
		cell: (h) => helpers.formatRecord(h),
	},
	{
		key: "winp",
		label: copy.teamHistory.chart.winPct,
		sortValue: (h) => (hasPlayed(h) ? winPct(h) : undefined),
		cell: (h) => (hasPlayed(h) ? helpers.roundWinp(winPct(h)) : ""),
	},
	{
		key: "result",
		label: copy.terms.result.label,
		align: "left",
		wrap: true,
		sortValue: (h) => h.playoffRoundsWon,
		cell: (h) => <ResultCell h={h} gm={gmSeasons.has(h.season)} />,
	},
];

const statColumns = (stats: readonly string[]): Column<FranchisePlayer>[] =>
	stats.map((stat) => {
		const col = getCols([`stat:${stat}`])[0]!;
		return {
			key: stat,
			label: col.title,
			tip: col.desc,
			sortValue: stat === "keyStats" ? undefined : (p) => careerStat(p, stat),
			align: stat === "keyStats" ? "left" : "right",
			wrap: stat === "keyStats",
			cell: (p) =>
				stat === "keyStats"
					? String((p.careerStats as Record<string, unknown>).keyStats ?? "")
					: helpers.roundStat(careerStat(p, stat) ?? 0, stat),
		};
	});

export type PlayerCtx = {
	tid: number;
	stats: readonly string[];
	canRetire: boolean;
	season: number;
};

const playerColumns = ({
	tid,
	stats,
}: Pick<PlayerCtx, "tid" | "stats">): Column<FranchisePlayer>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (p) => p.lastName,
		cell: (p) => (
			<PlayerCell
				pid={p.pid}
				name={fullName(p)}
				sub={[p.pos, statusOf(p, tid)]}
			/>
		),
	},
	...statColumns(stats),
	{
		key: "rings",
		label: copy.terms.titles.label,
		sortValue: (p) => p.numRings,
		cell: (p) => p.numRings || "",
	},
	{
		key: "last",
		label: copy.teamHistory.lastSeason,
		sortValue: (p) => p.lastYr,
		cell: (p) => p.lastYr,
	},
];

const canRetireJersey = (p: FranchisePlayer, tid: number) =>
	Object.keys(p.retirableJerseyNumbers).length > 0 && p.tid !== tid;

export const PlayersTable = ({
	ctx,
	players,
}: {
	ctx: PlayerCtx;
	players: readonly FranchisePlayer[];
}) => {
	const table = useLeagueTable({
		name: "team-history-players",
		columns: playerColumns(ctx),
		rows: players,
		rowKey: (p) => p.pid,
		isSubject: (p) => p.tid === ctx.tid,
		initialSort: { key: "av", dir: "desc" },
		rank: true,
		rowActions: ctx.canRetire
			? (p) =>
					canRetireJersey(p, ctx.tid) ? (
						<Button onClick={() => void retireJersey(p, ctx.tid, ctx.season)}>
							{copy.teamHistory.retireJersey}
						</Button>
					) : null
			: undefined,
		empty: copy.teamHistory.noPlayers,
	});
	return table.body;
};

// The Grid screens that still lay panels out in twelve columns use these two
export const PlayersPanel = ({
	ctx,
	players,
	meta,
}: {
	ctx: PlayerCtx;
	players: readonly FranchisePlayer[];
	meta: string;
}) => (
	<Panel title={copy.terms.players.label} sub={meta} span={8} flush>
		<PlayersTable ctx={ctx} players={players} />
	</Panel>
);

export const SeasonsTable = ({
	columns,
	rows,
}: {
	columns: Column<SeasonEntry>[];
	rows: readonly SeasonEntry[];
}) => {
	const table = useLeagueTable({
		name: "team-history-seasons",
		columns,
		rows,
		rowKey: (h) => h.season,
		isSubject: isTitle,
		initialSort: { key: "season", dir: "desc" },
	});
	return table.body;
};

export const SeasonsPanel = ({
	columns,
	rows,
}: {
	columns: Column<SeasonEntry>[];
	rows: readonly SeasonEntry[];
}) => (
	<Panel title={copy.terms.seasons.label} span={4} flush>
		<SeasonsTable columns={columns} rows={rows} />
	</Panel>
);

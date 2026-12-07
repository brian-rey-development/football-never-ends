import type { View } from "@fne/contract";
import { Icon, TeamLabel, TextLink, type Column } from "@fne/ui";
import { TeamAbbrevLink } from "../../components/TeamAbbrevLink.tsx";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { deleteColumn, noteColumn } from "./noteColumns.tsx";

type Notes<T extends View<"notes">["type"]> = Extract<
	View<"notes">,
	{ type: T }
>;

export type DraftPickNote = Notes<"draftPick">["draftPicks"][number];
export type GameNote = Notes<"game">["games"][number];
export type TeamSeasonNote = Notes<"teamSeason">["teams"][number];

const seasonText = (season: DraftPickNote["season"]) =>
	typeof season === "number" ? String(season) : copy.draftPicks.seasons[season];

const draftPickPick = (dp: DraftPickNote) => {
	if (dp.pick > 0) {
		return dp.pick;
	}
	return dp.projectedPick === undefined ? "" : `~${dp.projectedPick}`;
};

const tradeChain = (dp: DraftPickNote) => (
	<>
		{dp.originalAbbrev}
		{(dp.trades ?? []).map((trade) => (
			<span key={trade.eid}>
				{" → "}
				<TextLink href={helpers.leagueUrl(["trade_summary", trade.eid])}>
					{trade.abbrev}
				</TextLink>
			</span>
		))}
	</>
);

export const draftPickColumns = (
	showRatings: boolean,
): Column<DraftPickNote>[] => [
	{
		key: "year",
		label: copy.notes.columns.year,
		align: "left",
		ascendingFirst: true,
		cell: (dp) => seasonText(dp.season),
		sortValue: (dp) => (typeof dp.season === "number" ? dp.season : -1),
	},
	{
		key: "round",
		label: copy.draftPicks.columns.round,
		ascendingFirst: true,
		cell: (dp) => dp.round,
		sortValue: (dp) => dp.round,
	},
	{
		key: "pick",
		label: copy.draftPicks.columns.pick,
		tip: copy.draftPicks.projectedTip,
		ascendingFirst: true,
		cell: draftPickPick,
		sortValue: (dp) => (dp.pick > 0 ? dp.pick : dp.projectedPick),
	},
	{
		key: "from",
		label: copy.notes.columns.from,
		align: "left",
		cell: (dp) =>
			dp.originalTid === dp.tid ? null : (
				<TeamAbbrevLink tid={dp.originalTid} abbrev={dp.originalAbbrev} />
			),
		sortValue: (dp) => dp.originalAbbrev,
	},
	{
		key: "powerRank",
		label: copy.draftPicks.tiles.powerRank,
		ascendingFirst: true,
		cell: (dp) => dp.powerRanking,
		sortValue: (dp) => dp.powerRanking,
	},
	...(showRatings
		? [
				{
					key: "teamOvr",
					label: copy.draftPicks.columns.teamOvr,
					cell: (dp: DraftPickNote) => dp.ovr,
					sortValue: (dp: DraftPickNote) => dp.ovr,
				},
			]
		: []),
	{
		key: "record",
		label: copy.terms.record.label,
		cell: (dp) => helpers.formatRecord(dp.record),
	},
	{
		key: "avgAge",
		label: copy.draftPicks.columns.avgAge,
		cell: (dp) => dp.avgAge?.toFixed(1),
		sortValue: (dp) => dp.avgAge,
	},
	{
		key: "trades",
		label: copy.terms.trades.label,
		align: "left",
		cell: (dp) => (dp.trades ? tradeChain(dp) : null),
		sortValue: (dp) => dp.trades?.length ?? 0,
	},
	noteColumn(
		(dp) => dp.note,
		(dp) => ({ type: "draftPick", dpid: dp.dpid }),
	),
	deleteColumn((dp) => ({ type: "draftPick", dpid: dp.dpid })),
];

const WinnerTeam = ({
	game,
	side,
}: {
	game: GameNote;
	side: "home" | "away";
}) => {
	const team = game[side];
	const link = (
		<TeamAbbrevLink tid={team.tid} abbrev={team.abbrev} season={game.season} />
	);
	const won = game.winner === (side === "home" ? 0 : 1);
	return won ? <b>{link}</b> : link;
};

const gameInfo = (game: GameNote) => ({ type: "game", gid: game.gid }) as const;

const teamSideColumn = (
	side: "home" | "away",
	label: string,
): Column<GameNote> => ({
	key: side,
	label,
	align: "left",
	cell: (game) => <WinnerTeam game={game} side={side} />,
	sortValue: (game) => game[side].abbrev,
});

export const gameColumns: Column<GameNote>[] = [
	{
		key: "season",
		...copy.terms.season,
		align: "left",
		ascendingFirst: true,
		cell: (game) => game.season,
		sortValue: (game) => game.season,
	},
	{
		key: "playoffs",
		...copy.terms.playoffs,
		align: "left",
		cell: (game) =>
			game.playoffs ? (
				<Icon name="check" label={copy.notes.playoffGame} />
			) : null,
		sortValue: (game) => Number(game.playoffs),
	},
	teamSideColumn("home", copy.notes.columns.home),
	teamSideColumn("away", copy.notes.columns.away),
	{
		key: "score",
		label: copy.notes.columns.score,
		cell: (game) => (
			<TextLink
				href={helpers.leagueUrl([
					"game_log",
					`${game.home.abbrev}_${game.home.tid}`,
					game.season,
					game.gid,
				])}
			>
				{game.score}
			</TextLink>
		),
	},
	noteColumn((game) => game.note, gameInfo),
	deleteColumn(gameInfo),
];

type TeamSeasonOptions = { ties: boolean; otl: boolean; usePts: boolean };

const teamSeasonInfo = (t: TeamSeasonNote) =>
	({ type: "teamSeason", tid: t.tid, season: t.season }) as const;

const numberColumn = (
	key: string,
	label: string,
	value: (t: TeamSeasonNote) => number | string,
	sortValue?: (t: TeamSeasonNote) => number,
): Column<TeamSeasonNote> => ({
	key,
	label,
	cell: value,
	sortValue: sortValue ?? ((t) => Number(value(t))),
});

const standingColumns = ({
	ties,
	otl,
	usePts,
}: TeamSeasonOptions): Column<TeamSeasonNote>[] => [
	numberColumn("won", copy.notes.columns.won, (t) => t.won),
	numberColumn("lost", copy.notes.columns.lost, (t) => t.lost),
	...(otl ? [numberColumn("otl", copy.notes.columns.otl, (t) => t.otl)] : []),
	...(ties
		? [numberColumn("tied", copy.notes.columns.tied, (t) => t.tied)]
		: []),
	...(usePts
		? [
				numberColumn("pts", copy.notes.columns.pts, (t) => Math.round(t.pts)),
				numberColumn(
					"ptsPct",
					copy.notes.columns.ptsPct,
					(t) => helpers.roundWinp(t.ptsPct),
					(t) => t.ptsPct,
				),
			]
		: [
				numberColumn(
					"winp",
					copy.notes.columns.winp,
					(t) => helpers.roundWinp(t.winp),
					(t) => t.winp,
				),
			]),
];

export const teamSeasonColumns = (
	options: TeamSeasonOptions,
): Column<TeamSeasonNote>[] => [
	{
		key: "team",
		...copy.terms.team,
		align: "left",
		fill: true,
		ascendingFirst: true,
		cell: (t) => (
			<TeamLabel
				team={{
					abbrev: t.abbrev,
					imgURL: t.imgURL,
					imgURLSmall: t.imgURLSmall,
				}}
				name={`${t.region} ${t.name}`}
				href={helpers.leagueUrl(["roster", `${t.abbrev}_${t.tid}`, t.season])}
			/>
		),
		sortValue: (t) => `${t.region} ${t.name}`,
	},
	{
		key: "season",
		...copy.terms.season,
		align: "left",
		ascendingFirst: true,
		cell: (t) => t.season,
		sortValue: (t) => t.season,
	},
	...standingColumns(options),
	{
		key: "playoffs",
		...copy.terms.playoffs,
		align: "left",
		cell: (t) => (
			<TextLink
				href={helpers.leagueUrl([
					t.playoffRoundsWon >= 0 ? "playoffs" : "standings",
					t.season,
				])}
			>
				{t.roundsWonText}
			</TextLink>
		),
		sortValue: (t) => t.playoffRoundsWon,
	},
	noteColumn((t) => t.note, teamSeasonInfo),
	deleteColumn(teamSeasonInfo),
];

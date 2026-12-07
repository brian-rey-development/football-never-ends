import type { View } from "@fne/contract";
import { Icon, Tag, Text, TextLink, type Column } from "@fne/ui";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { formatKnownRating } from "../../../common/ratingRange.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { TeamAbbrevLink } from "../../components/TeamAbbrevLink.tsx";
import { WatchBlock } from "../../components/WatchBlock.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { deleteColumn, noteColumn } from "./noteColumns.tsx";

type PlayerNotes = Extract<View<"notes">, { type: "player" }>;
type ProNote = PlayerNotes["players"][number];
type CollegeNote = PlayerNotes["collegePlayers"][number];

export type PlayerNote =
	| { kind: "pro"; p: ProNote }
	| { kind: "college"; p: CollegeNote };

type Context = { phase: Phase; showRatings: boolean };

const nameOf = (row: PlayerNote) => `${row.p.firstName} ${row.p.lastName}`;

const sortNameOf = (row: PlayerNote) => `${row.p.lastName} ${row.p.firstName}`;

const posOf = (row: PlayerNote) =>
	row.kind === "pro" ? row.p.ratings.pos : row.p.pos;

const PlayerMarks = ({ row }: { row: PlayerNote }) => {
	const injury = row.kind === "pro" ? row.p.injury : undefined;
	return injury && injury.gamesRemaining > 0 ? (
		<>
			{" "}
			<Tag tone="alert">
				<Icon name="injury" />
				{fill(copy.market.marks.out, { games: injury.gamesRemaining })}
			</Tag>
		</>
	) : null;
};

// The flag toggles the player on and off the watch list, and cycles its colors when there are several
const watchColumn: Column<PlayerNote> = {
	key: "watch",
	label: copy.watchBlock.watch,
	cell: (row) => <WatchBlock pid={row.p.pid} defaultWatch={row.p.watch} />,
	sortValue: (row) => row.p.watch,
};

const identityColumn: Column<PlayerNote> = {
	key: "player",
	...copy.terms.player,
	align: "left",
	ascendingFirst: true,
	cell: (row) =>
		row.kind === "pro" ? (
			<PlayerCell
				pid={row.p.pid}
				name={nameOf(row)}
				marks={<PlayerMarks row={row} />}
				sub={[posOf(row)]}
			/>
		) : (
			<>
				<TextLink href={helpers.leagueUrl(["college_player", row.p.pid])}>
					{nameOf(row)}
				</TextLink>
				<PlayerMarks row={row} />
				<Text tone="sub">{posOf(row)}</Text>
			</>
		),
	sortValue: sortNameOf,
};

const ageText = (p: ProNote) =>
	p.ageAtDeath !== null && p.age >= p.ageAtDeath ? `${p.ageAtDeath}*` : p.age;

const ageColumn: Column<PlayerNote> = {
	key: "age",
	...copy.terms.age,
	ascendingFirst: true,
	cell: (row) => (row.kind === "pro" ? ageText(row.p) : row.p.age),
	sortValue: (row) =>
		row.kind === "pro"
			? Math.min(row.p.age, row.p.ageAtDeath ?? row.p.age)
			: row.p.age,
};

const teamColumn: Column<PlayerNote> = {
	key: "team",
	...copy.terms.team,
	align: "left",
	ascendingFirst: true,
	cell: (row) =>
		row.kind === "pro" ? (
			<TeamAbbrevLink tid={row.p.tid} abbrev={row.p.abbrev} />
		) : (
			<>
				<TextLink
					href={helpers.leagueUrl(["college_program", row.p.program.abbrev])}
				>
					{row.p.program.abbrev}
				</TextLink>
				<Text tone="sub">
					{fill(copy.watchList.collegeClass, { classLabel: row.p.classLabel })}
				</Text>
			</>
		),
	sortValue: (row) =>
		row.kind === "pro" ? row.p.abbrev : row.p.program.abbrev,
};

const showsRatings = (row: PlayerNote, { showRatings }: Context) =>
	row.kind === "pro" && (showRatings || row.p.tid === PLAYER.RETIRED);

const ratingColumn = (
	key: "ovr" | "pot",
	label: string,
	context: Context,
): Column<PlayerNote> => ({
	key,
	label,
	cell: (row) =>
		showsRatings(row, context) && row.kind === "pro"
			? formatKnownRating(row.p.ratings[key])
			: null,
	sortValue: (row) =>
		showsRatings(row, context) && row.kind === "pro"
			? row.p.ratings[key]
			: undefined,
});

const contractCell = (p: ProNote, phase: Phase) => {
	if (p.tid === PLAYER.RETIRED) {
		return copy.watchList.statusSingular.retired;
	}
	if (p.tid === PLAYER.UNDRAFTED && phase === PHASE.FANTASY_DRAFT) {
		return copy.notes.rows.fantasyProspect;
	}
	if (p.tid === PLAYER.UNDRAFTED || p.tid === PLAYER.UNDRAFTED_FANTASY_TEMP) {
		return fill(copy.notes.rows.draftProspect, { year: p.draft.year });
	}
	return (
		<>
			{helpers.formatCurrency(p.contract.amount, "M")}
			<Text tone="sub">
				{fill(copy.players.shared.through, { exp: p.contract.exp })}
			</Text>
		</>
	);
};

const contractColumn = (phase: Phase): Column<PlayerNote> => ({
	key: "contract",
	...copy.terms.contract,
	align: "left",
	cell: (row) => (row.kind === "pro" ? contractCell(row.p, phase) : null),
	sortValue: (row) => (row.kind === "pro" ? row.p.contract.amount : undefined),
});

const statColumn = (
	key: keyof ProNote["stats"],
	label: string,
): Column<PlayerNote> => ({
	key,
	label,
	align: key === "keyStats" ? "left" : "right",
	cell: (row) =>
		row.kind === "pro" ? helpers.roundStat(row.p.stats[key], key, true) : null,
});

const noteInfoOf = (row: PlayerNote) =>
	({ type: "player", pid: row.p.pid }) as const;

export const playerColumns = (context: Context): Column<PlayerNote>[] => [
	watchColumn,
	identityColumn,
	ageColumn,
	teamColumn,
	ratingColumn("ovr", copy.notes.columns.ovr, context),
	ratingColumn("pot", copy.notes.columns.pot, context),
	contractColumn(context.phase),
	statColumn("gp", copy.terms.gamesPlayed.label),
	statColumn("keyStats", copy.allStarTeams.columns.keyStats.label),
	statColumn("av", copy.terms.av.label),
	noteColumn((row) => row.p.note, noteInfoOf),
	deleteColumn(noteInfoOf),
];

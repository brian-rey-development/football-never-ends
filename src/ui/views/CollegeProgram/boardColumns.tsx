import { Text } from "@fne/ui";
import { Fragment } from "react";
import type { View } from "@fne/contract";
import { UNKNOWN_RATING_TEXT } from "../../../common/ratingRange.ts";
import type { Column } from "@fne/ui";
import { UNKNOWN_POT_TITLE } from "../../components/ScoutedRange.tsx";
import { fill, copy } from "../../copy.ts";
import { Height } from "../../components/Height.tsx";
import { WatchBlock } from "../../components/WatchBlock.tsx";
import { Weight } from "../../components/Weight.tsx";
import { roleOrder } from "@fne/football";
import { roleText, roleTitle } from "../../util/gradeText.ts";
import { PlayerLink, ProgramMark, standingText } from "./parts.tsx";
import type { SortKey } from "./useTableSort.ts";

type Ready = Extract<View<"collegeDraftClass">, { building: false }>;
export type BoardRow = Ready["rows"][number];
type Row = BoardRow;

const BOARD = copy.college.program.board;
const CLASS_SHORT: Record<string, string | undefined> = BOARD.classShort;
const STAT_UNITS: Record<string, string | undefined> = BOARD.statUnits;
const REDSHIRT_PREFIX = "RS ";

type Span = Row["role"];

const UNKNOWN_TIER = -1;

const tierValue = (role: Span) => (role ? roleOrder(role) : UNKNOWN_TIER);

// For a table that sorts by its columns, where a role nobody knows goes last in both directions
export const roleSortValue = (role: Span) =>
	role ? tierValue(role) : undefined;

export const BOARD_KEYS: Record<string, SortKey<Row>> = {
	rank: { value: (r) => r.rank, first: "asc" },
	player: { value: (r) => r.name, first: "asc" },
	pos: { value: (r) => r.pos, first: "asc" },
	role: { value: (r) => tierValue(r.role), first: "desc" },
	potentialRole: { value: (r) => tierValue(r.potentialRole), first: "desc" },
};

// "RS Junior" reads "RS Jr", so the class and the age fit on one short line under the name
const shortClass = (label: string) => {
	const redshirt = label.startsWith(REDSHIRT_PREFIX);
	const base = redshirt ? label.slice(REDSHIRT_PREFIX.length) : label;
	const short = CLASS_SHORT[base] ?? base;
	return redshirt ? `${REDSHIRT_PREFIX}${short}` : short;
};

// The flag sits after the name and only shows on hover or once set, so an unwatched board reads clean
const Name = ({ row }: { row: Row }) => (
	<span className="cp-name cp-prospect">
		<span className="cp-disc">
			<ProgramMark abbrev={row.program.abbrev} name={row.program.name} />
		</span>
		<span>
			<PlayerLink pid={row.pid} name={row.name} />
			<Text tone="sub">
				{fill(BOARD.playerSub, {
					classLabel: shortClass(row.classLabel),
					age: row.age,
				})}
			</Text>
		</span>
		<WatchBlock pid={row.pid} defaultWatch={row.watch} />
	</span>
);

// The cell names the most likely tier and the hover gives the scouts' range, without underlining every cell
const Role = ({ role, unknownTip }: { role: Span; unknownTip: string }) =>
	role ? (
		<span title={roleTitle(role)}>{roleText(role)}</span>
	) : (
		<Text tone="muted" title={unknownTip}>
			{UNKNOWN_RATING_TEXT}
		</Text>
	);

// The role the scouts see now, as the draft board reads it, so a program page and the board never differ
export const CurrentRole = ({ role }: { role: Span }) => (
	<Role role={role} unknownTip={BOARD.noRoleTip} />
);

const Projection = ({ row }: { row: Row }) => (
	<>
		{row.round}
		<Text tone="sub">{standingText(row.standing)}</Text>
	</>
);

const Position = ({ row }: { row: Row }) => (
	<>
		{row.pos}
		<Text tone="sub">
			<Height inches={row.heightInches} />
			{BOARD.statSeparator}
			<Weight pounds={row.weight} />
		</Text>
	</>
);

const unitText = (unit: string) => STAT_UNITS[unit] ?? unit.toUpperCase();

// One inline line, "23 TKL · 6 TFL · 1 SK", and a dash for a lineman with nothing to count
const Production = ({ line }: { line: Row["line"] }) =>
	line.length === 0 ? (
		<Text tone="muted">{BOARD.noStats}</Text>
	) : (
		<span className="cp-production">
			{line.map((pair, i) => (
				<Fragment key={pair.unit}>
					{i > 0 ? BOARD.statSeparator : null}
					<b>{pair.value}</b> {unitText(pair.unit)}
				</Fragment>
			))}
		</span>
	);

export const BOARD_COLUMNS: Column<Row>[] = [
	{
		key: "rank",
		label: BOARD.rank,
		align: "left",
		sortable: true,
		cell: (row) => row.rank,
	},
	{
		key: "player",
		label: BOARD.player,
		align: "left",
		sortable: true,
		cell: (row) => <Name row={row} />,
	},
	{
		key: "pos",
		label: BOARD.pos,
		align: "left",
		sortable: true,
		cell: (row) => <Position row={row} />,
	},
	{
		key: "role",
		label: BOARD.role,
		align: "left",
		sortable: true,
		cell: (row) => <CurrentRole role={row.role} />,
	},
	{
		key: "potentialRole",
		label: BOARD.potentialRole,
		align: "left",
		sortable: true,
		cell: (row) => (
			<Role role={row.potentialRole} unknownTip={UNKNOWN_POT_TITLE} />
		),
	},
	{
		key: "round",
		label: BOARD.projection,
		align: "left",
		cell: (row) => <Projection row={row} />,
	},
	{
		key: "line",
		label: BOARD.season,
		align: "left",
		cell: (row) => <Production line={row.line} />,
	},
];

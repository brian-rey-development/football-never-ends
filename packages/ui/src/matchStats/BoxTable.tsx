import type { ReactNode } from "react";
import type { MatchSide } from "../match/MatchParts.tsx";
import { TeamInk } from "../match/MatchParts.tsx";

export type BoxColumn = { key: string; label: ReactNode; lead?: boolean };

export type BoxPlayerRow = {
	key: string | number;
	href: string;
	name: string;
	pos: string;
	cells: readonly (string | number)[];
};

export type BoxTotal = { label: string; cells: readonly (string | number)[] };

export type BoxMore = {
	label: string;
	expanded: boolean;
	onToggle: () => void;
};

export type BoxLogo = { imgURL?: string; title: string; abbrev: string };

// The page of box score tables, one panel per stat group
export const BoxStack = ({ children }: { children: ReactNode }) => (
	<div className="mc-box">{children}</div>
);

// The line score beside the scoring summary at the top of the box score
export const BoxTop = ({ children }: { children: ReactNode }) => (
	<div className="mc-box-top">{children}</div>
);

// Both teams' tables of one stat group side by side
export const BoxPair = ({ children }: { children: ReactNode }) => (
	<div className="mc-box-pair">{children}</div>
);

const BoxLogoMark = ({ logo }: { logo: BoxLogo }) =>
	logo.imgURL ? (
		<img
			className="mc-box-logo"
			src={logo.imgURL}
			alt={logo.title}
			title={logo.title}
		/>
	) : (
		<TeamInk>{logo.abbrev}</TeamInk>
	);

const cellsOf = (
	columns: readonly BoxColumn[],
	cells: readonly (string | number)[],
) =>
	columns.map((column, i) => (
		<td key={column.key} className={column.lead ? "lead" : undefined}>
			{cells[i]}
		</td>
	));

type BoxBodyProps = {
	columns: readonly BoxColumn[];
	rows: readonly BoxPlayerRow[];
	none: string;
};

const BoxPlayerLine = ({
	columns,
	row,
}: {
	columns: readonly BoxColumn[];
	row: BoxPlayerRow;
}) => (
	<tr>
		<td className="l">
			<a href={row.href}>{row.name}</a> <span className="pos">{row.pos}</span>
		</td>
		{cellsOf(columns, row.cells)}
	</tr>
);

const BoxBody = ({ columns, rows, none }: BoxBodyProps) => (
	<tbody>
		{rows.length === 0 ? (
			<tr>
				<td className="l none" colSpan={columns.length + 1}>
					{none}
				</td>
			</tr>
		) : (
			rows.map((row) => (
				<BoxPlayerLine key={row.key} columns={columns} row={row} />
			))
		)}
	</tbody>
);

const BoxHead = ({
	logo,
	columns,
}: {
	logo: BoxLogo;
	columns: readonly BoxColumn[];
}) => (
	<thead>
		<tr>
			<th className="l">
				<BoxLogoMark logo={logo} />
			</th>
			{columns.map((column) => (
				<th key={column.key} className={column.lead ? "lead" : undefined}>
					{column.label}
				</th>
			))}
		</tr>
	</thead>
);

const BoxFoot = ({
	columns,
	total,
}: {
	columns: readonly BoxColumn[];
	total: BoxTotal;
}) => (
	<tfoot>
		<tr>
			<td className="l">{total.label}</td>
			{cellsOf(columns, total.cells)}
		</tr>
	</tfoot>
);

const BoxMoreButton = ({ more }: { more: BoxMore }) => (
	<button
		type="button"
		className="mc-more"
		aria-expanded={more.expanded}
		onClick={more.onToggle}
	>
		{more.label}
	</button>
);

type BoxTableProps = {
	side: MatchSide;
	logo: BoxLogo;
	columns: readonly BoxColumn[];
	rows: readonly BoxPlayerRow[];
	total?: BoxTotal;
	none: string;
	more?: BoxMore;
};

// One team's players for one stat group, with the team line at the foot and a control that opens a long list
export const BoxTable = ({
	side,
	logo,
	columns,
	rows,
	total,
	none,
	more,
}: BoxTableProps) => (
	<div className={`ds-table-wrap t${side}`}>
		<table className="mc-box-t">
			<BoxHead logo={logo} columns={columns} />
			<BoxBody columns={columns} rows={rows} none={none} />
			{total ? <BoxFoot columns={columns} total={total} /> : null}
		</table>
		{more ? <BoxMoreButton more={more} /> : null}
	</div>
);

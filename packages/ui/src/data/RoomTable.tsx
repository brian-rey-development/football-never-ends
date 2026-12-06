import { signed } from "@fne/kernel";
import clsx from "clsx";
import type {
	ButtonHTMLAttributes,
	CSSProperties,
	HTMLAttributes,
	InputHTMLAttributes,
	ReactNode,
	Ref,
	SelectHTMLAttributes,
	TdHTMLAttributes,
} from "react";
import { Select } from "../controls/Controls.tsx";
import { Icon } from "../text/Icon.tsx";
import { Text, type TextTone } from "../text/Text.tsx";
import { Tip } from "../text/Tip.tsx";

type CellKind = "handle" | "pick";

type CellAlign = "left" | "right";

const KIND_CLASS: Record<CellKind, string> = {
	handle: "ds-handle",
	pick: "ds-pick-col",
};

const cellClass = (align: CellAlign | undefined, kind: CellKind | undefined) =>
	clsx(align === "left" && "ds-left", kind && KIND_CLASS[kind]);

export type RoomColumn = {
	key: string;
	label: ReactNode;
	tip?: ReactNode;
	align?: CellAlign;
	kind?: CellKind;
};

// The head of a table whose body is built row by row, such as one whose rows are dragged between groups. A handle or pick column carries its label for screen readers only
export const RoomHead = ({ columns }: { columns: RoomColumn[] }) => (
	<thead>
		<tr>
			{columns.map((col) => (
				<th key={col.key} className={cellClass(col.align, col.kind)}>
					{col.tip ? <Tip tip={col.tip}>{col.label}</Tip> : col.label}
				</th>
			))}
		</tr>
	</thead>
);

export const RoomCell = ({
	align,
	kind,
	...rest
}: TdHTMLAttributes<HTMLTableCellElement> & {
	align?: CellAlign;
	kind?: CellKind;
}) => <td className={cellClass(align, kind)} {...rest} />;

type RoomRowProps = HTMLAttributes<HTMLTableRowElement> & {
	ref?: Ref<HTMLTableRowElement>;
	// Kept for the record but needing no decision, such as a prospect already drafted
	faded?: boolean;
	// Already placed, such as a prospect on the board
	placed?: boolean;
	// Can be picked up
	grab?: boolean;
	// Being carried, so the row it left steps back
	lifted?: boolean;
	dragging?: boolean;
};

const rowClass = ({ faded, placed, grab, lifted, dragging }: RoomRowProps) =>
	clsx(
		faded && "ds-row-faded",
		placed && "ds-row-placed",
		grab && "ds-row-grab",
		lifted && "ds-row-lifted",
		dragging && "ds-dragging",
	);

export const RoomRow = ({
	faded,
	placed,
	grab,
	lifted,
	dragging,
	className,
	...rest
}: RoomRowProps) => (
	<tr
		className={clsx(
			rowClass({ faded, placed, grab, lifted, dragging }),
			className,
		)}
		{...rest}
	/>
);

type HandleProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "ref"> & {
	ref?: Ref<HTMLButtonElement>;
	label: string;
};

// The grip a row is dragged by, which also takes the keyboard
export const RoomHandle = ({ label, ...rest }: HandleProps) => (
	<td className="ds-handle">
		<button type="button" aria-label={label} {...rest}>
			<Icon name="selector" />
		</button>
	</td>
);

const mixStyle = (mix: string) => ({ "--ds-mix": mix }) as CSSProperties;

// A band that opens a group of rows with a bar on its left edge, strongest for the first group. It is also a place to drop a row, which tints it
type GroupBandProps = {
	ref?: Ref<HTMLTableRowElement>;
	over: boolean;
	mix: string;
	span: number;
	children: ReactNode;
};

export const GroupBand = ({
	ref,
	over,
	mix,
	span,
	children,
}: GroupBandProps) => (
	<tr
		ref={ref}
		className={clsx("ds-group-band", over && "ds-group-band-over")}
		style={mixStyle(mix)}
	>
		<td colSpan={span}>
			<div className="ds-group-band-head">{children}</div>
		</td>
	</tr>
);

// A name the user can rewrite in place, which looks like text until it is hovered or focused
export const InlineName = (props: InputHTMLAttributes<HTMLInputElement>) => (
	<input className="ds-inline-name" {...props} />
);

export const BandCount = ({ children }: { children: ReactNode }) => (
	<span className="ds-group-band-count">{children}</span>
);

// What an empty group shows, and where a row can still be dropped into it
type DropSlotProps = {
	ref?: Ref<HTMLTableRowElement>;
	over: boolean;
	span: number;
	children: ReactNode;
};

export const DropSlot = ({ ref, over, span, children }: DropSlotProps) => (
	<tr ref={ref} className="ds-drop-row">
		<td colSpan={span}>
			<div className={clsx("ds-drop-slot", over && "ds-drop-slot-over")}>
				{children}
			</div>
		</td>
	</tr>
);

// A rank with how far it sits from another ranking, signed and colored by direction
const shiftClass = (shift: number) =>
	clsx(
		"ds-rank-shift-mark",
		shift > 0 && "ds-rank-shift-up",
		shift < 0 && "ds-rank-shift-down",
	);

export const RankShift = ({
	rank,
	shift,
}: {
	rank: ReactNode;
	shift: number | undefined;
}) => (
	<span className="ds-rank-shift">
		{rank}
		{shift === undefined ? null : (
			<span className={shiftClass(shift)}>{signed(shift)}</span>
		)}
	</span>
);

// A select small enough for a table cell, or as wide as the field it labels with block
export const CompactSelect = ({
	block,
	className,
	...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { block?: boolean }) => (
	<Select
		className={clsx(block ? "ds-select-block" : "ds-select-compact", className)}
		{...rest}
	/>
);

// A line under a name in a row, cut short instead of widening the row
export const RowNote = ({
	tone,
	children,
}: {
	tone?: TextTone;
	children: ReactNode;
}) => (
	<Text tone={tone} className="ds-row-note">
		{children}
	</Text>
);

export const RowTag = ({ children }: { children: ReactNode }) => (
	<span className="ds-row-tag">{children}</span>
);

// Puts a row somewhere, as a round button, and the mark that replaces it once it is there
export const AddMark = ({
	label,
	onClick,
}: {
	label: string;
	onClick: () => void;
}) => (
	<button
		type="button"
		className="ds-add-mark"
		aria-label={label}
		onClick={onClick}
	>
		<Icon name="plus" />
	</button>
);

export const PlacedMark = ({ label }: { label: string }) => (
	<span className="ds-placed-mark">
		<Icon name="check" label={label} />
	</span>
);

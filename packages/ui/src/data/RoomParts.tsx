import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";

// Two panels side by side that scroll on their own and stay level, so one list is always in view beside the other. The wide side takes more room, and the panels stack on a narrow screen
export const Workspace = ({
	wide,
	children,
}: {
	wide?: boolean;
	children: ReactNode;
}) => (
	<div className={clsx("ds-workspace", wide && "ds-workspace-wide")}>
		{children}
	</div>
);

// The line under a panel's list, with its hint and the pager
export const PanelFoot = ({ children }: { children: ReactNode }) => (
	<div className="ds-panel-foot">{children}</div>
);

// Filters that sit under a panel's title and start at its left edge, the search on a row of its own and the filters beneath
export const PanelFilters = ({ children }: { children: ReactNode }) => (
	<div className="ds-panel-filters">{children}</div>
);

// The bar above the rows of a flush panel that says how many are picked and what to do with them
export const SelectionBar = ({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) => (
	<div className="ds-selection-bar">
		<span>{label}</span>
		{children}
	</div>
);

// A name that opens something, dressed as the table's player link
export const NameButton = ({
	onClick,
	children,
}: {
	onClick: () => void;
	children: ReactNode;
}) => (
	<button type="button" className="ds-name-button" onClick={onClick}>
		{children}
	</button>
);

// What follows the pointer while a row is carried
export const DragGhost = ({ children }: { children: ReactNode }) => (
	<span className="ds-drag-ghost">{children}</span>
);

// One column per pick in draft order, each under a bar that fades toward the line color as the mix falls
export const PickStrip = ({ children }: { children: ReactNode }) => (
	<ol className="ds-pick-strip">{children}</ol>
);

export const PickColumn = ({
	mix,
	round,
	number,
	status,
	from,
}: {
	mix: string;
	round: string;
	number: string;
	status: ReactNode;
	from?: ReactNode;
}) => (
	<li className="ds-pick-column" style={{ "--ds-mix": mix } as CSSProperties}>
		<span className="ds-pick-round">{round}</span>
		<span className="ds-pick-number">{number}</span>
		{status}
		{from ? <span className="ds-pick-from">{from}</span> : null}
	</li>
);

// The stack of a side sheet's parts, with the scouted band drawn over its whole scale
export const SheetStack = ({ children }: { children: ReactNode }) => (
	<div className="ds-sheet-stack">{children}</div>
);

export const SheetIntro = ({
	eyebrow,
	title,
	children,
}: {
	eyebrow: string;
	title: string;
	children?: ReactNode;
}) => (
	<header className="ds-sheet-intro">
		<span className="ds-sheet-eyebrow">{eyebrow}</span>
		<h2 className="ds-sheet-name">{title}</h2>
		{children}
	</header>
);

// A control with its name above it
export const LabeledField = ({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) => (
	<label className="ds-labeled">
		<span>{label}</span>
		{children}
	</label>
);

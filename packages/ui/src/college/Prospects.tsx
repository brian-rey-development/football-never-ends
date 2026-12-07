import { Fragment, type ReactNode } from "react";

// A table of prospects read as a ranked list, with taller rows split by a soft rule, and each name's watch flag showing only on hover or once set
export const ProspectBoard = ({ children }: { children: ReactNode }) => (
	<div className="cp-board">{children}</div>
);

type CellProps = { mark: ReactNode; children: ReactNode };

// A prospect's name and the line under it, after the school's mark on a disc and before the watch flag
export const ProspectCell = ({
	mark,
	flag,
	children,
}: CellProps & { flag: ReactNode }) => (
	<span className="cp-name cp-prospect">
		<span className="cp-disc">{mark}</span>
		<span>{children}</span>
		{flag}
	</span>
);

// A leader's name beside the school's mark, which may break in a narrow panel so the table never scrolls sideways for it
export const LeaderCell = ({ mark, children }: CellProps) => (
	<span className="cp-name col-leader">
		{mark}
		<span>{children}</span>
	</span>
);

export type ProductionPart = { value: ReactNode; unit: string };

// One inline line of a season's counting stats such as "23 TKL · 6 TFL", with the figures in the ink and the units softer
export const ProductionLine = ({
	parts,
	separator,
}: {
	parts: readonly ProductionPart[];
	separator: string;
}) => (
	<span className="cp-production">
		{parts.map((part, i) => (
			<Fragment key={part.unit}>
				{i > 0 ? separator : null}
				<b>{part.value}</b> {part.unit}
			</Fragment>
		))}
	</span>
);

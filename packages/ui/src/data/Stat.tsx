import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { Tip } from "../text/Tip.tsx";

export type StatItem = {
	label: string;
	value: ReactNode;
	note?: ReactNode;
	tip?: ReactNode;
	bar?: ReactNode;
};

export type StatSize = "md" | "sm";

const SIZE_CLASS: Record<StatSize, string | undefined> = {
	md: undefined,
	sm: "ds-stats-sm",
};

const PHONE_CLASS = { two: "ds-stats-phone-two", keep: "ds-stats-phone-keep" };

const Label = ({ label, tip }: Pick<StatItem, "label" | "tip">) =>
	tip ? <Tip tip={tip}>{label}</Tip> : label;

// More fixed columns than this crush their labels into each other on a phone, so the grid folds to this many there
const PHONE_COLUMNS = 3;

// Label above value above note. Every key figure in the game uses this, so a label always sits right over its number
export const StatGrid = ({
	items,
	size = "md",
	columns,
	phone,
}: {
	items: StatItem[];
	size?: StatSize;
	columns?: number;
	// How fixed columns behave on a phone: two per row, or all kept on one line at a smaller figure
	phone?: "two" | "keep";
}) => (
	<dl
		className={clsx(
			"ds-stats",
			SIZE_CLASS[size],
			columns && "ds-stats-cols",
			columns && columns > PHONE_COLUMNS && "ds-stats-many",
			phone && PHONE_CLASS[phone],
		)}
		style={columns ? ({ "--ds-cols": columns } as CSSProperties) : undefined}
	>
		{items.map((item, i) => (
			// Two figures can share a label, such as two picks in one round
			<div key={`${i}:${item.label}`} className="ds-stat">
				<dt>
					<Label label={item.label} tip={item.tip} />
				</dt>
				<dd className="ds-stat-value">{item.value}</dd>
				{item.bar ? <dd className="ds-stat-bar">{item.bar}</dd> : null}
				{item.note ? <dd className="ds-stat-note">{item.note}</dd> : null}
			</div>
		))}
	</dl>
);

export type KeyValuesLayout = "list" | "row";

const KeyValueLines = ({ items }: { items: StatItem[] }) => (
	<dl className="ds-kv">
		{items.map((item) => (
			<div key={item.label}>
				<dt>
					<Label label={item.label} tip={item.tip} />
					{item.note ? <span className="ds-kv-note">{item.note}</span> : null}
				</dt>
				<dd>{item.value}</dd>
			</div>
		))}
	</dl>
);

// A key and value on one line, for long lists of secondary figures inside a panel. The row layout sets the same pairs side by side as figures, name over number, for the few headline numbers of one block
export const KeyValues = ({
	items,
	layout = "list",
}: {
	items: StatItem[];
	layout?: KeyValuesLayout;
}) =>
	layout === "row" ? (
		<StatGrid items={items} />
	) : (
		<KeyValueLines items={items} />
	);

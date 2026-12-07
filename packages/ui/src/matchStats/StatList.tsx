import clsx from "clsx";
import type { ReactNode } from "react";

export type MatchStatItem = {
	key: string;
	label: ReactNode;
	value: ReactNode;
	sub?: ReactNode;
};

// A row of headline numbers, each with its name above and an optional line below
export const KpiList = ({
	items,
	size,
}: {
	items: readonly MatchStatItem[];
	size: "lg" | "md";
}) => (
	<dl className={clsx("mc-kpis", size)}>
		{items.map((item) => (
			<div key={item.key}>
				<dt>{item.label}</dt>
				<dd>{item.value}</dd>
				{item.sub ? <dd className="sub">{item.sub}</dd> : null}
			</div>
		))}
	</dl>
);

// Names and values in a compact list, for the facts of one block
export const KeyValueList = ({
	items,
}: {
	items: readonly MatchStatItem[];
}) => (
	<dl className="mc-kv">
		{items.map((item) => (
			<div key={item.key}>
				<dt>{item.label}</dt>
				<dd>{item.value}</dd>
			</div>
		))}
	</dl>
);

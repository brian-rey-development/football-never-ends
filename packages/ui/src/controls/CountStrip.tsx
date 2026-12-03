import { fill, uiStrings } from "../host.ts";
import clsx from "clsx";
import type { ReactNode } from "react";

export type CountItem = {
	id: string;
	label: string;
	count: number;
	target: number;
};

const PIP_CLASS = {
	filled: "ds-pip",
	open: "ds-pip ds-pip-open",
	extra: "ds-pip ds-pip-extra",
} as const;

// One pip per spot: filled up to the count, hollow for a missing player, marked for one over the target. The figure beside it says the same in numbers, so color is never the only signal
const Pips = ({ count, target }: { count: number; target: number }) => (
	<span className="ds-pips" aria-hidden="true">
		{Array.from({ length: Math.max(count, target) }, (_, i) => (
			<i
				key={i}
				className={
					i >= target
						? PIP_CLASS.extra
						: i < count
							? PIP_CLASS.filled
							: PIP_CLASS.open
				}
			/>
		))}
	</span>
);

const offTarget = ({ count, target }: CountItem) => count !== target;

export const CountButton = ({
	item,
	active,
	onSelect,
}: {
	item: CountItem;
	active: boolean;
	onSelect: (id: string) => void;
}) => (
	<button
		type="button"
		className={clsx(
			"ds-count",
			active && "ds-count-active",
			offTarget(item) && "ds-count-off",
		)}
		aria-pressed={active}
		aria-label={fill(uiStrings().countStrip.summary, {
			label: item.label,
			count: item.count,
			target: item.target,
		})}
		onClick={() => onSelect(item.id)}
	>
		<span className="ds-count-label">{item.label}</span>
		<Pips count={item.count} target={item.target} />
		<span className="ds-count-value">
			{item.count}/{item.target}
		</span>
	</button>
);

// Counts against targets in named groups, such as a roster against its depth needs. Each count is a button, so the strip doubles as a filter
export const CountStrip = ({
	groups,
	active,
	onSelect,
	label,
}: {
	groups: { id: string; label: ReactNode; items: CountItem[] }[];
	active: string | undefined;
	onSelect: (id: string) => void;
	label: string;
}) => (
	<div className="ds-countstrip" role="group" aria-label={label}>
		{groups.map((group) => (
			<div key={group.id} className="ds-countgroup">
				<span className="ds-countgroup-label">{group.label}</span>
				{group.items.map((item) => (
					<CountButton
						key={item.id}
						item={item}
						active={item.id === active}
						onSelect={onSelect}
					/>
				))}
			</div>
		))}
	</div>
);

import type { KeyboardEvent, ReactNode } from "react";

export type Option<T extends string> = { id: T; label: ReactNode };

const STEP: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

// Arrow keys move the selection along the tab list, as the WAI-ARIA tabs pattern expects
const arrowTo = <T extends string>(
	e: KeyboardEvent,
	items: Option<T>[],
	value: T,
	onChange: (id: T) => void,
) => {
	const step = STEP[e.key];
	if (step === undefined) {
		return;
	}
	const index = items.findIndex((item) => item.id === value);
	const next = items[(index + step + items.length) % items.length];
	if (next) {
		e.preventDefault();
		onChange(next.id);
		const tabs =
			e.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
				"[role=tab]",
			) ?? [];
		tabs[items.indexOf(next)]?.focus();
	}
};

// Switches between the sections of one page
export const Tabs = <T extends string>({
	items,
	value,
	onChange,
	label,
}: {
	items: Option<T>[];
	value: T;
	onChange: (id: T) => void;
	label: string;
}) => (
	<div role="tablist" aria-label={label} className="ds-tabs">
		{items.map((item) => (
			<button
				key={item.id}
				type="button"
				role="tab"
				aria-selected={item.id === value}
				tabIndex={item.id === value ? 0 : -1}
				onClick={() => onChange(item.id)}
				onKeyDown={(e) => arrowTo(e, items, value, onChange)}
			>
				{item.label}
			</button>
		))}
	</div>
);

// Picks one view of the same data inside a panel: a split, a team, a filter
export const Segmented = <T extends string>({
	items,
	value,
	onChange,
	label,
}: {
	items: Option<T>[];
	value: T;
	onChange: (id: T) => void;
	label: string;
}) => (
	<div role="group" aria-label={label} className="ds-seg">
		{items.map((item) => (
			<button
				key={item.id}
				type="button"
				aria-pressed={item.id === value}
				onClick={() => onChange(item.id)}
			>
				{item.label}
			</button>
		))}
	</div>
);

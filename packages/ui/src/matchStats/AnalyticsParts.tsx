import type { ReactNode } from "react";

// The analytics tab, a head with its filters, a snapshot and the modules
export const AnalyticsPage = ({ children }: { children: ReactNode }) => (
	<div className="mc-analytics">{children}</div>
);

// The title and the line saying what is shown, with the filter controls on the right
export const AnalyticsHead = ({
	title,
	subtitle,
	children,
}: {
	title: string;
	subtitle: string;
	children: ReactNode;
}) => (
	<header className="mc-an-head">
		<div>
			<h2>{title}</h2>
			<p>{subtitle}</p>
		</div>
		<div className="mc-an-controls">{children}</div>
	</header>
);

type MatchOption<K extends string> = readonly [K, string];

type MatchSelectProps<K extends string> = {
	label: string;
	value: K;
	options: readonly MatchOption<K>[];
	onChange: (value: K) => void;
};

const findOption = <K extends string>(
	options: readonly MatchOption<K>[],
	raw: string,
) => options.find(([key]) => key === raw);

const MatchOptions = <K extends string>({
	options,
}: {
	options: readonly MatchOption<K>[];
}) =>
	options.map(([key, text]) => (
		<option key={key} value={key}>
			{text}
		</option>
	));

// A filter that picks one of a few named options
export const MatchSelect = <K extends string>({
	label,
	value,
	options,
	onChange,
}: MatchSelectProps<K>) => (
	<select
		className="mc-select"
		aria-label={label}
		value={value}
		onChange={(e) => {
			const next = findOption(options, e.currentTarget.value);
			if (next) {
				onChange(next[0]);
			}
		}}
	>
		<MatchOptions options={options} />
	</select>
);

// The modules of the analytics tab, in a grid that stacks on a narrow screen
export const ModuleGrid = ({ children }: { children: ReactNode }) => (
	<div className="mc-modules">{children}</div>
);

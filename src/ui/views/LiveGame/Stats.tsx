import type { ReactNode } from "react";
import { Term } from "./Hint.tsx";

export type Stat = {
	label: string;
	value: ReactNode;
	tip?: string;
	sub?: ReactNode;
};

const Label = ({ stat }: { stat: Stat }) =>
	stat.tip ? <Term tip={stat.tip}>{stat.label}</Term> : <>{stat.label}</>;

export const Kpis = ({
	stats,
	size = "md",
}: {
	stats: readonly Stat[];
	size?: "lg" | "md";
}) => (
	<dl className={`mc-kpis ${size}`}>
		{stats.map((stat) => (
			<div key={stat.label}>
				<dt>
					<Label stat={stat} />
				</dt>
				<dd>{stat.value}</dd>
				{stat.sub ? <dd className="sub">{stat.sub}</dd> : null}
			</div>
		))}
	</dl>
);

export const KeyValues = ({ stats }: { stats: readonly Stat[] }) => (
	<dl className="mc-kv">
		{stats.map((stat) => (
			<div key={stat.label}>
				<dt>
					<Label stat={stat} />
				</dt>
				<dd>{stat.value}</dd>
			</div>
		))}
	</dl>
);

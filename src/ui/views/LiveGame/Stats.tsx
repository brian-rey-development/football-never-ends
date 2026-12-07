import type { ReactNode } from "react";
import { KeyValues as KeyValueRows, type StatItem } from "@fne/ui";

export type Stat = {
	label: string;
	value: ReactNode;
	tip?: string;
	sub?: ReactNode;
};

const itemOf = (stat: Stat): StatItem => ({
	label: stat.label,
	value: stat.value,
	tip: stat.tip,
	note: stat.sub,
});

export const Kpis = ({ stats }: { stats: readonly Stat[] }) => (
	<KeyValueRows items={stats.map(itemOf)} layout="row" />
);

export const KeyValues = ({ stats }: { stats: readonly Stat[] }) => (
	<KeyValueRows items={stats.map(itemOf)} />
);

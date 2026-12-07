import type { ReactNode } from "react";
import { KeyValueList, KpiList, type MatchStatItem } from "@fne/ui";
import { Term } from "./Hint.tsx";

export type Stat = {
	label: string;
	value: ReactNode;
	tip?: string;
	sub?: ReactNode;
};

const itemOf = (stat: Stat): MatchStatItem => ({
	key: stat.label,
	label: stat.tip ? <Term tip={stat.tip}>{stat.label}</Term> : stat.label,
	value: stat.value,
	sub: stat.sub,
});

export const Kpis = ({
	stats,
	size = "md",
}: {
	stats: readonly Stat[];
	size?: "lg" | "md";
}) => <KpiList items={stats.map(itemOf)} size={size} />;

export const KeyValues = ({ stats }: { stats: readonly Stat[] }) => (
	<KeyValueList items={stats.map(itemOf)} />
);

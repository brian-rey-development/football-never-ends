import { signed } from "@fne/kernel";
import type { ReactNode } from "react";
import type { FootballAnalytics } from "@fne/football";
import {
	EntityHeader,
	StatGrid,
	TeamMark,
	type MarkTeam,
	type StatItem,
} from "@fne/ui";
import { epa, rankText } from "./format.ts";
import { copy, fill } from "../../copy.ts";

const EFFICIENCY = {
	epa: { label: copy.gameShared.stats.epaPerPlay, format: epa },
	yards: {
		label: copy.terms.yardsPerPlay.label,
		format: (value: number) => value.toFixed(1),
	},
};

const efficiencyItems = ({
	kind,
	offense,
	defense,
}: FootballAnalytics["header"]["efficiency"]): StatItem[] => [
	{
		label: EFFICIENCY[kind].label,
		value: EFFICIENCY[kind].format(offense.value),
		note: fill(copy.footballAnalytics.header.onOffense, {
			rank: rankText(offense.rank),
		}),
	},
	{
		label: fill(copy.footballAnalytics.header.allowed, {
			label: EFFICIENCY[kind].label,
		}),
		value: EFFICIENCY[kind].format(defense.value),
		note: fill(copy.footballAnalytics.header.onDefense, {
			rank: rankText(defense.rank),
		}),
	},
];

const items = ({ header }: FootballAnalytics): StatItem[] => [
	{
		label: copy.terms.record.label,
		value: header.record,
		note: fill(copy.footballAnalytics.header.oneScoreNote, {
			record: header.oneScore,
		}),
	},
	{
		label: copy.terms.pointDifferential.label,
		value: signed(header.pointDiff, 0),
	},
	...efficiencyItems(header.efficiency),
	{
		label: copy.footballAnalytics.header.pointsPerDrive,
		value: header.pointsPerDrive.offense.value.toFixed(2),
		note: rankText(header.pointsPerDrive.offense.rank),
	},
	{
		label: copy.footballAnalytics.header.pointsPerDriveAllowed,
		value: header.pointsPerDrive.defense.value.toFixed(2),
		note: rankText(header.pointsPerDrive.defense.rank),
	},
];

export const AnalyticsHeader = ({
	data,
	mark,
	tabs,
	actions,
}: {
	data: FootballAnalytics;
	mark: MarkTeam;
	tabs: ReactNode;
	actions: ReactNode;
}) => (
	<EntityHeader
		media={<TeamMark team={mark} size="xl" />}
		context={fill(copy.footballAnalytics.context, { season: data.season })}
		title={`${data.team.region} ${data.team.name}`}
		summary={<StatGrid items={items(data)} />}
		actions={actions}
		tabs={tabs}
	/>
);

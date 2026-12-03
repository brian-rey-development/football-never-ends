import { clusteredShare } from "./stats.ts";
import type { Metric, Play } from "./types.ts";

const GROUP = "Red zone";
export const RED_ZONE_YARDS = 20;

type Trip = { team: string; redZone: boolean; goalToGo: boolean; td: boolean };

const tripOf = (plays: readonly Play[]): Trip => ({
	team: plays[0]!.team,
	redZone: plays.some((p) => p.yardsToGoal <= RED_ZONE_YARDS),
	goalToGo: plays.some((p) => p.toGo >= p.yardsToGoal),
	td: plays.some((p) => p.td),
});

export const tripsOf = (plays: readonly Play[]): Trip[] => {
	const byDrive = new Map<string, Play[]>();
	for (const play of plays) {
		byDrive.set(play.drive, [...(byDrive.get(play.drive) ?? []), play]);
	}
	return [...byDrive.values()].map(tripOf);
};

const tdShare = (trips: readonly Trip[]) =>
	clusteredShare(
		trips,
		(t) => t.team,
		(t) => t.td,
	);

export const RED_ZONE_METRICS: Metric[] = [
	{
		id: "redzone_td_rate",
		label:
			"Red zone trips ending in a touchdown (drives with a snap inside the 20)",
		unit: "pct",
		group: GROUP,
		compute: ({ plays }) => tdShare(tripsOf(plays).filter((t) => t.redZone)),
	},
	{
		id: "goal_to_go_td_rate",
		label: "Goal-to-go trips ending in a touchdown",
		unit: "pct",
		group: GROUP,
		compute: ({ plays }) => tdShare(tripsOf(plays).filter((t) => t.goalToGo)),
	},
	{
		id: "two_point_success",
		label: "Two-point conversion success",
		unit: "pct",
		group: GROUP,
		compute: ({ twoPoints }) =>
			clusteredShare(
				twoPoints,
				(t) => t.team,
				(t) => t.success,
			),
	},
];

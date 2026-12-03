import { copy } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import type { RosterPlayer } from "@fne/football";
import {
	Table,
	EmptyState,
	Panel,
	StatGrid,
	type Column,
	type StatItem,
} from "@fne/ui";

type Injured = RosterPlayer & { injury: NonNullable<RosterPlayer["injury"]> };

const isInjured = (p: RosterPlayer): p is Injured => p.injury !== undefined;

const COLUMNS: Column<Injured>[] = [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		cell: (p) => <PlayerCell pid={p.pid} name={p.name} sub={[p.pos]} />,
	},
	{
		key: "injury",
		label: copy.players.shared.injury,
		align: "left",
		cell: (p) => p.injury.type,
	},
	{
		key: "out",
		label: copy.roster.injuryReport.gamesOut,
		cell: (p) => p.injury.gamesRemaining,
	},
];

const summary = (players: RosterPlayer[], injured: Injured[]): StatItem[] => [
	{ label: copy.roster.injuryReport.outNow, value: injured.length },
	{
		label: copy.roster.injuryReport.gamesLost,
		value: players.reduce((sum, p) => sum + p.gamesMissed, 0),
	},
];

// Who is out and for how long, longest absence first, so the medical policy beside it has its context
export const InjuryReport = ({ players }: { players: RosterPlayer[] }) => {
	const injured = players
		.filter(isInjured)
		.toSorted((a, b) => b.injury.gamesRemaining - a.injury.gamesRemaining);
	return (
		<Panel title={copy.roster.injuryReport.title}>
			<StatGrid items={summary(players, injured)} size="sm" columns={2} />
			{injured.length > 0 ? (
				<Table columns={COLUMNS} rows={injured} rowKey={(p) => p.pid} dense />
			) : (
				<EmptyState>{copy.roster.injuryReport.empty}</EmptyState>
			)}
		</Panel>
	);
};

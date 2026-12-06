import type { View } from "@fne/contract";
import { useLocal } from "../../util/local.ts";
import {
	draftPickColumns,
	gameColumns,
	teamSeasonColumns,
	type DraftPickNote,
	type GameNote,
	type TeamSeasonNote,
} from "./columns.tsx";
import { NotesPanel } from "./NotesPanel.tsx";
import { playerColumns, type PlayerNote } from "./playerColumns.tsx";

type Of<T extends View<"notes">["type"]> = Extract<View<"notes">, { type: T }>;

const draftPickOrder = (dp: DraftPickNote) => [
	dp.season === "fantasy" || dp.season === "expansion" ? 0 : dp.season,
	dp.round,
	dp.pick > 0 ? dp.pick : (dp.projectedPick ?? 0),
	dp.powerRanking,
];

const byDraftOrder = (a: DraftPickNote, b: DraftPickNote) => {
	const [orderA, orderB] = [draftPickOrder(a), draftPickOrder(b)];
	return orderA.map((value, i) => value - (orderB[i] ?? 0)).find(Boolean) ?? 0;
};

export const DraftPickNotes = ({ draftPicks }: Of<"draftPick">) => {
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	return (
		<NotesPanel
			type="draftPick"
			rows={draftPicks.toSorted(byDraftOrder)}
			columns={draftPickColumns(!challengeNoRatings)}
			rowKey={(dp) => dp.dpid}
			searchText={(dp: DraftPickNote) =>
				`${dp.season} ${dp.originalAbbrev} ${dp.note ?? ""}`
			}
			initialSort={{ key: "year", dir: "asc" }}
		/>
	);
};

export const GameNotes = ({ games }: Of<"game">) => (
	<NotesPanel
		type="game"
		rows={games}
		columns={gameColumns}
		rowKey={(game) => game.gid}
		searchText={(game: GameNote) =>
			`${game.season} ${game.home.abbrev} ${game.away.abbrev} ${game.note ?? ""}`
		}
		initialSort={{ key: "season", dir: "asc" }}
	/>
);

export const TeamNotes = ({ teams, ties, otl, usePts }: Of<"teamSeason">) => {
	const { userTid } = useLocal(["userTid"]);
	return (
		<NotesPanel
			type="teamSeason"
			rows={teams}
			columns={teamSeasonColumns({ ties, otl, usePts })}
			rowKey={(t) => `${t.tid}-${t.season}`}
			searchText={(t: TeamSeasonNote) =>
				`${t.region} ${t.name} ${t.abbrev} ${t.season} ${t.note ?? ""}`
			}
			initialSort={{ key: "team", dir: "asc" }}
			isSubject={(t) => t.tid === userTid}
		/>
	);
};

export const PlayerNotes = ({ players, collegePlayers }: Of<"player">) => {
	const { challengeNoRatings, phase } = useLocal([
		"challengeNoRatings",
		"phase",
	]);
	const rows: PlayerNote[] = [
		...players.map((p): PlayerNote => ({ kind: "pro", p })),
		...collegePlayers.map((p): PlayerNote => ({ kind: "college", p })),
	];
	return (
		<NotesPanel
			type="player"
			rows={rows}
			columns={playerColumns({ phase, showRatings: !challengeNoRatings })}
			rowKey={(row) => row.p.pid}
			searchText={(row: PlayerNote) =>
				`${row.p.firstName} ${row.p.lastName} ${row.p.note ?? ""}`
			}
			initialSort={{ key: "player", dir: "asc" }}
		/>
	);
};

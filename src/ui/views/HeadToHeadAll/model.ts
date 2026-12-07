import type { View } from "@fne/contract";

export type MatrixView = View<"headToHeadAll">;
export type MatrixTeam = MatrixView["teams"][number];

type Counts = { won: number; lost: number; tied: number; otl: number };
type WinRecord = Counts & { winp: number };
type Records<R extends WinRecord> = ReadonlyMap<number, ReadonlyMap<number, R>>;

// One pair of teams, seen from the side that has won more of the games between them
export type Matchup<R extends WinRecord = WinRecord> = {
	key: string;
	team: MatrixTeam;
	opponent: MatrixTeam;
	record: R;
};

export const gamesOf = ({ won, lost, tied, otl }: Counts) =>
	won + lost + tied + otl;

const leader = <R extends WinRecord>(
	a: MatrixTeam,
	b: MatrixTeam,
	records: Records<R>,
): Matchup<R> | undefined => {
	const ab = records.get(a.tid)?.get(b.tid);
	const ba = records.get(b.tid)?.get(a.tid);
	const aLeads = !ba || (ab !== undefined && ab.winp >= ba.winp);
	const [team, opponent, record] = aLeads ? [a, b, ab] : [b, a, ba];
	return record
		? { key: `${team.tid}-${opponent.tid}`, team, opponent, record }
		: undefined;
};

// Each pair once, so the list is as long as the number of pairs and not twice that
export const matchupsOf = <R extends WinRecord>(
	records: Records<R>,
	teams: readonly MatrixTeam[],
): Matchup<R>[] =>
	teams.flatMap((a, i) =>
		teams.slice(i + 1).flatMap((b) => leader(a, b, records) ?? []),
	);

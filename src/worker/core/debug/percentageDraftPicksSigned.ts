import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import type { Player } from "../../../common/types/player.ts";

type PickCounts = Record<string, { signed: number; total: number }>;

const createPickCounts = () => {
	const counts: PickCounts = {};
	for (let round = 1; round <= g.get("numDraftRounds"); round++) {
		for (let pick = 1; pick <= g.get("numTeams"); pick++) {
			counts[`${round}-${pick}`] = {
				signed: 0,
				total: 0,
			};
		}
	}
	return counts;
};

const countDraftPicks = (players: Player[], counts: PickCounts) => {
	for (const p of players) {
		if (
			p.draft.round >= 1 &&
			p.draft.pick >= 1 &&
			p.draft.year >= g.get("startingSeason")
		) {
			const key = `${p.draft.round}-${p.draft.pick}`;
			counts[key]!.total += 1;
			if (p.draft.tid === p.stats[0]?.tid) {
				counts[key]!.signed += 1;
			}
		}
	}
};

const percentageDraftPicksSigned = async () => {
	const players = await idb.merged.players.getAll();
	const counts = createPickCounts();
	countDraftPicks(players, counts);

	const table: Record<keyof typeof counts, number> = {};
	for (const [key, value] of Object.entries(counts)) {
		table[key] = value.signed / value.total;
	}

	console.table(table);
};

export default percentageDraftPicksSigned;

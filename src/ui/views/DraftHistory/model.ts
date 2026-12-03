import { copy, fill } from "../../copy.ts";
import type { DraftHonors, DraftedPlayer } from "@fne/football";

const times = (n: number, label: string) =>
	n === 0
		? undefined
		: n === 1
			? label
			: fill(copy.draftHistory.honors.multiple, { count: n, label });

export const honorsText = (honors: DraftHonors) =>
	[
		honors.hof ? copy.draftHistory.honors.hof : undefined,
		times(honors.mvp, copy.draftHistory.honors.mvp),
		times(honors.roy, copy.draftHistory.honors.roy),
		times(honors.allLeague, copy.draftHistory.honors.allLeague),
	]
		.filter(Boolean)
		.join(", ");

export const pickText = (dp: Pick<DraftedPlayer, "round" | "pick">) =>
	`${dp.round}-${dp.pick}`;

export const isActive = (p: DraftedPlayer) => p.status.kind !== "retired";

// The class's best career by approximate value. Ties go to the earlier pick, since the list is in draft order
export const bestCareer = (players: readonly DraftedPlayer[]) =>
	players.reduce<DraftedPlayer | undefined>(
		(best, p) => (p.av > (best?.av ?? 0) ? p : best),
		undefined,
	);

export const firstTeams = (players: readonly DraftedPlayer[]) =>
	players.reduce((sum, p) => sum + p.honors.allLeague, 0);

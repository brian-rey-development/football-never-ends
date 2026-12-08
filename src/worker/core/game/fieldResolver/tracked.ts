import type { OffenseScheme } from "../../../../common/executiveTypes.ts";
import type { FieldTrack } from "../../../../common/fieldTrack.ts";
import { createFieldResolver } from "./index.ts";
import { defenseSlots, offenseSlots } from "./slots.ts";
import { toTrack } from "./track.ts";

export type FieldEngine = { playbooks: [OffenseScheme, OffenseScheme] };

// A resolver that also keeps the track of every snap it plays, in the order the play-by-play reports them
export const trackedResolver = (seed: number, { playbooks }: FieldEngine) => {
	const tracks: FieldTrack[] = [];
	const resolver = createFieldResolver({
		seed,
		playbooks,
		onSnap: (outcome, { offense, defense }) => {
			tracks.push(
				toTrack(outcome, {
					offense: offenseSlots(offense),
					defense: defenseSlots(defense),
				}),
			);
		},
	});
	return { resolver, tracks };
};

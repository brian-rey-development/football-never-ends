import type { SnapOutcome } from "@fne/field";
import type { SnapInput } from "@fne/football/sim";
import type { OffenseScheme } from "../../../../common/executiveTypes.ts";
import type { FieldTrack } from "../../../../common/fieldTrack.ts";
import { createFieldResolver, type FieldCall } from "./index.ts";
import { defenseSlots, offenseSlots } from "./slots.ts";
import { toTrack } from "./track.ts";

export type FieldEngine = { playbooks: [OffenseScheme, OffenseScheme] };

const trackKeeper = (tracks: FieldTrack[]) => {
	return (outcome: SnapOutcome, { offense, defense }: SnapInput) => {
		const sides = {
			offense: offenseSlots(offense),
			defense: defenseSlots(defense),
		};
		tracks.push(toTrack(outcome, sides));
	};
};

// A resolver that also keeps the track of every snap it plays, in the order the play-by-play reports them
export const trackedResolver = (
	seed: number,
	{ playbooks }: FieldEngine,
	called?: () => FieldCall,
) => {
	const tracks: FieldTrack[] = [];
	const onSnap = trackKeeper(tracks);
	const resolver = createFieldResolver({ seed, playbooks, called, onSnap });
	return { resolver, tracks };
};

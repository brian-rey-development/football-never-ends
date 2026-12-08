import type {
	DCall,
	GameState,
	PlayResult,
	PlaybookEntry,
	ScrimPlay,
} from "../types.ts";
import { drawOffenseArt } from "./scrimmage/art.ts";
import { drawDefenseArt } from "./scrimmage/coverage.ts";
import { lineUp } from "./scrimmage/lineup.ts";
import { setupPass } from "./scrimmage/pass.ts";
import { setupRun } from "./scrimmage/run.ts";

/** Run and pass downs. The order here is the order the random generator is drawn from, so keep it. */
export function mkScrim(
	g: GameState,
	pl: PlaybookEntry,
	dc: DCall,
	mir?: number,
): ScrimPlay {
	const scrim = lineUp(g, pl, dc, mir),
		p = scrim.p;
	drawOffenseArt(scrim);
	drawDefenseArt(scrim);
	p.finish = function (r: PlayResult): void {
		if (p.over) {
			return;
		}
		p.over = true;
		p.res = r;
	};
	if (pl.kind === "run") {
		setupRun(scrim, pl);
	} else {
		setupPass(scrim, pl);
	}
	return p;
}

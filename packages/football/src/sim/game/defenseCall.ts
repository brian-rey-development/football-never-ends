import { drawDefensiveCall, NEUTRAL_DEFENSE_LEAN } from "../defensiveCall.ts";
import type { GameSimHost } from "./host.ts";

export type DefenseCallHost = Pick<
	GameSimHost,
	"field" | "order" | "rng" | "team"
>;

// The coordinator's call is always drawn, so a coach who changes it does not move any later draw
export const callDefense = (sim: DefenseCallHost) => ({
	...drawDefensiveCall(
		sim.field.down,
		sim.field.toGo,
		sim.team[sim.field.d].scheme?.defense ?? NEUTRAL_DEFENSE_LEAN,
		sim.rng,
	),
	...sim.order?.defense,
});

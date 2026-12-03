import { PHASE } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import g from "../../util/g.ts";

const isInProgressRow = (
	stats: PlayerWithoutKey["stats"][number] | undefined,
	tid: number,
	phase: Phase,
) =>
	stats &&
	stats.tid === tid &&
	stats.season === g.get("season") &&
	((phase < PHASE.PLAYOFFS && !stats.playoffs) ||
		(phase === PHASE.PLAYOFFS && stats.playoffs));

const setJerseyNumber = (
	p: PlayerWithoutKey,
	jerseyNumber: string,
	options?: {
		phase: Phase;
	},
) => {
	// Current jersey number is always stored in root, even if there is no corresponding stats entry available at the moment (like in the offseason)
	p.jerseyNumber = jerseyNumber;

	// Only update stats record if there is a current one for an in-progress season/playoffs
	if (p.tid < 0) {
		return;
	}
	const phase = options?.phase ?? g.get("nextPhase") ?? g.get("phase");
	const stats = p.stats.at(-1);
	if (stats && isInProgressRow(stats, p.tid, phase)) {
		stats.jerseyNumber = jerseyNumber;
	}
};

export default setJerseyNumber;

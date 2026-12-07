import { toWorker } from "../../util/toWorker.ts";
import playerRetireJerseyNumberDialog, {
	type RetireJerseyNumberPlayer,
} from "./playerRetireJerseyNumberDialog.tsx";

// The dialog names the player and the number and states that the honor is permanent, so a number is never retired by a stray click
export const retireJersey = async (
	p: RetireJerseyNumberPlayer,
	tid: number,
	season: number,
) => {
	const number = await playerRetireJerseyNumberDialog(p);
	if (!number) {
		return;
	}

	const seasonTeamInfo = p.retirableJerseyNumbers[number]?.at(-1) ?? season;

	await toWorker("main", "retiredJerseyNumberUpsert", {
		tid,
		info: {
			number,
			seasonRetired: season,
			seasonTeamInfo,
			pid: p.pid,
			text: "",
		},
	});
};

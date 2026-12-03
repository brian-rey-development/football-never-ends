import { toWorker } from "../../util/toWorker.ts";
import playerRetireJerseyNumberDialog, {
	type RetireJerseyNumberPlayer,
} from "./playerRetireJerseyNumberDialog.tsx";

// The only number is retired straight away; with several, the user picks one
export const retireJersey = async (
	p: RetireJerseyNumberPlayer,
	tid: number,
	season: number,
) => {
	let number: string | undefined;
	const numbers = Object.keys(p.retirableJerseyNumbers);
	if (numbers.length === 1) {
		number = numbers[0];
	} else if (numbers.length > 1) {
		number = await playerRetireJerseyNumberDialog(p);
	}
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

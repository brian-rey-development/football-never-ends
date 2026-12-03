import local from "../../util/local.ts";
import { idb } from "../../db/idb.ts";
import { last } from "@fne/kernel";

const computeMeanStd = (ovrs: number[]) => {
	let sum = 0;
	for (const ovr of ovrs) {
		sum += ovr;
	}
	const mean = sum / ovrs.length;

	let sumSquareDeviations = 0;
	for (const ovr of ovrs) {
		sumSquareDeviations += (ovr - mean) ** 2;
	}
	return { mean, std: Math.sqrt(sumSquareDeviations / ovrs.length) };
};

const updateOvrMeanStd = async () => {
	if (!local.playerOvrMeanStdStale) {
		return;
	}

	const players = await idb.cache.players.indexGetAll("playersByTid", [
		-1,
		Infinity,
	]);
	if (players.length === 0) {
		return;
	}

	const { mean, std } = computeMeanStd(players.map((p) => last(p.ratings).ovr));
	local.playerOvrMean = mean;
	local.playerOvrStd = std;
	local.playerOvrMeanStdStale = false;
};

export default updateOvrMeanStd;

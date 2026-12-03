import { PLAYER } from "../../../common/constants.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import playerGenerate from "../player/generate.ts";
import teamGenerate from "../team/generate.ts";

// Make player ask for a min contract, to ensure he'll never refuse to sign
const givePlayerMinContract = async (pid: number) => {
	const p = await idb.cache.players.get(pid);
	if (!p) {
		throw new Error("Invalid pid");
	}
	if (p.contractDemand) {
		p.contractDemand.amount = g.get("minContract");
	} else {
		p.contracts = p.contracts.map((contract) => ({
			...contract,
			amounts: contract.amounts.map(() => g.get("minContract")),
		}));
	}
	await idb.cache.players.put(p);
};

const beforeTests = async () => {
	resetG();

	const teamsDefault = helpers.getTeamsDefault().slice(0, 3);
	const teams = teamsDefault.map(teamGenerate);

	await resetCache({
		players: [
			// Free agents
			playerGenerate(PLAYER.FREE_AGENT, 30, 2017, true),
			playerGenerate(PLAYER.FREE_AGENT, 30, 2017, true),

			// Non free agent
			playerGenerate(12, 30, 2017, true),

			// User's team - 14 players
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
			playerGenerate(g.get("userTid"), 30, 2017, true),
		],
		teams,
	});
};

export { beforeTests, givePlayerMinContract };

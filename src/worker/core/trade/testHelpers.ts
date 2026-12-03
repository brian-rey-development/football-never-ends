import g from "../../util/g.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import generate from "../player/generate.ts";
import clear from "./clear.ts";
import create from "./create.ts";

const beforeTests = async () => {
	resetG();

	g.setWithoutSavingToDB("numTeams", 3);
	g.setWithoutSavingToDB("numActiveTeams", 3);

	await resetCache({
		players: [
			// Two players per team
			generate(0, 30, 2017, true),
			generate(0, 30, 2017, true),
			generate(1, 30, 2017, true),
			generate(1, 30, 2017, true),
			generate(2, 30, 2017, true),
			generate(2, 30, 2017, true),
		],

		trade: [
			{
				rid: 0,
				teams: [
					{
						tid: 0,
						pids: [],
						pidsExcluded: [],
						dpids: [],
						dpidsExcluded: [],
					},
					{
						tid: 1,
						pids: [],
						pidsExcluded: [],
						dpids: [],
						dpidsExcluded: [],
					},
				],
			},
		],
	});
};

const reset = async () => {
	// Set to a trade with team 1 and no players;
	await create([
		{
			tid: g.get("userTid"),
			pids: [],
			dpids: [],
			pidsExcluded: [],
			dpidsExcluded: [],
		},
		{ tid: 1, pids: [], dpids: [], pidsExcluded: [], dpidsExcluded: [] },
	]);
	await clear();
};

export { beforeTests, reset };

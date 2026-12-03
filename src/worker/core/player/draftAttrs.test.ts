import { assert, beforeEach, test } from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import { helpers } from "../../../common/helpers.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import develop from "./develop.ts";
import generate from "./generate.ts";
import { getUserEstimate } from "../scouting/estimate/levels.ts";
import skills from "./skills.ts";
import { format } from "./format/index.ts";
import teamGenerate from "../team/generate.ts";

const NUM_PLAYERS = 60;
const OUTSIDE_TID = 7;
const OPTIONS = { ovrs: false, intervals: false };

const makeDrafted = (pid: number) => {
	const p = generate(OUTSIDE_TID, 22, g.get("season"), false);
	develop(p, 0);
	const row = p.ratings[0]!;
	return {
		...p,
		pid,
		draft: { ...p.draft, ovr: row.ovr, pot: row.pot, skills: row.skills },
	};
};

beforeEach(async () => {
	resetG();
	local.scoutingLevels = new Map();
	await resetCache({ teams: helpers.getTeamsDefault().map(teamGenerate) });
	setScoutingLevels({ [g.get("userTid")]: DEFAULT_LEVEL });
});

test("the draft skills of a player outside the user's team are the user's estimate, not the stored ones", async () => {
	let differing = 0;
	for (let pid = 1; pid <= NUM_PLAYERS; pid++) {
		const p = makeDrafted(pid);
		const row = p.ratings[0]!;
		const { ratings } = getUserEstimate(p, row, OPTIONS);
		const { draft } = (await format(p, {
			attrs: ["draft"],
			fuzz: true,
		})) as { draft: { skills: string[] } };
		assert.deepStrictEqual(draft.skills, skills({ ...row, ...ratings }));
		const estimated = Object.entries(ratings) as [keyof typeof row, unknown][];
		if (estimated.some(([key, value]) => row[key] !== value)) {
			differing++;
		}
	}
	assert.isAbove(differing, 0);
});

test("with exact estimates the draft ratings are the stored ones", async () => {
	g.setWithoutSavingToDB("godMode", true);
	const p = makeDrafted(1);
	const { draft } = (await format(p, {
		attrs: ["draft"],
		fuzz: true,
	})) as { draft: { ovr: number; skills: string[] } };
	assert.strictEqual(draft.ovr, p.draft.ovr);
	assert.deepStrictEqual(draft.skills, p.draft.skills);
});

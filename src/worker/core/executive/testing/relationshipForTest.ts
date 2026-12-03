import g from "../../../util/g.ts";
import { relationship } from "../kernel/memory.ts";
import { weekOf } from "../hooks/week.ts";
import { gmOf } from "./tradeFixtures.ts";

export const currentRelationship = async (tid: number) =>
	relationship((await gmOf(tid)).memories, {
		season: g.get("season"),
		week: weekOf(g.get("phase"), 0),
	});

import type {
	Executive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { actualPhase } from "../../../util/actualPhase.ts";
import { serializeExecutiveWrite } from "./executiveWrites.ts";
import { isGm } from "./roles.ts";
import { gmInCharge, hasOpenTenure } from "./tenure.ts";

// Runs on the shared executive write queue, and puts right after its read with
// no await of its own between.
export const updateExecutive = (
	eid: number,
	change: (gm: Executive) => Executive | undefined,
) =>
	serializeExecutiveWrite(async () => {
		const gm = await idb.cache.executives.get(eid);
		const next = gm === undefined ? undefined : change(gm);
		if (next === undefined) {
			return undefined;
		}
		await idb.cache.executives.put(next);
		return next;
	});

export const currentGms = async () =>
	(await idb.cache.executives.getAll())
		.filter(isGm)
		.filter((gm) => hasOpenTenure(gm));

export const gmForTid = (
	gms: readonly Executive[],
	tid: number,
	at: TenureMark,
) => gmInCharge(gms, tid, at);

export const markNow = async (eventEid?: number): Promise<TenureMark> => ({
	season: g.get("season"),
	phase: actualPhase(),
	eventEid: eventEid ?? (await idb.cache.nextId("events")),
});

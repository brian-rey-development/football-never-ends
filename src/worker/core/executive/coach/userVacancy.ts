import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { serializeExecutiveWrite } from "../kernel/executiveWrites.ts";
import { markNow } from "../kernel/store.ts";
import { isCoach } from "../kernel/roles.ts";
import { reconcileStaff } from "./reconcileStaff.ts";
import { announceHire } from "./news.ts";
import { openTenureOn } from "../kernel/tenure.ts";

const coachTids = async () =>
	new Set(
		(await idb.cache.executives.getAll())
			.filter(isCoach)
			.flatMap((c) => c.tenures.filter((t) => t.end === undefined))
			.map((t) => t.tid),
	);

// Before the regular season starts a user's team that is still without a head coach gets the best candidate the market offers, since a season cannot be played without one
export const ensureUserCoach = async () => {
	if (g.get("spectator")) {
		return;
	}
	const vacant = await serializeExecutiveWrite(async () => {
		const before = await coachTids();
		const waiting = g.get("userTids").filter((tid) => !before.has(tid));
		if (waiting.length === 0) {
			return [];
		}
		await reconcileStaff(await markNow(), { fillUserVacancies: true });
		return waiting;
	});
	const people = (await idb.cache.executives.getAll()).filter(isCoach);
	for (const tid of vacant) {
		const hired = people.find((c) => openTenureOn(c, tid) !== undefined);
		if (hired) {
			await announceHire(tid, hired);
		}
	}
};

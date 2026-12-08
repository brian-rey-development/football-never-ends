import { lerp, wrap } from "../core/math.ts";
import type { AnimEntity } from "../types.ts";
import { skinnedTuning as T } from "./animator.tuning.ts";
import { TACKLE_SPACING } from "./asset.generated.ts";
import type { Placement } from "./types.ts";

export interface Partner {
	index: number;
	front: boolean;
}

const isDown = (e: AnimEntity): boolean => e.down || e.anim === "down";

/** Whether `tackler` stands in front of the way `carrier` is heading. */
const hitsFromFront = (carrier: AnimEntity, tackler: AnimEntity): boolean =>
	(tackler.x - carrier.x) * Math.cos(carrier.face) +
		(tackler.z - carrier.z) * Math.sin(carrier.face) >=
	0;

/** The sim downs the carrier and starts the dive on the same tick, which is what ties the two together. */
export function findPartner(
	e: AnimEntity,
	players: readonly AnimEntity[],
	wantDown: boolean,
): Partner | null {
	let best = -1,
		bestDistance = T.pairRange;
	players.forEach((o, index) => {
		const matches = wantDown ? isDown(o) : o.anim === "dive";
		const distance = Math.hypot(o.x - e.x, o.z - e.z);
		if (
			o.team === e.team ||
			!matches ||
			Math.abs(o.animT - e.animT) > T.pairWindow ||
			distance > bestDistance
		) {
			return;
		}
		best = index;
		bestDistance = distance;
	});
	if (best < 0) {
		return null;
	}
	const other = players[best]!;
	return {
		index: best,
		front: wantDown ? hitsFromFront(other, e) : hitsFromFront(e, other),
	};
}

function spacingAt(front: boolean, seconds: number): number {
	const track = front ? TACKLE_SPACING.front : TACKLE_SPACING.behind;
	const at = Math.min(
		track.length - 1,
		Math.max(0, seconds / TACKLE_SPACING.step),
	);
	const i = Math.floor(at);
	return lerp(track[i]!, track[Math.min(track.length - 1, i + 1)]!, at - i);
}

/** Where the tackler is drawn so that their arms close on the carrier. The sim is not moved. */
export function pairedPlace(
	carrier: AnimEntity,
	front: boolean,
	seconds: number,
	scale: number,
): Placement {
	const ahead = spacingAt(front, seconds) * scale,
		side = T.pairSide * scale;
	const cos = Math.cos(carrier.face),
		sin = Math.sin(carrier.face);
	return {
		x: carrier.x + cos * ahead + sin * side,
		z: carrier.z + sin * ahead - cos * side,
		face: front ? carrier.face + Math.PI : carrier.face,
	};
}

export const easePlace = (
	from: Placement,
	to: Placement,
	t: number,
): Placement => ({
	x: lerp(from.x, to.x, t),
	z: lerp(from.z, to.z, t),
	face: from.face + wrap(to.face - from.face) * t,
});

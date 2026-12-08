import type { ViewFrame, ViewPlayer } from "@fne/field3d";
import { LINE_UP_MS } from "./fieldGame.ts";

// They get to their spots with time to stand set before the snap
const WALK_MS = 1600;
const SECOND_MS = 1000;
const PER_SIDE = 11;
// The quarterback, the back and the receivers, then the linebackers and the defensive backs
const READ = [0, 1, 2, 3, 4, 5, 15, 16, 17, 18, 19, 20, 21];
const RECEIVERS = [1, 2, 3, 4, 5];

const ease = (share: number) => share * share * (3 - 2 * share);

const walking = (
	from: ViewPlayer,
	to: ViewPlayer,
	share: number,
): ViewPlayer => {
	const dx = to.x - from.x;
	const dz = to.z - from.z;
	// The slope of the easing, so the legs move at the speed the body does
	const rate = (6 * share * (1 - share) * SECOND_MS) / WALK_MS;
	return {
		...to,
		x: from.x + dx * ease(share),
		z: from.z + dz * ease(share),
		vx: dx * rate,
		vz: dz * rate,
		face: Math.atan2(dz, dx),
		anim: "auto",
		down: false,
		hasBall: false,
	};
};

// The moments before the snap. `ms` counts up to zero, and `from` is where the same men stood
export const lineUpAt = (
	set: ViewFrame,
	from: readonly ViewPlayer[] | undefined,
	ms: number,
): ViewFrame => {
	const share = Math.min(1, Math.max(0, (ms + LINE_UP_MS) / WALK_MS));
	const players = set.players.map((to, i) =>
		!from || share === 1
			? { ...to, vx: 0, vz: 0 }
			: walking(from[i]!, to, share),
	);
	return { ...set, players };
};

const nearest = (
	players: ViewFrame["players"],
	{ x, z }: { x: number; z: number },
) =>
	RECEIVERS.reduce((best, i) => {
		const away = (n: number) =>
			Math.hypot(players[n]!.x - x, players[n]!.z - z);
		return away(i) < away(best) ? i : best;
	});

// Whose name is worth reading at this moment, by place on the field
export const tagsFor = (
	{ players, ball, carrier, land }: ViewFrame,
	phase: "set" | "live",
): number[] => {
	if (phase === "set") {
		return READ;
	}
	if (ball.state === "air" && land) {
		return [nearest(players.slice(0, PER_SIDE), land)];
	}
	return ball.state === "held" && carrier >= 0 ? [carrier] : [];
};

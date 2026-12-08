import type { ViewFrame, ViewPlayer } from "@fne/field3d";

const HUDDLE_BACK = 7;
const HUDDLE_RADIUS = 2.4;
const BALL_HEIGHT = 0.15;
const LINEMEN = 4;

// Where a defense waits, as yards past the ball and across the field, front first
const FRONT: readonly [number, number][] = [
	[1.2, -4.8],
	[1.2, -1.6],
	[1.2, 1.6],
	[1.2, 4.8],
	[4.5, -5],
	[4.5, 4],
	[5.5, 11],
	[6.5, -18],
	[6.5, 18],
	[12, -7],
	[12, 7],
];

type Place = { x: number; z: number; face: number };

const still = (
	{ x, z, face }: Place,
	anim: ViewPlayer["anim"],
	i: number,
	clock: number,
): ViewPlayer => ({
	x,
	z,
	face,
	anim,
	vx: 0,
	vz: 0,
	animT: clock,
	down: false,
	hasBall: false,
	slot: i % 11,
	team: i < 11 ? 0 : 1,
});

const circle = (center: number, i: number): Place => {
	const angle = (i / 11) * Math.PI * 2;
	return {
		x: center + Math.cos(angle) * HUDDLE_RADIUS,
		z: Math.sin(angle) * HUDDLE_RADIUS,
		face: angle + Math.PI,
	};
};

// The ball on the spot, the offense in its huddle and the defense across from it. `spot` is where the ball sits along the field
export const huddleFrame = (
	spot: number,
	direction: 1 | -1,
	clock: number,
): ViewFrame => {
	const turned = (place: Place): Place => ({
		x: spot + direction * place.x,
		z: direction * place.z,
		face: direction === 1 ? place.face : place.face + Math.PI,
	});
	const offense = FRONT.map((_, i) =>
		still(turned(circle(-HUDDLE_BACK, i)), "huddle", i, clock),
	);
	const defense = FRONT.map(([x, z], i) =>
		still(
			turned({ x, z, face: Math.PI }),
			// The front is set, the rest stand loose and breathing
			i < LINEMEN ? "ready" : "auto",
			i + 11,
			clock,
		),
	);
	return {
		players: [...offense, ...defense],
		ball: {
			state: "dead",
			x: spot,
			y: BALL_HEIGHT,
			z: 0,
			vx: 0,
			vy: 0,
			vz: 0,
		},
		carrier: -1,
		land: undefined,
		pass: false,
		direction,
	};
};

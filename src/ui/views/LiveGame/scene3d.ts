import type { ViewFrame, ViewLineup, ViewPlayer } from "@fne/field3d";
import type { TeamNum } from "@fne/football";
import {
	TRACK_HZ,
	trackFrame,
	trackLength,
	trackPose,
	type FieldTrack,
} from "../../../common/fieldTrack.ts";
import { attacksRight } from "./fieldGeometry.ts";
import { huddleFrame } from "./huddle.ts";

const PER_SIDE = 11;

// The two recorded frames around a moment and how far between them it falls
const around = (track: FieldTrack, ms: number) => {
	const last = trackLength(track) - 1;
	const asked = (ms * TRACK_HZ) / 1000;
	const at = Math.min(last, Math.max(0, asked));
	const from = Math.floor(at);
	const to = Math.min(last, from + 1);
	return {
		// Seconds past the end of the recording, which whoever is still celebrating spends celebrating
		over: Math.max(0, asked - last) / TRACK_HZ,
		share: at - from,
		a: trackFrame(track, from),
		b: trackFrame(track, to),
		poseA: trackPose(track, from),
		poseB: trackPose(track, to),
	};
};

type Moment = ReturnType<typeof around>;

// An offense going the other way is the same play turned half a circle
type Turn = 1 | -1;

const between = (a: number, b: number, share: number) => a + (b - a) * share;

const playerAt = (moment: Moment, i: number, turn: Turn): ViewPlayer => {
	const { a, b, share, over, poseA, poseB } = moment;
	const [x0, z0] = a.players[i]!;
	const [x1, z1] = b.players[i]!;
	const pose = poseA.players[i]!;
	const clock = poseB.players[i]!.animT;
	return {
		x: turn * between(x0, x1, share),
		z: turn * between(z0, z1, share),
		vx: turn * (x1 - x0) * TRACK_HZ,
		vz: turn * (z1 - z0) * TRACK_HZ,
		face: turn === 1 ? pose.face : pose.face + Math.PI,
		anim: pose.anim,
		animT:
			over +
			(clock >= pose.animT ? between(pose.animT, clock, share) : pose.animT),
		down: pose.down,
		hasBall: a.carrier === i && poseA.ball === "held",
		slot: i % PER_SIDE,
		team: i < PER_SIDE ? 0 : 1,
	};
};

const ballAt = ({ a, b, share, poseA, poseB }: Moment, turn: Turn) => {
	const same = poseA.ball === poseB.ball;
	const read = (i: number) =>
		same ? between(a.ball[i]!, b.ball[i]!, share) : a.ball[i]!;
	const speed = (i: number) => (b.ball[i]! - a.ball[i]!) * TRACK_HZ;
	return {
		state: poseA.ball,
		x: turn * read(0),
		y: read(1),
		z: turn * read(2),
		vx: turn * speed(0),
		vy: speed(1),
		vz: turn * speed(2),
	};
};

const thrown = new WeakMap<FieldTrack, boolean>();

const isPass = (track: FieldTrack) => {
	const known = thrown.get(track);
	if (known !== undefined) {
		return known;
	}
	const found = Array.from({ length: trackLength(track) }).some(
		(_, i) => trackPose(track, i).ball === "air",
	);
	thrown.set(track, found);
	return found;
};

export const sceneAt = (
	track: FieldTrack,
	ms: number,
	offense: TeamNum,
): ViewFrame => {
	const turn: Turn = attacksRight(offense) ? 1 : -1;
	const moment = around(track, ms);
	const land = moment.poseA.land;
	return {
		players: moment.a.players.map((_, i) => playerAt(moment, i, turn)),
		ball: ballAt(moment, turn),
		carrier: moment.a.carrier,
		land: land && { x: turn * land.x, z: turn * land.z },
		pass: isPass(track),
		direction: turn,
	};
};

type Roster = readonly {
	players: readonly Record<string, unknown>[];
}[];

const lastName = (name: unknown) =>
	String(name ?? "")
		.split(" ")
		.at(-1) ?? "";

export const lineupOf = (
	track: FieldTrack,
	offense: TeamNum,
	teams: Roster,
): ViewLineup => {
	const byPid = new Map(
		teams.flatMap((t) => t.players.map((p) => [p.pid as number, p])),
	);
	const defense: TeamNum = offense === 0 ? 1 : 0;
	return [...track.offense, ...track.defense].map((pid, i) => {
		const player = byPid.get(pid);
		return {
			team: i < PER_SIDE ? offense : defense,
			num: Number(player?.jerseyNumber ?? 0),
			last: lastName(player?.name).toUpperCase(),
			pos: String(player?.pos ?? ""),
		};
	});
};

const GOAL = 50;

const directionOf = (offense: TeamNum): Turn =>
	attacksRight(offense) ? 1 : -1;

const painted = (snapped: number, turn: Turn, toGo: number | undefined) => {
	const gain = toGo === undefined ? undefined : snapped + toGo;
	return {
		scrimmage: turn * snapped,
		firstDown: gain === undefined || gain >= GOAL ? undefined : turn * gain,
	};
};

// Painted where the ball was snapped, with the line to gain unless the goal line is closer
export const linesOf = (
	track: FieldTrack,
	offense: TeamNum,
	toGo: number | undefined,
) => painted(trackFrame(track, 0).ball[0]!, directionOf(offense), toGo);

// Where the teams gather before the next snap, `scrimmage` counted from the offense's own goal line
export const huddleAt = (
	scrimmage: number,
	offense: TeamNum,
	clock: number,
	toGo?: number,
): ViewFrame => {
	const turn = directionOf(offense);
	const along = scrimmage - GOAL;
	return {
		...huddleFrame(turn * along, turn, clock),
		lines: painted(along, turn, toGo),
	};
};

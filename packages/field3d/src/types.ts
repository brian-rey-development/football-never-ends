import type * as THREE from "three";
import type { Look } from "./teams/look.ts";
import type { Entity } from "./sim.ts";

export type AnimEntity = Entity;

export type AnimContext = {
	qbHold: AnimEntity | null;
	look: { x: number; z: number } | null;
	ballY: number;
	players: readonly AnimEntity[];
	// Seconds until a ball in the air comes down, or null when none is
	ballEta: number | null;
};

export type RigInfo = {
	pos: string;
	num: number;
	last: string;
	tone?: number;
};

export type JerseyInfo = Pick<RigInfo, "num" | "last">;

export type PlayerView = {
	readonly root: THREE.Object3D;
	setLook(look: Look): void;
	setInfo(info: RigInfo): void;
	invalidateInfo(): void;
	update(e: AnimEntity, dt: number, now: number, ctx: AnimContext): void;
};

import { expect, test } from "vitest";
import { Vector3 } from "three";
import { createCamera } from "./camera.ts";
import { RESTING } from "./orbit.ts";

const SETTLED = 100;
const focus = { x: 0, z: 0, direction: 1 as const };

const stoodAt = (id: "coach" | "all22", shot?: "place" | "deep") => {
	const camera = createCamera({ aimSun: () => {} }, () => RESTING);
	camera.use(id);
	camera.follow({ ...focus, shot }, SETTLED);
	const { position, fov } = camera.camera;
	const tilt = camera.camera.getWorldDirection(new Vector3()).y;
	return { back: -position.x, fov, tilt };
};

test("a punt or kickoff is watched from further back and wider", () => {
	const near = stoodAt("coach");
	const far = stoodAt("coach", "deep");
	expect(far.back).toBeGreaterThan(near.back + 8);
	expect(far.fov).toBeGreaterThan(near.fov);
});

test("a camera that already sees everyone stays as it is", () => {
	expect(stoodAt("all22", "deep")).toEqual(stoodAt("all22"));
});

test("a kick at goal is watched looking up toward the posts", () => {
	expect(stoodAt("coach", "place").tilt).toBeGreaterThan(
		stoodAt("coach").tilt + 0.2,
	);
});

import { expect, test } from "vitest";
import { dragged, orbit, RESTING, zoomed } from "./orbit.ts";

const offset = { x: 0, y: 10, z: 20 };

test("an untouched view leaves the camera where the spot puts it", () => {
	expect(orbit(offset, RESTING)).toEqual(offset);
});

test("dragging sideways swings the camera round what it looks at", () => {
	const turned = orbit(offset, { ...RESTING, yaw: Math.PI / 2 });
	expect(turned.x).toBeCloseTo(-20);
	expect(turned.z).toBeCloseTo(0);
	expect(turned.y).toBe(10);
});

test("the wheel moves in and out, within limits", () => {
	let view = RESTING;
	for (let i = 0; i < 100; i += 1) {
		view = zoomed(view, -1);
	}
	expect(view.zoom).toBeCloseTo(0.35);
	expect(orbit(offset, view).z).toBeCloseTo(7);
});

test("dragging down raises the camera and it never goes under the grass", () => {
	expect(dragged(RESTING, 0, 100).tilt).toBeGreaterThan(1);
	const low = dragged(RESTING, 0, -10_000);
	expect(orbit({ x: 0, y: 1, z: 20 }, low).y).toBeGreaterThanOrEqual(1);
});

import * as THREE from "three";
import { expect, test } from "vitest";
import { addGoalposts } from "./goalposts.ts";

const seen = (scene: THREE.Scene) =>
	scene.children.filter((c) => c.visible).map((c) => Math.sign(c.position.x));

test("a camera behind one goal does not look through its posts", () => {
	const scene = new THREE.Scene();
	const lookFrom = addGoalposts(scene);
	lookFrom(66);
	expect(new Set(seen(scene))).toEqual(new Set([-1]));
	lookFrom(0);
	expect(new Set(seen(scene))).toEqual(new Set([-1, 1]));
});

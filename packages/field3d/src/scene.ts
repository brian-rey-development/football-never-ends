import * as THREE from "three";
import { createRenderer } from "./core/renderer.ts";
import { createWorld } from "./core/world.ts";
import { createCrowd } from "./stadium/crowd.ts";
import { createField } from "./stadium/field.ts";
import { addGoalposts } from "./stadium/goalposts.ts";
import { createStands } from "./stadium/stands.ts";
import type { TeamIdentity } from "./teams/teams.ts";

const blankBoard = () =>
	new THREE.CanvasTexture(document.createElement("canvas"));

export const createStadiumScene = (
	canvas: HTMLCanvasElement,
	{ home, away }: { home: TeamIdentity; away: TeamIdentity },
) => {
	const renderer = createRenderer(canvas);
	const world = createWorld(renderer);
	const field = createField(world.scene, renderer);
	const clearGoalposts = addGoalposts(world.scene);
	const crowd = createCrowd();
	const stands = createStands({
		scene: world.scene,
		crowd,
		boardTexture: blankBoard(),
	});
	field.repaint(home);
	crowd.repaintCrowd(home, away);
	crowd.repaintRibbon(home);
	stands.setWallColor(home.p);
	return { renderer, world, crowd, clearGoalposts };
};

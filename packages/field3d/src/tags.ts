import * as THREE from "three";
import type { AnimEntity } from "./types.ts";

type Named = { team: 0 | 1; num: number; last: string };

const HEIGHT_PX = 64;
const PADDING_PX = 20;
const FONT = "700 40px system-ui, sans-serif";
// The share of the screen's height a name takes, whatever the camera's lens
const SCREEN_SHARE = 0.03;
const ABOVE = { standing: 2.7, down: 1.4 };
const PLAYERS = 22;
const LIGHT = 0.6;

const inkOn = (color: string) => {
	const { r, g, b } = new THREE.Color(color).convertLinearToSRGB();
	return 0.299 * r + 0.587 * g + 0.114 * b > LIGHT ? "#10151c" : "#ffffff";
};

const draw = (text: string, color: string) => {
	const canvas = document.createElement("canvas");
	const context = canvas.getContext("2d")!;
	context.font = FONT;
	canvas.width = Math.ceil(context.measureText(text).width) + PADDING_PX * 2;
	canvas.height = HEIGHT_PX;
	context.fillStyle = color;
	context.beginPath();
	context.roundRect(0, 0, canvas.width, HEIGHT_PX, 10);
	context.fill();
	context.font = FONT;
	context.textBaseline = "middle";
	context.fillStyle = inkOn(color);
	context.fillText(text, PADDING_PX, HEIGHT_PX / 2 + 2);
	return canvas;
};

const createSprite = (scene: THREE.Scene) => {
	const sprite = new THREE.Sprite(
		new THREE.SpriteMaterial({
			depthTest: false,
			sizeAttenuation: false,
			toneMapped: false,
		}),
	);
	sprite.renderOrder = 10;
	sprite.visible = false;
	scene.add(sprite);
	return sprite;
};

const textureStore = (colors: readonly string[]) => {
	const textures = new Map<string, THREE.CanvasTexture>();
	const of = ({ team, num, last }: Named) => {
		const key = `${team} ${num} ${last}`;
		const made = textures.get(key);
		if (made) {
			return made;
		}
		const texture = new THREE.CanvasTexture(
			draw(`${num} ${last}`, colors[team]!),
		);
		texture.colorSpace = THREE.SRGBColorSpace;
		textures.set(key, texture);
		return texture;
	};
	const dispose = () => {
		for (const texture of textures.values()) {
			texture.dispose();
		}
	};
	return { of, dispose };
};

const place = (
	sprite: THREE.Sprite,
	player: AnimEntity,
	texture: THREE.CanvasTexture,
	fov: number,
) => {
	const { width, height } = texture.image as HTMLCanvasElement;
	const tall = SCREEN_SHARE * 2 * Math.tan((fov * Math.PI) / 360);
	sprite.material.map = texture;
	sprite.scale.set((tall * width) / height, tall, 1);
	const up = player.down ? ABOVE.down : ABOVE.standing;
	sprite.position.set(player.x, up, player.z);
	sprite.visible = true;
};

// Names that float over the players, each team's on its own color
export const createTags = (scene: THREE.Scene, colors: readonly string[]) => {
	const textures = textureStore(colors);
	const sprites = Array.from({ length: PLAYERS }, () => createSprite(scene));
	const update = (
		tagged: readonly number[],
		players: readonly AnimEntity[],
		lineup: readonly Named[],
		fov: number,
	) => {
		sprites.forEach((sprite, i) => {
			sprite.visible = false;
			if (tagged.includes(i)) {
				place(sprite, players[i]!, textures.of(lineup[i]!), fov);
			}
		});
	};
	return { update, dispose: textures.dispose };
};

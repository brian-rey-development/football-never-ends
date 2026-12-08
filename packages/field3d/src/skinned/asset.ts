import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CLIPS } from "./asset.generated.ts";
import type { ClipName } from "./types.ts";

const LOWER_BODY =
	/^(Hips|[LR]HipJoint|(Left|Right)(UpLeg|Leg|Foot|ToeBase))\./;

interface HalfClips {
	lower: THREE.AnimationClip;
	upper: THREE.AnimationClip;
}

export interface PlayerAsset {
	scene: THREE.Object3D;
	clips: ReadonlyMap<ClipName, HalfClips>;
}

const animates = (track: THREE.KeyframeTrack): boolean =>
	track.name.endsWith(".quaternion") || track.name === "Hips.position";

/** Splitting each clip at the waist lets a carrier tuck the ball over any gait. */
function halves(clip: THREE.AnimationClip): HalfClips {
	const tracks = clip.tracks.filter(animates);
	const half = (name: string, lower: boolean): THREE.AnimationClip =>
		new THREE.AnimationClip(
			clip.name + name,
			clip.duration,
			tracks.filter((t) => LOWER_BODY.test(t.name) === lower),
		);
	return { lower: half(":lower", true), upper: half(":upper", false) };
}

export async function loadPlayerAsset(url: string): Promise<PlayerAsset> {
	const gltf = await new GLTFLoader().loadAsync(url);
	const clips = new Map<ClipName, HalfClips>();
	for (const name of Object.keys(CLIPS) as ClipName[]) {
		const clip = gltf.animations.find((a) => a.name === name);
		if (!clip) {
			throw new Error("player.glb has no clip " + name);
		}
		clips.set(name, halves(clip));
	}
	return { scene: gltf.scene, clips };
}

import type { FaceConfig, generate } from "facesjs";
import type { Rng } from "@fne/kernel";
import { idb } from "../db/idb.ts";
import type { PlayerWithoutKey, Race } from "../../common/types/player.ts";
import { DEFAULT_JERSEY } from "../../common/constants.ts";
import g from "./g.ts";
import { defaultGameAttributes } from "../../common/defaultGameAttributes.ts";
import { registerGlobal } from "../../common/registerGlobal.ts";
import { generateFaceWith } from "./generateFaceWith.ts";

type GenerateOverrides = NonNullable<Parameters<typeof generate>[0]>;

export const generateFace = (
	options:
		| { race?: Race; relative?: undefined }
		| { race?: undefined; relative?: FaceConfig } = {},
	rng: Rng = Math.random,
) => {
	const overrides: GenerateOverrides = {
		jersey: {
			id: DEFAULT_JERSEY,
		},
		glasses: {
			id: "none",
		},
	};

	// Careful, because this can be called from the team editor before a league is created
	const gender = Object.hasOwn(g, "gender")
		? g.get("gender")
		: defaultGameAttributes.gender;

	let face = generateFaceWith(rng, overrides, {
		gender,
		...options,
	});

	while (
		// Baseball hat is only for baseball
		face.accessories.id.startsWith("hat") ||
		face.accessories.id === "santa-hat"
	) {
		face = generateFaceWith(rng, overrides, {
			gender,
			...options,
		});
	}

	return face;
};

export const upgradeFace = async (p: PlayerWithoutKey) => {
	if (!p.face || !p.face.accessories) {
		Object.assign(p, { face2: p.face });
		p.face = generateFace();
		await idb.cache.players.put(p);
	}
};

registerGlobal({
	face: {
		generate: generateFace,
	},
});

import type { FaceConfig } from "facesjs";
import { idb } from "../db/idb.ts";

export type PlayerPictures = Record<
	number,
	{ face: FaceConfig | undefined; imgURL: string | undefined }
>;

type PictureSource = {
	pid: number;
	face?: FaceConfig;
	imgURL?: string;
};

export const picturesOf = (players: readonly PictureSource[]) => {
	const pictures: PlayerPictures = {};
	for (const p of players) {
		pictures[p.pid] = { face: p.face, imgURL: p.imgURL || undefined };
	}
	return pictures;
};

// Only football game screens show faces, and only players still in this league's cache have one
export const loadPictures = async (
	teams: readonly { players: { pid: number }[] }[],
) => {
	const players = await Promise.all(
		teams.flatMap((t) => t.players.map((p) => idb.cache.players.get(p.pid))),
	);
	return picturesOf(players.filter((p) => p !== undefined));
};

// Face seeds stay positive and below 2^31, so 0 can mean that no face was drawn yet
const FACE_SEED_RANGE = 2_147_483_646;

export const newFaceSeed = (rng: () => number = Math.random) =>
	1 + Math.floor(rng() * FACE_SEED_RANGE);

export const MAX_GM_NAME_LENGTH = 40;

export const cleanGmName = (name: string) =>
	name.trim().slice(0, MAX_GM_NAME_LENGTH);

export const hasGmName = (firstName: string, lastName: string) =>
	cleanGmName(firstName) !== "" && cleanGmName(lastName) !== "";

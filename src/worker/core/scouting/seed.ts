import { randInt } from "../../../common/random.ts";

const MAX_SEED = 2 ** 31 - 1;

export const generateScoutingSeed = () => randInt(1, MAX_SEED);

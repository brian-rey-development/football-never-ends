import { PLAYER } from "./constants.ts";

export const isCollegePlayer = (p: { tid: number }) => p.tid === PLAYER.COLLEGE;

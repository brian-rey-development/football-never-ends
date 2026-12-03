import { toUIWithoutWaiting } from "../../../util/toUI.ts";

export type BuildProgress = { done: number; total: number };

let current: BuildProgress | undefined;

// A page that says the world is being built has no other way to learn that a year ended or that the build is over
const tellPages = () => {
	toUIWithoutWaiting("realtimeUpdate", [["collegeWorld"]]);
};

// The years a running build has finished, for the pages that wait for it
export const buildProgress = () => current;

export const reportBuild = (done: number, total: number) => {
	current = { done, total };
	tellPages();
};

/** @internal test reset of module state */
export const resetBuildProgress = () => {
	current = undefined;
};

export const endBuild = () => {
	current = undefined;
	tellPages();
};

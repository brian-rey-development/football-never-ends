import g from "../../../util/g.ts";

type Watch = { lid: number; active: boolean };

// Whether any memory still has a follow-up to resolve. It is learned from one
// read per session and kept up to date by the hooks that add or finish
// follow-ups, so a game day with nothing to follow reads nothing.
let watch: Watch | undefined;

export const resetWatch = () => {
	watch = undefined;
};

export const watchState = (): boolean | undefined =>
	watch?.lid === g.get("lid") ? watch.active : undefined;

export const setWatch = (active: boolean) => {
	watch = { lid: g.get("lid"), active };
};

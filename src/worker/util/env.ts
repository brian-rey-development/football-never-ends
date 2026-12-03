import type { Env } from "../../common/types/env.ts";

// Default values, to be overwritten on initialization by global variables from ui
export const env: Env = {
	bbgmVersion: "",
	heartbeatID: "",
	mobile: false,
	useSharedWorker: false,
};

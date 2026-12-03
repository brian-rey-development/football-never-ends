export type Env = {
	bbgmVersion: string;
	heartbeatID: string;
	mobile: boolean;
	useSharedWorker: boolean;
};

declare global {
	var bbgm: Record<string, unknown> | undefined; // Just for debugging, in worker and UI
	var stream0: unknown; // Only in worker, see where it is assigned
	interface Window {
		bbgmVersion: string;
		getTheme: () => "dark" | "light";
		getThemeFilename: (theme: "dark" | "light") => string;
		mobile: boolean;
		releaseStage: "unknown" | "development";
		themeCSSLink: HTMLLinkElement;
		useSharedWorker: boolean;
		withGoodUI: () => void;
		withGoodWorker: () => void;
	}

	const __NODE_ENV: "development" | "production" | "test";
	const __JSON_URLS: {
		names: string;
		namesFemale: string;
	};
}

export type Conditions = {
	hostID?: number;
};

export type DiscriminateUnion<T, K extends keyof T, V extends T[K]> =
	T extends Record<K, V> ? T : never;

// https://stackoverflow.com/a/57103940/786644
export type DistributiveOmit<T, K extends keyof T> = T extends unknown
	? Omit<T, K>
	: never;

// For keys present in multiple sports, the value type is the union of the types from each sport
// Resolves an intersection of records into one object type, so keyof lists its keys instead of widening to every property key
export type Flatten<A> = { [K in keyof A]: A[K] };

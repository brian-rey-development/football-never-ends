import type { LoadHook } from "node:module";

// The app is bundled, where a bare JSON import is fine, and plain Node wants the import attribute spelled out
export const load: LoadHook = (url, context, nextLoad) =>
	url.endsWith(".json") && context.importAttributes.type === undefined
		? nextLoad(url, { ...context, importAttributes: { type: "json" } })
		: nextLoad(url, context);

import { helpers } from "./helpers.ts";
import { initView } from "./initView.ts";
import { viewLoaders } from "../views/index.ts";
import { routeInfos } from "@fne/contract";
import type { ViewId } from "@fne/contract";

const genPage = (id: ViewId, inLeague: boolean) =>
	initView({
		id,
		inLeague,
		loadComponent: viewLoaders[helpers.upperCaseFirstLetter(id)],
	});

export const routes: Record<string, ReturnType<typeof genPage>> = {};
for (const [path, id] of helpers.entries(routeInfos)) {
	const inLeague = path.startsWith("/l/");
	routes[path] = genPage(id, inLeague);
}

// The component catalog exists only in development; the define and the minifier drop this branch and its chunk from production builds
if (__NODE_ENV === "development") {
	routes["/design"] = initView({
		id: "design",
		inLeague: false,
		loadComponent: async () =>
			(await import("../views/Design/index.tsx")).default,
	});
}

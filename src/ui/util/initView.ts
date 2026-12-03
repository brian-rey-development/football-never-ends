import type { Context } from "../router/index.ts";
import { viewManager } from "./viewManager.tsx";

type InitArgs = {
	id: string;
	inLeague?: boolean;
} & (
	| { Component: unknown }
	// For a screen in a chunk of its own, which is fetched while the worker prepares its data
	| { loadComponent: () => Promise<unknown> }
);

const getLoader = (args: InitArgs) => {
	if ("loadComponent" in args) {
		return args.loadComponent;
	}
	const { Component } = args;
	if (!Component) {
		throw new Error("Missing arg Component");
	}
	return () => Promise.resolve(Component);
};

export const initView = (args: InitArgs) => {
	const loadComponent = getLoader(args);

	return async (context: Context) => {
		await viewManager.fromRouter({
			loadComponent,
			id: args.id,
			inLeague: !!args.inLeague,
			context,
		});
	};
};

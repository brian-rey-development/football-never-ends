import "../common/polyfills.ts";
import api from "./api/index.ts";
import * as common from "../common/constants.ts";
import { consoleGlobals } from "./consoleGlobals.ts";
import * as random from "../common/random.ts";
import { promiseWorker } from "./util/promiseWorker.ts";
import { registerGlobal } from "../common/registerGlobal.ts";
import type { Conditions } from "../common/types/env.ts";
import { getCopies, getCopy } from "./db/deprecatedConsoleApi.ts";

// Old functions that people used from the console. They are added to the idb object itself so bbgm.idb.league etc. still work, but they are not in the type of idb, so the app can't use them.
Object.assign(consoleGlobals.idb, { getCopies, getCopy });

registerGlobal({
	...common,
	...consoleGlobals,
	random,
});

// One instance of this bundle is the league worker. A second, started by a page with the name "college", plays college games for it.
consoleGlobals.college.listen(self);

if (__NODE_ENV === "development") {
	import("./core/debug/index.ts").then(({ default: debug }) => {
		registerGlobal({ debug });
	});
}

// API functions should have at most 2 arguments. First argument is passed here from toWorker. If you need to pass multiple variables, use an object/array. Second argument is Conditions.
type ApiFunction = (param: unknown, conditions: Conditions) => unknown;

promiseWorker.register((message: unknown, hostID) => {
	const [type, name, param] = message as [keyof typeof api, string, unknown];
	const conditions = {
		hostID,
	};

	// The message comes from the UI, so the name is only known to exist once it is looked up
	const group: object | undefined = api[type];
	if (!group || !Object.hasOwn(group, name)) {
		throw new Error(
			`API call to nonexistent worker function "${type}.${name}"`,
		);
	}

	const fn = Reflect.get(group, name) as ApiFunction;
	return Reflect.apply(fn, group, [param, conditions]);
});

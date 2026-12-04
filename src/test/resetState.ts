import { resetPureState } from "./resetPure.ts";
import g from "../worker/util/g.ts";
import local from "../worker/util/local.ts";
import { reset as resetSim } from "../worker/util/sim.ts";
import { resetBuildProgress } from "../worker/core/college/runtime/buildProgress.ts";
import { resetFacts } from "../worker/core/college/io/facts.ts";
import { reset as resetPending } from "../worker/core/college/io/pending.ts";
import { resetProjection } from "../worker/core/college/io/projection.ts";
import { resetReveal } from "../worker/core/college/runtime/reveal.ts";
import { resetExecutiveState } from "../worker/core/executive/index.ts";
import {
	setGmTurnover,
	setTraitMode,
} from "../worker/core/executive/testing/switches.ts";
import { resetSeasonLeaders } from "../worker/core/season/getSeasonLeaders.ts";

// Test files share a worker (isolate: false), so whatever one file leaves in a module, in g or in a global is what the next file starts from. Every file starts, and ends, from what the worker had before the first file ran, which makes the result independent of the order the files run in.

const IDB_BASELINE = Symbol.for("fne.test.idbBaseline");
const G_BASELINES = Symbol.for("fne.test.gBaselines");

const IDB_GLOBALS = [
	"indexedDB",
	"IDBCursor",
	"IDBCursorWithValue",
	"IDBDatabase",
	"IDBFactory",
	"IDBIndex",
	"IDBKeyRange",
	"IDBObjectStore",
	"IDBOpenDBRequest",
	"IDBRequest",
	"IDBTransaction",
	"IDBVersionChangeEvent",
] as const;

type GBaseline = Record<string, unknown>;

const holder = globalThis as typeof globalThis & {
	[IDB_BASELINE]?: [string, unknown][];
	[G_BASELINES]?: WeakMap<object, GBaseline>;
};

const idbBaseline = (holder[IDB_BASELINE] ??= IDB_GLOBALS.map((name) => [
	name,
	Reflect.get(globalThis, name),
]));

// A file that calls vi.resetModules gives every file after it a new instance of g, whose get and getRaw read that instance. Copying the first instance's baseline onto it would replace them with methods that read the old object, so each instance keeps the baseline it had when it was new
const gBaselines = (holder[G_BASELINES] ??= new WeakMap());
const gBaseline = gBaselines.get(g) ?? { ...g };
gBaselines.set(g, gBaseline);

// fake-indexeddb/auto defines its globals only the first time a file of the worker imports it, so a file that removed them would leave the files after it without a database
const restoreIndexedDb = () => {
	for (const [name, value] of idbBaseline) {
		if (value !== undefined) {
			Reflect.set(globalThis, name, value);
		}
	}
};

const resetGlobalState = () => {
	resetPureState();
	restoreIndexedDb();
	for (const key of Object.keys(g)) {
		if (!(key in gBaseline)) {
			Reflect.deleteProperty(g, key);
		}
	}
	Object.assign(g, gBaseline);
	local.reset();
};

const resetModuleState = () => {
	resetSim();
	resetPending();
	resetFacts();
	resetProjection();
	resetReveal();
	resetBuildProgress();
	resetSeasonLeaders();
	resetExecutiveState();
	setTraitMode("drawn");
	setGmTurnover(true);
};

// Puts g, local, the globals tests replace and every module registry back to what the worker had before the first test file ran
export const resetTestState = () => {
	resetGlobalState();
	resetModuleState();
};

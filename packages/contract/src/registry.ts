// Each interface starts empty and is filled by the side that owns the implementation, with `declare module "@fne/contract"` next to that code. The other side then reads the full type from here without importing the implementation, so the UI and the worker never import each other.

/** Payload that each worker view hands to its UI view, keyed by view name. The worker fills it from the return type of every `load` function. */
export interface ViewPayloads {}

/** Worker API the UI calls through `toWorker`, grouped by category. The worker fills it from its `api` object. */
export interface WorkerApi {}

/** Handlers of the `main` category. Every domain file in src/worker/api adds its handler object here, and src/worker/api/index.ts must assemble all of them. */
export interface WorkerMainApi {}

/** UI API the worker calls through `toUI`. The UI fills it from its `api` object. */
export interface UiApi {}

export type ViewName = keyof ViewPayloads;

export type View<Name extends ViewName> = ViewPayloads[Name];

export type WorkerApiCategory = keyof WorkerApi;

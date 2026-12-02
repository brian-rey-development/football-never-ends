# @fne/contract

`@fne/contract` is the typed boundary between the worker and the UI, and it exists so that neither side imports the other, not even for a type. It holds the route table, the route parameter types and four registries, and it contains types and plain data only.

## Entry and modules

The package has one entry, `@fne/contract` (`src/index.ts`).

| Module          | Holds                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------ |
| `routeInfos.ts` | `routeInfos`, the map from each URL pattern to its view id, such as `"/l/:lid/injuries": "injuries"`               |
| `routes.ts`     | `ViewId`, `RouteParams<V>` and the link helper types derived from `routeInfos`                                     |
| `registry.ts`   | The registries `ViewPayloads`, `WorkerApi`, `WorkerMainApi` and `UiApi`, plus `View<Name>` and `WorkerApiCategory` |

Each registry is an empty interface that the side owning the implementation fills with `declare module "@fne/contract"`, next to that implementation.

| Registry        | Filled by                                                                              | Read by                                                    |
| --------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `ViewPayloads`  | `src/worker/views/viewPayloads.ts`, from the return type of every worker view's `load` | UI screens, through `View<"injuries">`                     |
| `WorkerApi`     | `src/worker/api/index.ts`, from its `api` object                                       | `toWorker` in `src/ui/util/toWorker.ts`                    |
| `WorkerMainApi` | Each domain file in `src/worker/api/`, such as `notesApi` in `notes.ts`                | `src/worker/api/index.ts`, which must assemble all of them |
| `UiApi`         | `src/ui/api/index.ts`, from its `api` object                                           | `toUI` in `src/worker/util/toUI.ts`                        |

## Imports

The package imports only `@fne/football` and `@fne/kernel`, because some payload types are football types. The `contract-imports-beyond-football` rule in `.dependency-cruiser.cjs` enforces it.

## Example

A screen names its payload by view id and never sees the worker code that builds it.

```ts
import type { RouteParams, View } from "@fne/contract";

type InjuriesView = View<"injuries">;
type Injured = InjuriesView["injuries"][number];

// The URL parameters of /l/:lid/injuries/:team/:season, as the worker view parses them
type Params = RouteParams<"injuries">;
```

## Tests

The package has no tests of its own, since it holds types and a data table. The compiler checks it wherever it is used, `src/ui/router/types.test.ts` checks the route types, and `pnpm smoke` visits every route in `routeInfos` in a headless browser.

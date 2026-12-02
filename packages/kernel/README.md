# @fne/kernel

`@fne/kernel` holds the small pure functions that every other package needs and that belong to none of them, which is statistics, math, number and text formatting, ranges, hashing, promise queues and seeded randomness. It sits at the bottom of the dependency graph and imports nothing, so anything here must read the same in the game engine, the college engine and a screen.

## What belongs here

A function belongs here when it takes plain numbers, strings and arrays and returns the same answer for the same input, with no game knowledge in it. Positions, ratings, teams, seasons and phases go to `@fne/football` or the app, and so does anything that reads storage, the network, the clock or the global `Math.random`. The random stream registry `RandomPurpose` lives here because a purpose number is a contract with every seeded league ever saved, and a contract needs exactly one home.

## Entry and modules

The package has one entry, `@fne/kernel` (`src/index.ts`), which re-exports every module.

| Module                          | Holds                                                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stats.ts`                      | `sum`, `mean`, `median`, `quantileSorted`, the standard deviations and `percentileRank` (mid-rank, clamped to 1..99), with `meanOr` and `medianOr` for a fallback                     |
| `math.ts`                       | `clamp`, `clamp01`, `roundTo` and other small numeric helpers                                                                                                                         |
| `format.ts`, `formatDecimal.ts` | `signed`, `pct`, `plural`, `ordinal` and `formatDecimal`, with U+2212 (`MINUS_SIGN`) as the minus sign                                                                                |
| `range.ts`                      | The one `Range` type (`est`, `lo`, `hi`) and its converters such as `rangeFromSd` and `rangeFromTuple`                                                                                |
| `hash.ts`                       | `hash32`, `fnv1a`, `fmix32` and the other string and number hashes                                                                                                                    |
| `random.ts`                     | `makeSeededRandom`, the `Rng` type, draws that take an `rng` (`uniformWith`, `randIntWith`, `choiceWith`, `shuffled`), `RandomPurpose`, `streamFor`, `deriveSeed` and `CollegeStream` |
| `queue.ts`                      | `createQueue`, a promise queue that runs its jobs one at a time in order, and `resetQueues`, which tests call between files                                                           |
| `object.ts`                     | A typed `keys`, `last` and the `NonEmptyArray` type                                                                                                                                   |

## Imports

The package imports nothing, not even another workspace package, which `.dependency-cruiser.cjs` enforces with the `kernel-imports-package` rule.

## Example

```ts
import { percentileRank, RandomPurpose, streamFor } from "@fne/kernel";

// 50, since two of the five values lie below 31 and one ties it
const rank = percentileRank(31, [12, 25, 31, 40, 48]);

// League seed 1 and person 42 give the same traits stream in every session
const rng = streamFor(RandomPurpose.traits, 1, 42);
const roll = rng();
```

## Tests

Each module has a `*.test.ts` beside it, run by the `packages` project of `vitest.config.ts` without loading the worker (`pnpm test:fast`). The tests pin values taken from the code each function replaced, so a changed answer shows up as a failing expectation.

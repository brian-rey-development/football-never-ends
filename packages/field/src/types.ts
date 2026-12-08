/* Type contract for the football sim. Interfaces and aliases only, no runtime code.
   Field names match legacy/extracted/sim.js exactly. Units are yards and seconds.
   x runs goal line to goal line (-50..50, end zones to +-60), z runs sideline to sideline. */

export type * from "./types/base.ts";
export type * from "./types/roster.ts";
export type * from "./types/playbook.ts";
export type * from "./types/entity.ts";
export type * from "./types/play.ts";
export type * from "./types/match.ts";
export type * from "./types/events.ts";
export type * from "./types/records.ts";
export type * from "./types/state.ts";

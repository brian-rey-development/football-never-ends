import type { UpdateEvents } from "../../../common/types/updateEvents.ts";
import {
	currentSeasonRow,
	objectivesOf,
} from "../../core/executive/view/index.ts";
import g from "../../util/g.ts";
import type { ViewArgs } from "../../util/defineView.ts";

const RELOAD_ON: UpdateEvents = [
	"firstRun",
	"gameSim",
	"newPhase",
	"playerMovement",
	"teamFinances",
];

// The owner's goals for this season with the figures they are measured by, the same data the Staff page shows
export const updateOwnerGoals = async ({ updateEvents }: ViewArgs) =>
	RELOAD_ON.some((event) => updateEvents.has(event))
		? {
				ownerGoals: await objectivesOf(
					await currentSeasonRow(g.get("userTid")),
				),
			}
		: undefined;

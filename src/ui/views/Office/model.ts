import { PHASE_TEXT } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import type { GameTime, GmTask, Matter } from "../../../common/officeTypes.ts";
import { copy, fill } from "../../copy.ts";

export type OfficeView = View<"office">;

export const whenText = (time: GameTime) =>
	`${time.season} ${PHASE_TEXT[time.phase]}`;

export const openTasks = (tasks: readonly GmTask[]) =>
	tasks.filter((task) => !task.done);

export const doneTasks = (tasks: readonly GmTask[]) =>
	tasks.filter((task) => task.done);

export const urgentCount = (matters: readonly Matter[]) =>
	matters.filter((matter) => matter.urgent).length;

export const pendingText = (matters: readonly Matter[]) =>
	fill(copy.office.matters.pending, { n: matters.length });

export const openText = (tasks: readonly GmTask[]) =>
	fill(copy.office.tasks.open, { n: openTasks(tasks).length });

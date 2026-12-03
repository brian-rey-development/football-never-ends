import type { View } from "@fne/contract";
import type { ScheduleData } from "../Schedule/index.tsx";

export type Props = View<"leagueDashboard"> & {
	footballSchedule: ScheduleData;
};

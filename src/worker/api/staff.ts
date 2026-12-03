import { addTask, deleteTask, setTaskDone } from "./office.ts";
import { fireHeadCoach, hireHeadCoach } from "./coachMarket.ts";
import { holdMeeting, meetingOptions } from "./meetings.ts";
import { setTrainingPlan } from "./training.ts";
import { getGmStrategy } from "../views/gmStrategy.ts";

export const staffApi = {
	addTask,
	deleteTask,
	setTaskDone,
	fireHeadCoach,
	hireHeadCoach,
	holdMeeting,
	meetingOptions,
	setTrainingPlan,
	getGmStrategy,
};

type StaffApi = typeof staffApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends StaffApi {}
}

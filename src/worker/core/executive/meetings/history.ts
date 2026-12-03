import type {
	Executive,
	ExecutiveMemory,
} from "../../../../common/executiveTypes.ts";
import type { MeetingRow } from "../../../../common/meetingsTypes.ts";
import { clockIndex } from "../kernel/memory.ts";

const isMeeting = (m: ExecutiveMemory) => m.kind === "meeting" && m.meeting;

const rowOf = (memory: ExecutiveMemory): MeetingRow => {
	const { topic, approach, outcome, choice, line } = memory.meeting!;
	return {
		season: memory.season,
		week: memory.week,
		topic,
		approach,
		outcome,
		...(choice === undefined ? {} : { choice }),
		line,
	};
};

// Stored rows are appended, so on a tie the later index is the newer one
export const meetingRows = (
	memories: readonly ExecutiveMemory[],
): MeetingRow[] =>
	memories
		.map((memory, index) => ({ memory, index }))
		.filter(({ memory }) => isMeeting(memory))
		.toSorted(
			(a, b) =>
				clockIndex(b.memory) - clockIndex(a.memory) || b.index - a.index,
		)
		.map(({ memory }) => rowOf(memory));

export const historyOf = (person: Executive) => meetingRows(person.memories);

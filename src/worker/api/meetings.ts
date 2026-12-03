import type {
	MeetingOptions,
	MeetingResult,
} from "../../common/meetingsTypes.ts";
import { loadOptions, runMeeting } from "../core/executive/meetings/index.ts";
import { fireHeadCoach } from "./coachMarket.ts";

const firedEffect = async (): Promise<string> => {
	const fired = await fireHeadCoach();
	return fired.ok ? "The head coach was let go" : fired.error;
};

// A meeting with the user's owner, head coach or an AI GM. The result carries the person's line, what changed and how the relationship reads now.
export const holdMeeting = async (input: unknown): Promise<MeetingResult> => {
	const { result, fireCoach } = await runMeeting(input);
	if (!result.ok || !fireCoach) {
		return result;
	}
	return { ...result, effect: await firedEffect() };
};

export const meetingOptions = (
	eid: number,
): Promise<MeetingOptions | undefined> => loadOptions(eid);

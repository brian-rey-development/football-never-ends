import type {
	MeetingApproach,
	MeetingChoice,
	MeetingTopic,
} from "../../../common/meetingsTypes.ts";
import { copy, fill } from "../../copy.ts";

type Templates = Partial<
	Record<MeetingTopic, Partial<Record<MeetingApproach, string>>>
>;

const TEMPLATES: Templates = copy.meetings.messages;
const PHRASES: Partial<Record<MeetingTopic, Record<string, string>>> =
	copy.meetings.choicePhrase;
const PLAYER_FALLBACKS: Partial<Record<MeetingTopic, string>> =
	copy.meetings.playerFallback;

type Input = {
	topic: MeetingTopic;
	approach: MeetingApproach;
	choice?: MeetingChoice;
	playerName?: string;
};

// What the GM will say, written from the same topic, choice and approach the meeting is held with
export const messageFor = ({
	topic,
	approach,
	choice,
	playerName,
}: Input): string | undefined => {
	const template = TEMPLATES[topic]?.[approach];
	if (template === undefined) {
		return undefined;
	}
	return fill(template, {
		choice: choice === undefined ? "" : (PHRASES[topic]?.[choice] ?? ""),
		player: playerName ?? PLAYER_FALLBACKS[topic] ?? "",
	});
};

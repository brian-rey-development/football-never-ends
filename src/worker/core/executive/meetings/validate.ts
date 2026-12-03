import type {
	MeetingApproach,
	MeetingChoice,
	MeetingCounterpart,
	MeetingInvalid,
	MeetingRequest,
	MeetingTopic,
} from "../../../../common/meetingsTypes.ts";
import type {
	Executive,
	TrainingFocus,
} from "../../../../common/executiveTypes.ts";
import {
	EXPENSE_CHOICES,
	FOCUS_CHOICES,
	OFFENSE_CHOICES,
	TOPIC_SPECS,
} from "./spec.ts";

const isRecord = (raw: unknown): raw is Record<string, unknown> =>
	typeof raw === "object" && raw !== null;

const isTopic = (value: unknown): value is MeetingTopic =>
	typeof value === "string" && Object.hasOwn(TOPIC_SPECS, value);

export const parseRequest = (raw: unknown): MeetingRequest | MeetingInvalid => {
	if (!isRecord(raw) || !Number.isInteger(raw.eid)) {
		return "unknownPerson";
	}
	if (!isTopic(raw.topic)) {
		return "badTopic";
	}
	const { approaches } = TOPIC_SPECS[raw.topic];
	if (
		typeof raw.approach !== "string" ||
		!Object.hasOwn(approaches, raw.approach)
	) {
		return "badApproach";
	}
	return {
		eid: raw.eid as number,
		topic: raw.topic,
		approach: raw.approach as MeetingApproach,
		...(typeof raw.choice === "string"
			? { choice: raw.choice as MeetingChoice }
			: {}),
		...(Number.isInteger(raw.pid) ? { pid: raw.pid as number } : {}),
	};
};

export const isInvalid = (
	parsed: MeetingRequest | MeetingInvalid,
): parsed is MeetingInvalid => typeof parsed === "string";

const CHOICE_LISTS: Record<
	NonNullable<(typeof TOPIC_SPECS)[MeetingTopic]["choice"]>,
	readonly string[]
> = {
	expense: EXPENSE_CHOICES,
	focus: FOCUS_CHOICES,
	offense: OFFENSE_CHOICES,
};

type Known = {
	role: MeetingCounterpart;
	currentFocus?: TrainingFocus;
	playerPid?: number;
};

const currentChoice = (
	person: Executive,
	kind: "focus" | "offense" | "expense",
	known: Known,
) => {
	if (kind === "offense") {
		return person.role === "coach" ? person.scheme.offense : undefined;
	}
	return kind === "focus" ? known.currentFocus : undefined;
};

const choiceInvalid = (
	person: Executive,
	request: MeetingRequest,
	known: Known,
) => {
	const kind = TOPIC_SPECS[request.topic].choice;
	if (kind === undefined) {
		return false;
	}
	return (
		request.choice === undefined ||
		!CHOICE_LISTS[kind].includes(request.choice) ||
		request.choice === currentChoice(person, kind, known)
	);
};

const needsPlayer = (topic: MeetingTopic) => topic === "askPlayer";

export const validateRequest = (
	person: Executive,
	request: MeetingRequest,
	known: Known,
): MeetingInvalid | undefined => {
	if (TOPIC_SPECS[request.topic].counterpart !== known.role) {
		return "badTopic";
	}
	if (choiceInvalid(person, request, known)) {
		return "badChoice";
	}
	const playerWanted =
		needsPlayer(request.topic) ||
		(request.topic === "youngPlayer" && request.pid !== undefined);
	return playerWanted && known.playerPid === undefined
		? "badPlayer"
		: undefined;
};

import { useCallback, useEffect, useState } from "react";
import type {
	MeetingApproach,
	MeetingChoice,
	MeetingOptions,
	MeetingResult,
	MeetingTopic,
	MeetingTopicOption,
} from "../../../common/meetingsTypes.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";

export type Draft = {
	topic?: MeetingTopic;
	approach?: MeetingApproach;
	choice?: MeetingChoice;
	pid?: number;
};

const firstOf = (option: MeetingTopicOption | undefined): Draft =>
	option
		? {
				topic: option.topic,
				approach: option.approaches[0],
				choice: option.choices?.[0],
			}
		: {};

const firstAvailable = (options: MeetingOptions | undefined) =>
	firstOf(options?.topics.find((t) => t.available));

const useOptions = (eid: number, open: boolean) => {
	const [options, setOptions] = useState<MeetingOptions>();
	const load = useCallback(async () => {
		setOptions(await toWorker("main", "meetingOptions", eid));
	}, [eid]);
	useEffect(() => {
		if (open) {
			void load();
		}
	}, [open, load]);
	return { options, reload: load };
};

export const useMeeting = (eid: number, open: boolean) => {
	const { options, reload } = useOptions(eid, open);
	const [draft, setDraft] = useState<Draft>({});
	const [held, setHeld] = useState<Draft>({});
	const [result, setResult] = useState<MeetingResult>();
	const [busy, setBusy] = useState(false);
	useEffect(() => setDraft(firstAvailable(options)), [options]);
	const pickTopic = (option: MeetingTopicOption) => setDraft(firstOf(option));
	const reset = () => setDraft(firstAvailable(options));
	const hold = async () => {
		setBusy(true);
		const answer = await toWorker("main", "holdMeeting", { eid, ...draft });
		setHeld(draft);
		setResult(answer);
		setBusy(false);
		await realtimeUpdate(["team"]);
	};
	const again = async () => {
		setResult(undefined);
		await reload();
	};
	return {
		options,
		draft,
		held,
		setDraft,
		pickTopic,
		reset,
		result,
		busy,
		hold,
		again,
	};
};

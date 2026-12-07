import type {
	MeetingOptions,
	MeetingRow,
} from "../../../common/meetingsTypes.ts";
import { copy, fill } from "../../copy.ts";
import {
	hasMeetingHistory,
	showMeetingHistory,
	summaryOf,
} from "../MeetingHistory.tsx";
import {
	Button,
	DialogFooter,
	IconText,
	Stack,
	Text,
	TextButton,
} from "@fne/ui";

const WHY: Record<string, string> = copy.meetings.unavailableWhy;

// One reason shared by every topic is the reason the meeting is closed; mixed reasons only say that nothing is open
export const whyOf = (options: MeetingOptions, firstName: string) => {
	const reasons = new Set(options.topics.map((t) => t.reason));
	const [only] = reasons.size === 1 ? [...reasons] : [];
	const key = only !== undefined && only in WHY ? only : "other";
	return fill(WHY[key]!, { name: firstName });
};

const Last = ({ row }: { row: MeetingRow }) => (
	<Stack gap="xs">
		<Text tone="sub" as="p">
			{copy.meetings.lastDiscussion}
		</Text>
		<p>
			<strong>{copy.meetings.topics[row.topic]}</strong>
		</p>
		<p>{summaryOf(row)}</p>
	</Stack>
);

const Footer = ({ onClose }: { onClose: () => void }) => (
	<DialogFooter>
		{hasMeetingHistory() ? (
			<TextButton
				onClick={() => {
					onClose();
					showMeetingHistory();
				}}
			>
				{copy.meetings.viewHistory}
			</TextButton>
		) : null}
		<Button onClick={onClose}>{copy.meetings.close}</Button>
	</DialogFooter>
);

// Every topic is closed, so the dialog says why, when the next meeting can happen and what was said last time
export const Unavailable = ({
	options,
	firstName,
	onClose,
}: {
	options: MeetingOptions;
	firstName: string;
	onClose: () => void;
}) => (
	<>
		<Stack>
			<IconText icon="schedule">
				<strong>{copy.meetings.unavailableTitle}</strong>
			</IconText>
			<p>{whyOf(options, firstName)}</p>
			{options.last ? <Last row={options.last} /> : null}
		</Stack>
		<Footer onClose={onClose} />
	</>
);

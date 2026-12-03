import type {
	MeetingOptions,
	MeetingRow,
} from "../../../common/meetingsTypes.ts";
import { copy, fill } from "../../copy.ts";
import { summaryOf } from "../MeetingHistory.tsx";
import { Button, Icon } from "@fne/ui";

const WHY: Record<string, string> = copy.meetings.unavailableWhy;

const HISTORY_SELECTOR = ".st-hist-panel";

// One reason shared by every topic is the reason the meeting is closed; mixed reasons only say that nothing is open
const whyOf = (options: MeetingOptions, firstName: string) => {
	const reasons = new Set(options.topics.map((t) => t.reason));
	const [only] = reasons.size === 1 ? [...reasons] : [];
	const key = only !== undefined && only in WHY ? only : "other";
	return fill(WHY[key]!, { name: firstName });
};

const Last = ({ row }: { row: MeetingRow }) => (
	<div className="st-last">
		<p className="st-eyebrow">{copy.meetings.lastDiscussion}</p>
		<p className="st-last-topic">{copy.meetings.topics[row.topic]}</p>
		<p className="st-last-summary">{summaryOf(row)}</p>
	</div>
);

const showHistory = (onClose: () => void) => () => {
	onClose();
	document
		.querySelector(HISTORY_SELECTOR)
		?.scrollIntoView({ behavior: "smooth", block: "start" });
};

const Footer = ({ onClose }: { onClose: () => void }) => (
	<div className="st-footer st-footer-split">
		{document.querySelector(HISTORY_SELECTOR) ? (
			<Button
				variant="quiet"
				className="st-history-link"
				onClick={showHistory(onClose)}
			>
				{copy.meetings.viewHistory}
			</Button>
		) : (
			<span />
		)}
		<Button onClick={onClose}>{copy.meetings.close}</Button>
	</div>
);

const Notice = ({ why }: { why: string }) => (
	<div className="st-unavailable">
		<Icon name="schedule" />
		<div>
			<h3 className="st-unavailable-title">{copy.meetings.unavailableTitle}</h3>
			<p className="st-unavailable-why">{why}</p>
		</div>
	</div>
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
		<div className="st-section">
			<Notice why={whyOf(options, firstName)} />
			{options.last ? <Last row={options.last} /> : null}
		</div>
		<Footer onClose={onClose} />
	</>
);

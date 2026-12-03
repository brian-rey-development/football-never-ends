import { useState } from "react";
import type { MeetingOptions } from "../../../common/meetingsTypes.ts";
import { copy } from "../../copy.ts";
import { Dialog } from "@fne/ui";
import { ConfigureStep, TopicStep, type MeetingPlayer } from "./Form.tsx";
import { Head, type MeetingWho } from "./Head.tsx";
import { Response } from "./Response.tsx";
import { Unavailable } from "./Unavailable.tsx";
import { useMeeting } from "./useMeeting.ts";

type Props = MeetingWho & {
	open: boolean;
	onClose: () => void;
	players?: readonly MeetingPlayer[];
};

type Meeting = ReturnType<typeof useMeeting>;

type Step = "topic" | "configure";

const Held = ({ props, meeting }: { props: Props; meeting: Meeting }) => {
	const { result } = meeting;
	return result ? (
		<>
			<Head who={props} quote={result.ok ? result.line : undefined} />
			<Response
				result={result}
				held={meeting.held}
				players={props.players ?? []}
				onAgain={() => void meeting.again()}
				onDone={props.onClose}
			/>
		</>
	) : null;
};

const open = (options: MeetingOptions) =>
	options.topics.some((t) => t.available);

type Ready = { props: Props; meeting: Meeting; options: MeetingOptions };

const Steps = ({ props, meeting, options }: Ready) => {
	const [step, setStep] = useState<Step>("topic");
	const shared = { ...meeting, options };
	return step === "topic" ? (
		<TopicStep {...shared} onContinue={() => setStep("configure")} />
	) : (
		<ConfigureStep
			{...shared}
			players={props.players ?? []}
			onHold={() => void meeting.hold()}
			onBack={() => setStep("topic")}
		/>
	);
};

const Choose = ({ props, meeting, options }: Ready) => (
	<>
		<Head who={props} relationship={options.relationship} />
		{open(options) ? (
			<Steps props={props} meeting={meeting} options={options} />
		) : (
			<Unavailable
				options={options}
				firstName={props.person.firstName}
				onClose={props.onClose}
			/>
		)}
	</>
);

// Topics to choose from, the reason none can be raised, or the answer once the meeting is held
const Body = (props: Props) => {
	const meeting = useMeeting(props.person.eid, props.open);
	const { options, result } = meeting;
	if (result) {
		return <Held props={props} meeting={meeting} />;
	}
	return options ? (
		<Choose props={props} meeting={meeting} options={options} />
	) : null;
};

// A conversation with the owner, the head coach or another team's GM, shaped by whether a meeting can happen now
export const MeetingDialog = (props: Props) => (
	<Dialog
		open={props.open}
		onClose={props.onClose}
		label={copy.meetings.meetWith[props.kind]}
		size="lg"
	>
		<div className="st-meeting">
			<Body {...props} />
		</div>
	</Dialog>
);

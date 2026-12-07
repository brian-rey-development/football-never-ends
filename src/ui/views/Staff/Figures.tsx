import type { View } from "@fne/contract";
import { Metric, recordText, Text } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { RELATIONSHIP_TONE } from "./Meetings.tsx";
import { tallyOf } from "./objectiveText.ts";
import type { StaffMeetings } from "./types.ts";

type Props = View<"staff">;

const TEXT = copy.staff.figures;

const Relationship = ({
	label,
	tip,
	meetings,
	vacant,
}: {
	label: string;
	tip: string;
	meetings: StaffMeetings | undefined;
	vacant: string;
}) => {
	const word = meetings?.options.relationship;
	return (
		<Metric
			label={label}
			tip={tip}
			value={
				word ? (
					<Text tone={RELATIONSHIP_TONE[word]}>
						{copy.staffTerms.relationship[word]}
					</Text>
				) : (
					<Text tone="muted">{vacant}</Text>
				)
			}
		/>
	);
};

const Objectives = ({ data }: { data: Props["objectives"] }) => {
	if (!data) {
		return (
			<Metric
				label={TEXT.objectives}
				value={<Text tone="muted">{TEXT.noObjectives}</Text>}
			/>
		);
	}
	const tally = tallyOf(data);
	return (
		<Metric
			label={tally.judged ? TEXT.objectivesMet : TEXT.objectives}
			tip={tally.judged ? undefined : TEXT.objectivesTip}
			value={fill(TEXT.ofCount, { n: tally.good, count: tally.count })}
		/>
	);
};

const Record = ({ record }: { record: Props["record"] }) =>
	record ? (
		<Metric
			label={TEXT.record}
			value={recordText(record.won, record.lost, record.tied)}
			rank={{ rank: record.rank, count: record.count, group: TEXT.teams }}
		/>
	) : null;

// Where you stand: how the owner and the head coach see you, how the owner's objectives are going and the record they are judged with
export const figuresOf = (props: Props) => [
	<Relationship
		key="owner"
		label={TEXT.owner}
		tip={TEXT.ownerTip}
		meetings={props.ownerMeetings}
		vacant={TEXT.noOwner}
	/>,
	<Relationship
		key="coach"
		label={TEXT.coach}
		tip={TEXT.coachTip}
		meetings={props.coach ? props.coachMeetings : undefined}
		vacant={TEXT.noCoach}
	/>,
	<Objectives key="objectives" data={props.objectives} />,
	<Record key="record" record={props.record} />,
];

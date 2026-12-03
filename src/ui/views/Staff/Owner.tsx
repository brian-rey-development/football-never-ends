import { useState } from "react";
import type { View } from "@fne/contract";
import { MeetingDialog } from "../../components/MeetingDialog/index.tsx";
import { Button, Panel, type DetailPair } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { ObjectiveRows } from "./Objectives.tsx";
import {
	ageOf,
	Eyebrow,
	FactRows,
	PersonBlock,
	ZoneTitle,
	type FactRow,
} from "./parts.tsx";
import { RelationshipValue } from "./Relationship.tsx";

type Props = View<"staff">;
type Owner = NonNullable<Props["owner"]>;

const ownerFacts = (owner: Owner, props: Props): FactRow[] => [
	{
		label: copy.staff.owner.background,
		value: copy.staffTerms.ownerBackground[owner.background],
	},
	...(props.ownerMeetings
		? [
				{
					label: copy.staffTerms.relationshipLabel,
					value: (
						<RelationshipValue
							word={props.ownerMeetings.options.relationship}
						/>
					),
				},
			]
		: []),
];

const ownerMeta = (owner: Owner, props: Props): DetailPair[] => [
	{ label: copy.staff.labels.role, value: copy.meetings.with.owner },
	{ label: copy.staff.labels.since, value: owner.since },
	{ label: copy.terms.age.label, value: ageOf(owner.born, props.season) },
];

const planText = (plan: NonNullable<Props["plan"]>, season: number) => {
	if (plan.direction === "rebuild") {
		return fill(copy.staff.objectives.planTerms.rebuildThrough, {
			year: plan.through,
		});
	}
	return plan.through <= season
		? copy.staff.objectives.planTerms.contendNow
		: fill(copy.staff.objectives.planTerms.contendThrough, {
				year: plan.through,
			});
};

const Plan = ({ plan, season }: Pick<Props, "plan" | "season">) =>
	plan ? (
		<FactRows
			rows={[
				{
					label: copy.staff.objectives.plan,
					value: planText(plan, season),
				},
			]}
		/>
	) : null;

const Objectives = ({
	props,
	onMeet,
}: {
	props: Props;
	onMeet: () => void;
}) => (
	<div className="st-zone">
		<ZoneTitle>
			{fill(copy.staff.objectives.season, { season: props.season })}
		</ZoneTitle>
		{props.objectives ? (
			<ObjectiveRows data={props.objectives} />
		) : (
			<p className="st-muted">{copy.staff.objectives.none}</p>
		)}
		<Plan plan={props.plan} season={props.season} />
		{props.ownerMeetings ? (
			<div className="st-zone-actions">
				<Button onClick={onMeet}>{copy.meetings.meetWith.owner}</Button>
			</div>
		) : null}
	</div>
);

export const OwnerPanel = (props: Props) => {
	const [meeting, setMeeting] = useState(false);
	const { owner } = props;
	if (!owner) {
		return null;
	}
	return (
		<Panel span={12}>
			<Eyebrow>{copy.staff.owner.title}</Eyebrow>
			<div className="st-dept st-dept-two">
				<div className="st-zone">
					<PersonBlock
						person={owner}
						kind="owner"
						season={props.season}
						name={fullName(owner)}
						meta={ownerMeta(owner, props)}
					>
						<FactRows rows={ownerFacts(owner, props)} />
					</PersonBlock>
				</div>
				<Objectives props={props} onMeet={() => setMeeting(true)} />
			</div>
			<MeetingDialog
				open={meeting}
				onClose={() => setMeeting(false)}
				person={owner}
				kind="owner"
				season={props.season}
				teamName={`${props.team.region} ${props.team.name}`}
			/>
		</Panel>
	);
};

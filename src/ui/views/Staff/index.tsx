import type { View } from "@fne/contract";
import {
	EmptyState,
	OverviewLayout,
	Panel,
	TeamMark,
	teamAccentVars,
	type DetailPair,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { HeadCoachPanel } from "./Coach.tsx";
import { CoordinatorsPanel } from "./Coordinators.tsx";
import { figuresOf } from "./Figures.tsx";
import { MeetingsPanel } from "./Meetings.tsx";
import { ObjectivesTable } from "./ObjectivesTable.tsx";

type Props = View<"staff">;

const TEXT = copy.staff;

const planText = (plan: NonNullable<Props["plan"]>, season: number) => {
	if (plan.direction === "rebuild") {
		return fill(TEXT.objectives.planTerms.rebuildThrough, {
			year: plan.through,
		});
	}
	return plan.through <= season
		? TEXT.objectives.planTerms.contendNow
		: fill(TEXT.objectives.planTerms.contendThrough, { year: plan.through });
};

const factsOf = (props: Props): DetailPair[] => [
	...(props.owner
		? [
				{ label: TEXT.facts.owner, value: fullName(props.owner) },
				{ label: TEXT.facts.since, value: props.owner.since },
				{
					label: TEXT.facts.background,
					value: copy.staffTerms.ownerBackground[props.owner.background],
				},
				{ label: TEXT.facts.age, value: props.season - props.owner.born.year },
			]
		: []),
	...(props.plan
		? [
				{
					label: TEXT.objectives.plan,
					value: planText(props.plan, props.season),
				},
			]
		: []),
];

const ObjectivesPanel = (props: Props) => (
	<Panel
		title={fill(TEXT.objectives.season, { season: props.season })}
		sub={TEXT.objectives.sub}
		flush={props.objectives !== undefined}
	>
		{props.objectives ? (
			<ObjectivesTable data={props.objectives} />
		) : (
			<EmptyState>{TEXT.objectives.none}</EmptyState>
		)}
	</Panel>
);

// Where you stand with the owner and the head coach leads, then what the owner expects this season and whether to keep the coach, with the meetings beside them and their history one level down
const Staff = (props: Props) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[props.team.tid];
	return (
		<OverviewLayout
			header={{
				title: TEXT.title,
				context: `${props.team.region} ${props.team.name}`,
				media: <TeamMark team={markOfInfo(info)} size="lg" />,
				facts: factsOf(props),
				accent: teamAccentVars(info?.colors ?? []),
			}}
			figures={figuresOf(props)}
			main={
				<>
					<ObjectivesPanel {...props} />
					<HeadCoachPanel {...props} />
					<CoordinatorsPanel {...props} />
				</>
			}
			side={<MeetingsPanel {...props} />}
		/>
	);
};

export default Staff;

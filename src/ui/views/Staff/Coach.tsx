import { useState } from "react";
import type { View } from "@fne/contract";
import { MeetingDialog } from "../../components/MeetingDialog/index.tsx";
import {
	Button,
	ButtonLink,
	Dialog,
	EmptyState,
	Panel,
	recordText,
	Stack,
	StatGrid,
	Text,
	TextLink,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";
import {
	FactRows,
	GradeBars,
	gradeRow,
	PersonBlock,
	type FactRow,
} from "./parts.tsx";

type Props = View<"staff">;
type Coach = NonNullable<Props["coach"]>;
type Colors = [string, string, string];
type Dress = ReturnType<typeof useTeamDress>;

const SKILLS = ["offense", "development", "defense"] as const;

const hasGames = ({ won, lost, tied }: Coach["job"]) => won + lost + tied > 0;

const coachFacts = (coach: Coach, props: Props): FactRow[] => [
	{
		label: copy.staff.coach.offense,
		value: copy.staffTerms.offenseShort[coach.scheme.offense],
	},
	{
		label: copy.staff.coach.defense,
		value: copy.staffTerms.defenseShort[coach.scheme.defense],
	},
	...(props.coachMeetings
		? [
				{
					label: copy.staffTerms.relationshipLabel,
					value:
						copy.staffTerms.relationship[
							props.coachMeetings.options.relationship
						],
				},
			]
		: []),
];

const Identity = ({
	coach,
	props,
	dress,
}: {
	coach: Coach;
	props: Props;
	dress: Dress;
}) => (
	<PersonBlock
		person={coach}
		kind="coach"
		{...dress}
		season={props.season}
		name={fullName(coach)}
		meta={[
			{ label: copy.staff.labels.role, value: copy.meetings.with.coach },
			{ label: copy.staff.labels.since, value: coach.since },
		]}
	>
		<FactRows rows={coachFacts(coach, props)} />
		<TextLink href={helpers.leagueUrl(["coach", coach.eid])}>
			{copy.staff.coach.profile}
		</TextLink>
	</PersonBlock>
);

const Assessment = ({ coach }: { coach: Coach }) => (
	<Panel title={copy.staff.grades.title} span={4}>
		<GradeBars
			label={copy.staff.grades.title}
			rows={SKILLS.map((skill) =>
				gradeRow(
					skill,
					copy.staffTerms.grades[skill],
					coach.grades?.[skill],
					coach.gradedAmong,
				),
			)}
		/>
	</Panel>
);

const SeasonRecord = ({ coach }: { coach: Coach }) => (
	<Panel title={copy.staff.coach.seasonRecord} span={3}>
		<StatGrid
			items={[
				{
					label: copy.terms.record.label,
					value: hasGames(coach.job)
						? recordText(coach.job.won, coach.job.lost, coach.job.tied)
						: copy.staff.coach.noGames,
				},
			]}
		/>
	</Panel>
);

const FireDialog = ({
	coach,
	open,
	onClose,
}: {
	coach: Coach;
	open: boolean;
	onClose: () => void;
}) => {
	const [error, setError] = useState<string>();
	const fire = async () => {
		const result = await toWorker("main", "fireHeadCoach", undefined);
		if (!result.ok) {
			setError(result.error);
			return;
		}
		onClose();
		await realtimeUpdate(["team"]);
	};
	return (
		<Dialog
			open={open}
			onClose={onClose}
			title={fill(copy.staff.coach.fireTitle, { name: fullName(coach) })}
			footer={
				<>
					<Button onClick={onClose}>{copy.staff.coach.cancel}</Button>
					<Button variant="primary" onClick={() => void fire()}>
						{copy.staff.coach.fireConfirm}
					</Button>
				</>
			}
		>
			<p>{error ?? copy.staff.coach.fireBody}</p>
		</Dialog>
	);
};

const Vacant = () => (
	<Panel
		title={copy.staff.coach.title}
		span={12}
		actions={
			<ButtonLink variant="primary" href={helpers.leagueUrl(["coaches"])}>
				{copy.staff.coach.hire}
			</ButtonLink>
		}
	>
		<Stack gap="sm">
			<EmptyState>{copy.staff.coach.none}</EmptyState>
			<Text tone="sub" as="p">
				{copy.staff.coach.noneNote}
			</Text>
		</Stack>
	</Panel>
);

const useTeamDress = (tid: number) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[tid];
	return {
		colors: info?.colors as Colors | undefined,
		abbrev: info?.abbrev,
		logo: info?.imgURLSmall ?? info?.imgURL,
	};
};

const CoachActions = ({
	props,
	onMeet,
	onFire,
}: {
	props: Props;
	onMeet: () => void;
	onFire: () => void;
}) => (
	<>
		{props.coachMeetings ? (
			<Button onClick={onMeet}>{copy.meetings.meetWith.coach}</Button>
		) : null}
		<Button variant="quiet" onClick={onFire}>
			{copy.staff.coach.fire}
		</Button>
	</>
);

export const CoachPanel = (props: Props) => {
	const [sheet, setSheet] = useState<"meet" | "fire">();
	const dress = useTeamDress(props.team.tid);
	const { coach } = props;
	if (!coach) {
		return <Vacant />;
	}
	return (
		<>
			<Panel
				title={copy.staff.coach.title}
				span={5}
				actions={
					<CoachActions
						props={props}
						onMeet={() => setSheet("meet")}
						onFire={() => setSheet("fire")}
					/>
				}
			>
				<Identity coach={coach} props={props} dress={dress} />
			</Panel>
			<Assessment coach={coach} />
			<SeasonRecord coach={coach} />
			<MeetingDialog
				open={sheet === "meet"}
				onClose={() => setSheet(undefined)}
				person={coach}
				kind="coach"
				{...dress}
				season={props.season}
				teamName={`${props.team.region} ${props.team.name}`}
				record={hasGames(coach.job) ? coach.job : undefined}
			/>
			<FireDialog
				coach={coach}
				open={sheet === "fire"}
				onClose={() => setSheet(undefined)}
			/>
		</>
	);
};

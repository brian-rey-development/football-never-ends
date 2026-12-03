import { useState } from "react";
import type { View } from "@fne/contract";
import { MeetingDialog } from "../../components/MeetingDialog/index.tsx";
import {
	Button,
	ButtonLink,
	Dialog,
	EmptyState,
	GradeSegments,
	Panel,
	recordText,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { toWorker } from "../../util/toWorker.ts";
import {
	Eyebrow,
	FactRows,
	PersonBlock,
	ZoneTitle,
	type FactRow,
} from "./parts.tsx";
import { RelationshipValue } from "./Relationship.tsx";

type Props = View<"staff">;
type Coach = NonNullable<Props["coach"]>;
type Colors = [string, string, string];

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
					value: (
						<RelationshipValue
							word={props.coachMeetings.options.relationship}
						/>
					),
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
	dress: ReturnType<typeof useTeamDress>;
}) => (
	<div className="st-zone">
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
			<a
				className="st-profile-link"
				href={helpers.leagueUrl(["coach", coach.eid])}
			>
				{copy.staff.coach.profile}
				<span aria-hidden="true"> →</span>
			</a>
		</PersonBlock>
	</div>
);

const Assessment = ({ coach }: { coach: Coach }) => (
	<div className="st-zone">
		<ZoneTitle>{copy.staff.grades.title}</ZoneTitle>
		<dl className="st-rows">
			{SKILLS.map((skill) => {
				const grade = coach.grades?.[skill];
				return (
					<div key={skill} className="st-row">
						<dt>{copy.staffTerms.grades[skill]}</dt>
						<dd>
							{grade ? (
								<GradeSegments value={grade.stars} />
							) : (
								copy.staffTerms.grades.notGraded
							)}
						</dd>
						<dd className="st-rank">
							{grade ? helpers.ordinal(grade.rank) : null}
						</dd>
					</div>
				);
			})}
		</dl>
		<p className="st-note">
			{fill(copy.staff.grades.note, { count: coach.gradedAmong })}
		</p>
	</div>
);

const SeasonRecord = ({
	coach,
	props,
	onMeet,
	onFire,
}: {
	coach: Coach;
	props: Props;
	onMeet: () => void;
	onFire: () => void;
}) => (
	<div className="st-zone">
		<Eyebrow>{copy.staff.coach.seasonRecord}</Eyebrow>
		<p className="st-figure-xl">
			{hasGames(coach.job)
				? recordText(coach.job.won, coach.job.lost, coach.job.tied)
				: copy.staff.coach.noGames}
		</p>
		{props.coachMeetings ? (
			<Button variant="primary" className="st-block" onClick={onMeet}>
				{copy.meetings.meetWith.coach}
			</Button>
		) : null}
		<div className="st-manage">
			<span>{copy.staff.coach.management}</span>
			<button type="button" className="st-danger" onClick={onFire}>
				{copy.staff.coach.fire}
			</button>
		</div>
	</div>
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
			label={fill(copy.staff.coach.fireTitle, { name: fullName(coach) })}
		>
			<p>{error ?? copy.staff.coach.fireBody}</p>
			<div className="st-actions">
				<Button variant="primary" onClick={() => void fire()}>
					{copy.staff.coach.fireConfirm}
				</Button>
				<Button onClick={onClose}>{copy.staff.coach.cancel}</Button>
			</div>
		</Dialog>
	);
};

const Vacant = () => (
	<Panel span={12}>
		<Eyebrow>{copy.staff.coach.title}</Eyebrow>
		<EmptyState>{copy.staff.coach.none}</EmptyState>
		<Text tone="sub" as="p">
			{copy.staff.coach.noneNote}
		</Text>
		<div className="st-actions">
			<ButtonLink variant="primary" href={helpers.leagueUrl(["coaches"])}>
				{copy.staff.coach.hire}
			</ButtonLink>
		</div>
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

export const CoachPanel = (props: Props) => {
	const [sheet, setSheet] = useState<"meet" | "fire">();
	const dress = useTeamDress(props.team.tid);
	const { coach } = props;
	if (!coach) {
		return <Vacant />;
	}
	return (
		<Panel span={12}>
			<Eyebrow>{copy.staff.coach.title}</Eyebrow>
			<div className="st-dept st-dept-three">
				<Identity coach={coach} props={props} dress={dress} />
				<Assessment coach={coach} />
				<SeasonRecord
					coach={coach}
					props={props}
					onMeet={() => setSheet("meet")}
					onFire={() => setSheet("fire")}
				/>
			</div>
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
		</Panel>
	);
};

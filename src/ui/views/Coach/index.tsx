import { useState } from "react";
import type { View } from "@fne/contract";
import { MeetingDialog } from "../../components/MeetingDialog/index.tsx";
import { MeetingHistory } from "../../components/MeetingHistory.tsx";
import {
	HeaderBackContext,
	Icon,
	ProfileLayout,
	teamAccentVars,
	TextLink,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { Assessment } from "./Assessment.tsx";
import { CareerTable } from "./CareerTable.tsx";
import { useIdentity } from "./Header.tsx";
import { Philosophy } from "./Philosophy.tsx";
import { RecordChart } from "./RecordChart.tsx";

type Props = View<"coach">;

const BackToStaff = () => (
	<TextLink href={helpers.leagueUrl(["staff"])}>
		<Icon name="chevronLeft" />
		{copy.coach.backToStaff}
	</TextLink>
);

const historyOf = (props: Props) =>
	(props.meetings?.history ?? []).map((row) => ({
		...row,
		role: "coach" as const,
		name: fullName(props.coach),
	}));

const relationshipOf = (props: Props) =>
	props.meetings
		? copy.staffTerms.relationship[props.meetings.options.relationship]
		: undefined;

const CoachMeeting = ({
	props,
	open,
	onClose,
}: {
	props: Props;
	open: boolean;
	onClose: () => void;
}) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = props.team ? teamInfoCache[props.team.tid] : undefined;
	return (
		<MeetingDialog
			open={open}
			onClose={onClose}
			person={{ ...props.coach, born: { year: props.coach.born } }}
			kind="coach"
			colors={info?.colors as [string, string, string] | undefined}
			abbrev={info?.abbrev}
			logo={info?.imgURLSmall ?? info?.imgURL}
			season={props.season}
			teamName={
				props.team ? `${props.team.region} ${props.team.name}` : undefined
			}
			record={props.seasons.find((row) => row.season === props.season)}
		/>
	);
};

// Who the coach is and what he runs on the narrow side, how well he coaches and his record on the wide side, and the meetings with him under them when he is your head coach
const Coach = (props: Props) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const [meeting, setMeeting] = useState(false);
	const meets = props.meetings !== undefined;
	const colors = props.team ? teamInfoCache[props.team.tid]?.colors : undefined;
	const identity = useIdentity({
		...props,
		relationship: relationshipOf(props),
		onMeet: meets ? () => setMeeting(true) : undefined,
	});
	return (
		<HeaderBackContext.Provider value={props.yours ? <BackToStaff /> : null}>
			<ProfileLayout
				identity={identity}
				accent={teamAccentVars(colors ?? [])}
				side={<Philosophy {...props} />}
				main={
					<>
						<Assessment {...props} />
						<CareerTable {...props} />
						<RecordChart {...props} />
					</>
				}
			>
				{meets ? <MeetingHistory rows={historyOf(props)} /> : null}
				{meets ? (
					<CoachMeeting
						props={props}
						open={meeting}
						onClose={() => setMeeting(false)}
					/>
				) : null}
			</ProfileLayout>
		</HeaderBackContext.Provider>
	);
};

export default Coach;

import { useState } from "react";
import type { View } from "@fne/contract";
import { MeetingDialog } from "../../components/MeetingDialog/index.tsx";
import { MeetingHistory } from "../../components/MeetingHistory.tsx";
import { Grid, HeaderBackContext, Icon, Page, TextLink } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { copy } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { helpers } from "../../util/helpers.ts";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { Assessment } from "./Assessment.tsx";
import { CareerTable } from "./CareerTable.tsx";
import { Header } from "./Header.tsx";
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

const Coach = (props: Props) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const [meeting, setMeeting] = useState(false);
	useTitleBar({ title: fullName(props.coach), hideBar: true });
	const info = props.team ? teamInfoCache[props.team.tid] : undefined;
	const own = props.meetings !== undefined;
	const current = props.seasons.find((row) => row.season === props.season);
	return (
		<HeaderBackContext.Provider value={own ? <BackToStaff /> : null}>
			<Page accent={teamAccentVars(info?.colors ?? [])}>
				<Header
					{...props}
					relationship={
						props.meetings
							? copy.staffTerms.relationship[
									props.meetings.options.relationship
								]
							: undefined
					}
					onMeet={own ? () => setMeeting(true) : undefined}
				/>
				<Grid>
					<Assessment {...props} />
					<Philosophy {...props} />
					<CareerTable {...props} />
					<RecordChart {...props} />
					{own ? <MeetingHistory rows={historyOf(props)} /> : null}
				</Grid>
				{own ? (
					<MeetingDialog
						open={meeting}
						onClose={() => setMeeting(false)}
						person={{ ...props.coach, born: { year: props.coach.born } }}
						kind="coach"
						colors={info?.colors as [string, string, string] | undefined}
						abbrev={info?.abbrev}
						logo={info?.imgURLSmall ?? info?.imgURL}
						season={props.season}
						teamName={
							props.team ? `${props.team.region} ${props.team.name}` : undefined
						}
						record={current}
					/>
				) : null}
			</Page>
		</HeaderBackContext.Provider>
	);
};

export default Coach;

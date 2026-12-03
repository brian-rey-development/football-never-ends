import type { MeetingRow } from "../../../common/meetingsTypes.ts";
import type { View } from "@fne/contract";
import {
	MeetingHistory,
	type HistoryEntry,
} from "../../components/MeetingHistory.tsx";
import { EntityHeader, Grid, Page, Text } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { copy } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { CoachPanel } from "./Coach.tsx";
import { OwnerPanel } from "./Owner.tsx";

type Props = View<"staff">;

const SHOWN = 24;

type Person = { firstName: string; lastName: string };

const tag = (
	role: HistoryEntry["role"],
	person: Person | undefined,
	history: MeetingRow[] = [],
): HistoryEntry[] =>
	history.map((row) => ({
		...row,
		role,
		name: person ? fullName(person) : "",
	}));

const entriesOf = (props: Props): HistoryEntry[] =>
	[
		...tag("owner", props.owner, props.ownerMeetings?.history),
		...tag("coach", props.coach, props.coachMeetings?.history),
	]
		.toSorted((a, b) => b.season - a.season || b.week - a.week)
		.slice(0, SHOWN);

const Staff = (props: Props) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	useTitleBar({ title: copy.staff.pageTitle, hideBar: true });
	const { team } = props;
	return (
		<Page accent={teamAccentVars(teamInfoCache[team.tid]?.colors ?? [])}>
			<EntityHeader
				context={
					<>
						<span>{`${team.region} ${team.name}`}</span>
						<Text tone="muted">{copy.staff.eyebrow}</Text>
					</>
				}
				title={copy.staff.title}
			/>
			<Grid>
				<OwnerPanel {...props} />
				<CoachPanel {...props} />
				<MeetingHistory rows={entriesOf(props)} />
			</Grid>
		</Page>
	);
};

export default Staff;

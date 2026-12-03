import { useState } from "react";
import type { View } from "@fne/contract";
import { MeetingDialog } from "../../components/MeetingDialog/index.tsx";
import { MeetingHistory } from "../../components/MeetingHistory.tsx";
import { Button, Pairs, Panel } from "@fne/ui";
import { copy } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";

type Props = Pick<View<"gm">, "gm" | "meetings"> & {
	teamName?: string;
};

// Meetings with another team's GM, beside the deals that shaped the relationship
export const Meetings = ({ gm, meetings, teamName }: Props) => {
	const [open, setOpen] = useState(false);
	const { season } = useLocal(["season"]);
	if (!meetings) {
		return null;
	}
	return (
		<>
			<Panel
				span={12}
				actions={
					<Button onClick={() => setOpen(true)}>
						{copy.meetings.meetWith.gm}
					</Button>
				}
			>
				<Pairs
					rows={[
						[
							{
								label: copy.staffTerms.relationshipLabel,
								value:
									copy.staffTerms.relationship[meetings.options.relationship],
							},
						],
					]}
				/>
				<MeetingDialog
					open={open}
					onClose={() => setOpen(false)}
					person={{
						eid: gm.eid,
						firstName: gm.firstName,
						lastName: gm.lastName,
						gender: gm.gender,
					}}
					kind="gm"
					season={season}
					players={meetings.roster}
					teamName={teamName}
				/>
			</Panel>
			<MeetingHistory
				rows={meetings.history.map((row) => ({
					...row,
					role: "gm",
					name: fullName(gm),
				}))}
			/>
		</>
	);
};

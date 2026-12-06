import { FormField, Select, Stack } from "@fne/ui";
import { copy } from "../../copy.ts";
import { useState } from "react";
import { orderBy } from "../../../common/utils.ts";
import { type EditProps, FormButtons, formatTeamOption } from "./common.tsx";

const EditContraction = ({
	event,
	onCancel,
	onSave,
	saving,
	seasonPhaseInvalid,
	teams,
}: EditProps<"contraction">) => {
	const [tid, setTid] = useState(event?.info.tid);

	const activeTeams = orderBy(
		teams.filter((t) => t.active),
		["region", "name", "tid"],
	);

	// Selected team may not be active anymore, if the season/phase changed
	const selectedTeam = activeTeams.find((t) => t.tid === tid);

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				if (selectedTeam) {
					onSave({ tid: selectedTeam.tid });
				}
			}}
		>
			<Stack>
				<FormField
					label={copy.terms.team.label}
					hint={copy.scheduledEvents.contraction.note}
				>
					<Select
						aria-label={copy.terms.team.label}
						value={selectedTeam?.tid ?? ""}
						onChange={(event) => {
							setTid(Number.parseInt(event.target.value));
						}}
					>
						<option value="" disabled>
							{copy.scheduledEvents.selectTeam}
						</option>
						{activeTeams.map((t) => (
							<option key={t.tid} value={t.tid}>
								{formatTeamOption(t)}
							</option>
						))}
					</Select>
				</FormField>
				<FormButtons
					disabled={!selectedTeam || seasonPhaseInvalid}
					onCancel={onCancel}
					saving={saving}
				/>
			</Stack>
		</form>
	);
};

export default EditContraction;

import { useId, useState } from "react";
import { Button, Dialog } from "@fne/ui";
import type { NonEmptyArray } from "@fne/kernel";
import {
	DEFAULT_JERSEY,
	DEFAULT_TEAM_COLORS,
	PHASES_WHERE_TEAMS_CAN_BE_DISABLED,
} from "../../../common/constants.ts";
import type { NewLeagueTeamWithoutRank } from "../../../common/newLeagueTypes.ts";
import type { Conf, Div } from "../../../common/types/gameAttributes.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import TeamForm, { getNumTeamsByDid } from "../ManageTeams/TeamForm.tsx";
import { setTeamFormValue } from "../ManageTeams/teamFormValues.ts";

type FormTeam = {
	tid: number;
	region: string;
	name: string;
	abbrev: string;
	pop: string;
	stadiumCapacity: string;
	colors: [string, string, string];
	jersey: string;
	did: string;
	imgURL: string;
	imgURLSmall: string;
};

const toFormTeam = (t: NewLeagueTeamWithoutRank): FormTeam => ({
	tid: t.tid,
	region: t.region,
	name: t.name,
	abbrev: t.abbrev,
	pop: String(t.pop),
	stadiumCapacity: String(t.stadiumCapacity),
	colors: t.colors ?? DEFAULT_TEAM_COLORS,
	jersey: t.jersey ?? DEFAULT_JERSEY,
	did: String(t.did),
	imgURL: t.imgURL ?? "",
	imgURLSmall: t.imgURLSmall ?? "",
});

const toTeam = (form: FormTeam, divs: Div[]): NewLeagueTeamWithoutRank => {
	const did = Number.parseInt(form.did);
	const div = divs.find((d) => d.did === did);
	if (!div) {
		throw new Error("Invalid div");
	}
	return {
		tid: form.tid,
		region: form.region,
		name: form.name,
		abbrev: form.abbrev,
		pop: helpers.localeParseFloat(form.pop),
		stadiumCapacity: Number.parseInt(form.stadiumCapacity),
		colors: form.colors,
		jersey: form.jersey,
		did,
		cid: div.cid,
		imgURL: form.imgURL,
		imgURLSmall: form.imgURLSmall === "" ? undefined : form.imgURLSmall,
	};
};

type Props = {
	t: NewLeagueTeamWithoutRank | undefined;
	confs: NonEmptyArray<Conf>;
	divs: NonEmptyArray<Div>;
	onCancel: () => void;
	onSave: (t: NewLeagueTeamWithoutRank) => void;
	teams: NewLeagueTeamWithoutRank[];
};

export const EditTeamModal = ({
	t,
	confs,
	divs,
	onCancel,
	onSave,
	teams,
}: Props) => {
	const { godMode, phase } = useLocal(["godMode", "phase"]);
	const formId = useId();
	const [controlledTeam, setControlledTeam] = useState<FormTeam | undefined>();

	if (t && (!controlledTeam || controlledTeam.tid !== t.tid)) {
		setControlledTeam(toFormTeam(t));
	}

	// See comments in ColorPicker explaining why this is needed
	if (!controlledTeam || !t) {
		return null;
	}

	// Use the division from the form for the team being edited
	const numTeamsByDid = getNumTeamsByDid([
		...teams.filter((t2) => t2.tid !== t.tid).map((t2) => t2.did),
		Number.parseInt(controlledTeam.did),
	]);

	return (
		<Dialog
			size="lg"
			open
			onClose={onCancel}
			title={copy.manageConfs.editTeam}
			footer={
				<>
					<Button onClick={onCancel}>{copy.buttons.cancel}</Button>
					<Button type="submit" form={formId} variant="primary">
						{copy.manageConfs.saveTeam}
					</Button>
				</>
			}
		>
			<form
				id={formId}
				onSubmit={(event) => {
					event.preventDefault();
					onSave(toTeam(controlledTeam, divs));
				}}
			>
				<TeamForm
					confs={confs}
					divs={divs}
					handleInputChange={(field, event) => {
						setControlledTeam(
							setTeamFormValue(controlledTeam, field, event.target.value),
						);
					}}
					disablePop={!godMode}
					disableStatus={
						!godMode || !PHASES_WHERE_TEAMS_CAN_BE_DISABLED.has(phase)
					}
					disableStadiumCapacity={!godMode}
					numTeamsByDid={numTeamsByDid}
					t={controlledTeam}
				/>
			</form>
		</Dialog>
	);
};

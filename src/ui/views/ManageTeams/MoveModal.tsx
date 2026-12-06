import { useState } from "react";
import teamInfos from "../../../common/teamInfos.ts";
import getTeamInfos from "../../../common/getTeamInfos.ts";
import { TeamsSplitNorthAmericaWorld } from "../../components/TeamsSplitNorthAmericaWorld.tsx";
import { TeamLogoJerseyInfo } from "../../components/TeamLogoJerseyInfo.tsx";
import { orderBy } from "../../../common/utils.ts";
import {
	Button,
	Checkbox,
	Dialog,
	FormField,
	Pairs,
	Select,
	Split,
	Stack,
} from "@fne/ui";
import { copy } from "../../copy.ts";

type MoveModalTeam = {
	abbrev: string;
	colors: [string, string, string];
	jersey?: string;
	name: string;
	region: string;
	pop: number | string;
	imgURL?: string;
	imgURLSmall?: string;
};

export type MoveModalTeamFinal = MoveModalTeam & {
	jersey: string;
	pop: number;
	imgURL: string;
};

const MoveModal = ({
	show,
	onHide,
	onSave,
	currentTeam,
}: {
	show: boolean;
	onHide: () => void;
	onSave: (newTeamInfo: MoveModalTeamFinal, rebrand: boolean) => void;
	currentTeam: MoveModalTeam;
}) => {
	const abbrevs = Object.keys(teamInfos);
	const moveOptions = orderBy(
		getTeamInfos(
			abbrevs.map((abbrev) => ({
				abbrev,
				tid: -1,
				cid: -1,
				did: -1,
			})),
		),
		["region", "name"],
	);

	const [selectedRegion, setSelectedRegion] = useState(0);
	const selectedTeam = moveOptions[selectedRegion]!;

	const [rebrandTeam, setRebrandTeam] = useState(true);

	const brandedTeam = rebrandTeam ? selectedTeam : currentTeam;

	return (
		<Dialog
			open={show}
			onClose={onHide}
			size="md"
			title={copy.dialogLabels.moveTeam}
			footer={
				<>
					<Button onClick={onHide}>{copy.buttons.cancel}</Button>
					<Button
						variant="primary"
						onClick={() => onSave(selectedTeam, rebrandTeam)}
					>
						{copy.buttons.save}
					</Button>
				</>
			}
		>
			<Split>
				<Stack>
					<FormField label={copy.moveTeam.region}>
						<Select
							onChange={(event) => {
								setSelectedRegion(Number.parseInt(event.target.value));
							}}
							value={selectedRegion}
						>
							<TeamsSplitNorthAmericaWorld
								teams={moveOptions}
								option={(t, i) => (
									<option key={i} value={i}>
										{t.region}
									</option>
								)}
							/>
						</Select>
					</FormField>
					<Pairs
						rows={[
							{
								label: copy.moveTeam.population,
								value: `${selectedTeam.pop} ${copy.moveTeam.million}`,
							},
						]}
					/>
					<Checkbox
						label={copy.moveTeam.rebrand}
						checked={rebrandTeam}
						onChange={setRebrandTeam}
					/>
				</Stack>
				<TeamLogoJerseyInfo
					brandedTeam={brandedTeam}
					selectedTeam={selectedTeam}
				/>
			</Split>
		</Dialog>
	);
};

export default MoveModal;

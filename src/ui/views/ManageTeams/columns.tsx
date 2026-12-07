import { useState } from "react";
import {
	Button,
	Cluster,
	NumberField,
	Select,
	TextField,
	type Column,
} from "@fne/ui";
import type { View } from "@fne/contract";
import { copy } from "../../copy.ts";
import { JerseyFields } from "./JerseyFields.tsx";
import MoveModal from "./MoveModal.tsx";
import { applyMove } from "./teamFormValues.ts";
import type { ManageTeam } from "./useManageTeamsState.ts";

const MAX_POPULATION_MILLIONS = 1000;
const POPULATION_DECIMALS = 3;
const MAX_STADIUM_CAPACITY = 10_000_000;
const REGION_CHARS = 9;
const NAME_CHARS = 8;
const ABBREV_CHARS = 5;
const URL_CHARS = 6;

type Edit = (tid: number) => (field: string, value: string) => void;

export type TeamColumnsInput = {
	confs: View<"manageTeams">["confs"];
	divs: View<"manageTeams">["divs"];
	godMode: boolean;
	disableStatus: boolean;
	edit: Edit;
};

type TextFieldName = "region" | "name" | "abbrev" | "imgURL" | "imgURLSmall";

const divisionLabel = (
	div: TeamColumnsInput["divs"][number],
	{ confs }: TeamColumnsInput,
) => {
	const conf = confs.find((c) => c.cid === div.cid);
	return conf ? `${div.name} (${conf.name})` : div.name;
};

const TextCell = ({
	t,
	field,
	label,
	edit,
	width,
}: {
	t: ManageTeam;
	field: TextFieldName;
	label: string;
	edit: Edit;
	width: number;
}) => (
	<TextField
		width={width}
		label={label}
		placeholder=""
		value={t[field] ?? ""}
		onChange={(value) => edit(t.tid)(field, value)}
	/>
);

const RegionCell = ({ t, edit }: { t: ManageTeam; edit: Edit }) => {
	const [moving, setMoving] = useState(false);
	return (
		<Cluster gap="xs" nowrap>
			<TextCell
				t={t}
				field="region"
				label={copy.teamForm.region}
				edit={edit}
				width={REGION_CHARS}
			/>
			<Button onClick={() => setMoving(true)}>{copy.teamForm.move}</Button>
			<MoveModal
				show={moving}
				onHide={() => setMoving(false)}
				onSave={(info, rebrand) => {
					applyMove(
						(field) => (value) => edit(t.tid)(field, value),
						info,
						rebrand,
					);
					setMoving(false);
				}}
				currentTeam={t}
			/>
		</Cluster>
	);
};

const text = (
	field: TextFieldName,
	label: string,
	edit: Edit,
	width: number,
): Column<ManageTeam> => ({
	key: field,
	label,
	align: "left",
	cell: (t) => (
		<TextCell t={t} field={field} label={label} edit={edit} width={width} />
	),
});

const numberColumn = (
	key: "pop" | "stadiumCapacity",
	label: string,
	{ edit, godMode }: TeamColumnsInput,
): Column<ManageTeam> => ({
	key,
	label,
	align: "left",
	cell: (t) => (
		<NumberField
			label={label}
			value={String(t[key])}
			onChange={(value) => edit(t.tid)(key, value)}
			min={0}
			max={key === "pop" ? MAX_POPULATION_MILLIONS : MAX_STADIUM_CAPACITY}
			decimals={key === "pop" ? POPULATION_DECIMALS : undefined}
			disabled={!godMode}
		/>
	),
});

export const teamColumns = (input: TeamColumnsInput): Column<ManageTeam>[] => {
	const { edit } = input;
	return [
		{
			key: "region",
			label: copy.teamForm.region,
			align: "left",
			cell: (t) => <RegionCell t={t} edit={edit} />,
		},
		text("name", copy.teamForm.name, edit, NAME_CHARS),
		text("abbrev", copy.teamForm.abbrev, edit, ABBREV_CHARS),
		{
			key: "did",
			label: copy.teamForm.division,
			align: "left",
			cell: (t) => (
				<Select
					aria-label={copy.teamForm.division}
					value={t.did}
					onChange={(e) => edit(t.tid)("did", e.target.value)}
				>
					{input.divs.map((div) => (
						<option key={div.did} value={div.did}>
							{divisionLabel(div, input)}
						</option>
					))}
				</Select>
			),
		},
		numberColumn("pop", copy.teamForm.populationShort, input),
		numberColumn("stadiumCapacity", copy.teamForm.capacityShort, input),
		text("imgURL", copy.teamForm.logoUrl, edit, URL_CHARS),
		text("imgURLSmall", copy.teamForm.smallLogo, edit, URL_CHARS),
		{
			key: "jersey",
			label: copy.teamForm.jersey,
			align: "left",
			cell: (t) => (
				<JerseyFields
					t={t}
					toggles={undefined}
					bare
					onChange={(field, value) => edit(t.tid)(field, value)}
				/>
			),
		},
		{
			key: "status",
			label: copy.teamForm.status,
			align: "left",
			cell: (t) => (
				<Select
					aria-label={copy.teamForm.status}
					disabled={input.disableStatus}
					value={t.disabled ? "1" : "0"}
					onChange={(e) => edit(t.tid)("disabled", e.target.value)}
				>
					<option value="0">{copy.teamForm.active}</option>
					<option value="1">{copy.teamForm.inactive}</option>
				</Select>
			),
		},
	];
};

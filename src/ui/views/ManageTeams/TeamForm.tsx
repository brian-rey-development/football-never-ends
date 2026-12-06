import { useState, type ReactNode } from "react";
import {
	Button,
	Checkbox,
	Cluster,
	Field,
	FormGrid,
	NumberField,
	Select,
	Stack,
	Text,
	TextField,
	type FormColumns,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import type { ExpansionDraftSetupTeam } from "../../../common/types/gameAttributes.ts";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";
import { JerseyFields } from "./JerseyFields.tsx";
import MoveModal, { type MoveModalTeamFinal } from "./MoveModal.tsx";

export type TeamFormToggleField =
	| "abbrev"
	| "colors"
	| "did"
	| "imgURL"
	| "imgURLSmall"
	| "jersey"
	| "name"
	| "pop"
	| "region"
	| "stadiumCapacity";

type FieldToggles = {
	enabled: ReadonlySet<TeamFormToggleField>;
	onToggle: (field: TeamFormToggleField) => void;
};

const MAX_POPULATION_MILLIONS = 1000;
const POPULATION_DECIMALS = 3;
const MAX_STADIUM_CAPACITY = 10_000_000;

// For the numTeamsByDid prop of TeamForm
export const getNumTeamsByDid = (dids: number[]) => {
	const numTeamsByDid = new Map<number, number>();
	for (const did of dids) {
		numTeamsByDid.set(did, (numTeamsByDid.get(did) ?? 0) + 1);
	}
	return numTeamsByDid;
};

// Normally just a labelled field. With toggles, the label becomes a checkbox that enables the field
const Labeled = ({
	field,
	label,
	toggles,
	children,
}: {
	field: TeamFormToggleField;
	label: string;
	toggles: FieldToggles | undefined;
	children: ReactNode;
}) =>
	toggles ? (
		<Stack gap="xs">
			<Checkbox
				label={label}
				checked={toggles.enabled.has(field)}
				onChange={() => toggles.onToggle(field)}
			/>
			{children}
		</Stack>
	) : (
		<Field label={label}>{children}</Field>
	);

type TeamFormTeam = (
	| Omit<View<"manageTeams">["teams"][number], "tid">
	| (Omit<ExpansionDraftSetupTeam, "takeControl"> & { disabled?: boolean })
) & { usePlayers?: boolean };

type TeamFormProps = {
	// Screens that still lay the form out with Bootstrap columns pass these. They are ignored, and can go once those screens use the form kit
	classNamesCol?: readonly string[];
	classNameLabel?: string;
	columns?: FormColumns;
	confs: View<"manageTeams">["confs"];
	disablePop?: boolean;
	disableStatus?: boolean;
	disableStadiumCapacity?: boolean;
	divs: View<"manageTeams">["divs"];

	// When defined, each field has a checkbox and only the enabled fields can be edited
	fieldToggles?: FieldToggles;

	handleInputChange: (
		field: string,
		event: { target: { value: string } },
	) => void;
	hideStatus?: boolean;
	showPlayers?: boolean;
	moveButton?: boolean;
	numTeamsByDid: Map<number, number>;
	t: TeamFormTeam;
};

const divisionLabel = (
	div: TeamFormProps["divs"][number],
	confs: TeamFormProps["confs"],
	numTeamsByDid: Map<number, number>,
) => {
	const conf = confs.find((c) => c.cid === div.cid);
	const name = conf ? `${div.name} (${conf.name})` : div.name;
	const numTeams = numTeamsByDid.get(div.did) ?? 0;
	return `${name} - ${numTeams} ${helpers.plural("team", numTeams)}`;
};

// A disabled text field shows its value as plain text, because TextField has no disabled state
const TeamText = ({
	label,
	value,
	disabled,
	onChange,
}: {
	label: string;
	value: string | undefined;
	disabled: boolean;
	onChange: (value: string) => void;
}) =>
	disabled ? (
		<Text tone="muted">{value}</Text>
	) : (
		<TextField
			label={label}
			value={value ?? ""}
			onChange={onChange}
			placeholder=""
		/>
	);

const TeamForm = ({
	columns = 2,
	confs,
	disablePop,
	disableStadiumCapacity,
	disableStatus,
	divs,
	fieldToggles,
	handleInputChange,
	hideStatus,
	showPlayers,
	moveButton,
	numTeamsByDid,
	t,
}: TeamFormProps) => {
	const [showMoveModal, setShowMoveModal] = useState(false);

	const change = (field: string) => (value: string) => {
		handleInputChange(field, { target: { value } });
	};
	const off = (field: TeamFormToggleField) =>
		fieldToggles !== undefined && !fieldToggles.enabled.has(field);

	const saveMoveModal = (newTeamInfo: MoveModalTeamFinal, rebrand: boolean) => {
		change("region")(newTeamInfo.region);
		change("abbrev")(newTeamInfo.abbrev);
		change("pop")(String(newTeamInfo.pop));

		if (rebrand) {
			change("jersey")(newTeamInfo.jersey);
			change("name")(newTeamInfo.name);
			change("imgURL")(newTeamInfo.imgURL);
			change("imgURLSmall")(newTeamInfo.imgURLSmall ?? "");
			newTeamInfo.colors.forEach((color, i) => change(`colors${i}`)(color));
		}

		setShowMoveModal(false);
	};

	const textField = (
		field: "region" | "name" | "abbrev" | "imgURL" | "imgURLSmall",
		label: string,
	) => (
		<Labeled field={field} label={label} toggles={fieldToggles}>
			<TeamText
				label={label}
				value={t[field]}
				disabled={off(field)}
				onChange={change(field)}
			/>
		</Labeled>
	);

	const jerseyToggles = fieldToggles && {
		colors: {
			enabled: fieldToggles.enabled.has("colors"),
			toggle: () => fieldToggles.onToggle("colors"),
		},
		jersey: {
			enabled: fieldToggles.enabled.has("jersey"),
			toggle: () => fieldToggles.onToggle("jersey"),
		},
	};

	return (
		<>
			<FormGrid columns={columns}>
				<Labeled
					field="region"
					label={copy.teamForm.region}
					toggles={fieldToggles}
				>
					<Cluster gap="xs">
						<TeamText
							label={copy.teamForm.region}
							value={t.region}
							disabled={off("region")}
							onChange={change("region")}
						/>
						{moveButton ? (
							<Button onClick={() => setShowMoveModal(true)}>
								{copy.teamForm.move}
							</Button>
						) : null}
					</Cluster>
				</Labeled>
				{textField("name", copy.teamForm.name)}
				{textField("abbrev", copy.teamForm.abbrev)}
				<Labeled
					field="did"
					label={copy.teamForm.division}
					toggles={fieldToggles}
				>
					<Select
						disabled={off("did")}
						onChange={(e) => change("did")(e.target.value)}
						value={t.did}
					>
						{divs.map((div) => (
							<option key={div.did} value={div.did}>
								{divisionLabel(div, confs, numTeamsByDid)}
							</option>
						))}
					</Select>
				</Labeled>
				<Labeled
					field="pop"
					label={copy.teamForm.population}
					toggles={fieldToggles}
				>
					<NumberField
						label={copy.teamForm.population}
						value={String(t.pop)}
						onChange={change("pop")}
						min={0}
						max={MAX_POPULATION_MILLIONS}
						decimals={POPULATION_DECIMALS}
						disabled={disablePop || off("pop")}
					/>
				</Labeled>
				<Labeled
					field="stadiumCapacity"
					label={copy.teamForm.stadiumCapacity}
					toggles={fieldToggles}
				>
					<NumberField
						label={copy.teamForm.stadiumCapacity}
						value={String(t.stadiumCapacity)}
						onChange={change("stadiumCapacity")}
						min={0}
						max={MAX_STADIUM_CAPACITY}
						disabled={disableStadiumCapacity || off("stadiumCapacity")}
					/>
				</Labeled>
				{textField("imgURL", copy.teamForm.logoUrl)}
				{textField("imgURLSmall", copy.teamForm.smallLogo)}
				<JerseyFields t={t} toggles={jerseyToggles} onChange={change} />
				{!hideStatus ? (
					<Field label={copy.teamForm.status}>
						<Select
							disabled={disableStatus}
							onChange={(e) => change("disabled")(e.target.value)}
							value={t.disabled ? "1" : "0"}
						>
							<option value="0">{copy.teamForm.active}</option>
							<option value="1">{copy.teamForm.inactive}</option>
						</Select>
					</Field>
				) : null}
				{showPlayers ? (
					<Checkbox
						label={copy.teamForm.includePlayers}
						checked={!!t.usePlayers}
						onChange={(checked) => change("usePlayers")(String(checked))}
					/>
				) : null}
			</FormGrid>
			{moveButton ? (
				<MoveModal
					show={showMoveModal}
					onHide={() => setShowMoveModal(false)}
					onSave={saveMoveModal}
					currentTeam={t}
				/>
			) : null}
		</>
	);
};

export default TeamForm;

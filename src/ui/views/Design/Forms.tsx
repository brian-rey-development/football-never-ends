import { useState } from "react";
import {
	Addon,
	Button,
	ControlFigure,
	ControlRow,
	FieldGroup,
	FormField,
	FormGrid,
	FormTable,
	Grow,
	Cluster,
	TeamMark,
	Table,
	type Column,
	InputGroup,
	Panel,
	Popover,
	ProgressBar,
	Select,
	SettingItem,
	SettingList,
	Slider,
	Switch,
	TextArea,
	TextInput,
	ValueField,
} from "@fne/ui";
import { copy } from "../../copy.ts";

const TEXT = copy.designForms;

const FIELDS_ID = "design-forms";

const Fields = () => {
	const [note, setNote] = useState("");
	return (
		<Panel title={TEXT.fields.title} meta={TEXT.fields.meta} span={6}>
			<FormGrid columns={2}>
				<FormField
					label={TEXT.fields.team}
					htmlFor={`${FIELDS_ID}-team`}
					hint={TEXT.fields.teamHint}
				>
					<Select id={`${FIELDS_ID}-team`} defaultValue="atl">
						<option value="atl">{TEXT.fields.atlanta}</option>
						<option value="bos">{TEXT.fields.boston}</option>
					</Select>
				</FormField>
				<FormField label={TEXT.fields.name} htmlFor={`${FIELDS_ID}-name`}>
					<InputGroup>
						<TextInput
							id={`${FIELDS_ID}-name`}
							label={TEXT.fields.name}
							defaultValue="Marcus"
						/>
						<Button>{TEXT.fields.random}</Button>
					</InputGroup>
				</FormField>
				<FieldGroup label={TEXT.fields.alerts}>
					<Switch label={TEXT.fields.trades} defaultChecked />
				</FieldGroup>
				<FormField label={TEXT.fields.cap} htmlFor={`${FIELDS_ID}-cap`}>
					<InputGroup>
						<Addon>$</Addon>
						<ValueField
							id={`${FIELDS_ID}-cap`}
							label={TEXT.fields.cap}
							defaultValue="255"
						/>
						<Addon>{TEXT.fields.million}</Addon>
					</InputGroup>
				</FormField>
			</FormGrid>
			<FormField label={TEXT.fields.notes} htmlFor={`${FIELDS_ID}-notes`}>
				<TextArea
					id={`${FIELDS_ID}-notes`}
					label={TEXT.fields.notes}
					value={note}
					onChange={(event) => setNote(event.target.value)}
				/>
			</FormField>
		</Panel>
	);
};

const Settings = () => {
	const [level, setLevel] = useState(0.5);
	return (
		<Panel title={TEXT.settings.title} meta={TEXT.settings.meta} span={6}>
			<SettingList>
				<SettingItem
					name={TEXT.settings.intensity}
					htmlFor={`${FIELDS_ID}-level`}
					notes={TEXT.settings.intensityNote}
				>
					<ControlRow>
						<Slider
							id={`${FIELDS_ID}-level`}
							label={TEXT.settings.intensity}
							min={0}
							max={1}
							step={0.05}
							value={level}
							onChange={(event) => setLevel(event.target.valueAsNumber)}
						/>
						<ControlFigure>{Math.round(level * 100)}%</ControlFigure>
					</ControlRow>
				</SettingItem>
				<SettingItem
					name={TEXT.settings.locked}
					htmlFor={`${FIELDS_ID}-lock`}
					locked
				>
					<ValueField
						id={`${FIELDS_ID}-lock`}
						label={TEXT.settings.locked}
						value="17"
						disabled
						readOnly
					/>
				</SettingItem>
			</SettingList>
		</Panel>
	);
};

type WeightRow = { id: string; name: string; weight: string };

const WEIGHT_ROWS: WeightRow[] = [
	{ id: "a", name: "Hale", weight: "40" },
	{ id: "b", name: "Okafor", weight: "60" },
];

const WEIGHT_COLUMNS: Column<WeightRow>[] = [
	{
		key: "name",
		label: TEXT.table.name,
		fill: true,
		cell: (row) => (
			<TextInput label={TEXT.table.rowName} defaultValue={row.name} />
		),
	},
	{
		key: "weight",
		label: TEXT.table.weight,
		align: "right",
		cell: (row) => (
			<ValueField label={TEXT.table.rowWeight} defaultValue={row.weight} />
		),
	},
];

const FieldTable = () => (
	<Panel title={TEXT.table.title} meta={TEXT.table.meta} span={6} flush>
		<FormTable>
			<Table
				columns={WEIGHT_COLUMNS}
				rows={WEIGHT_ROWS}
				rowKey={(row) => row.id}
				dense
			/>
		</FormTable>
	</Panel>
);

const GrowRow = () => (
	<Panel title={TEXT.grow.title} meta={TEXT.grow.meta} span={6}>
		<Cluster>
			<TeamMark team={{ abbrev: "ATL", color: "#a71930" }} size="lg" />
			<Grow>
				<TextInput label={TEXT.grow.label} defaultValue="Atlanta" />
			</Grow>
		</Cluster>
	</Panel>
);

const Progress = () => (
	<Panel title={TEXT.progress.title} meta={TEXT.progress.meta} span={6}>
		<ProgressBar label={TEXT.progress.label} percent={60} active />
		<Popover label={TEXT.progress.help} title={TEXT.progress.helpTitle}>
			{TEXT.progress.helpBody}
		</Popover>
	</Panel>
);

export const Forms = () => (
	<>
		<Fields />
		<Settings />
		<Progress />
		<FieldTable />
		<GrowRow />
	</>
);

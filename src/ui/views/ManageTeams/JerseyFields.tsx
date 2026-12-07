import { useState } from "react";
import type { FaceConfig } from "facesjs";
import {
	Checkbox,
	Cluster,
	FieldGroup,
	Select,
	Stack,
	TextButton,
} from "@fne/ui";
import { DEFAULT_JERSEY, JERSEYS } from "../../../common/constants.ts";
import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import { ColorPicker } from "../../components/ColorPicker/index.tsx";
import { JerseyNumber } from "../../components/JerseyNumber.tsx";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";

type Toggles = {
	colors: { enabled: boolean; toggle: () => void };
	jersey: { enabled: boolean; toggle: () => void };
};

type Team = {
	colors: [string, string, string];
	jersey?: string;
	name: string;
	region: string;
};

const SAMPLE_NUMBER = "35";
const SAMPLE_START = 2002;
const SAMPLE_END = 2004;
const COLOR_SLOTS = [0, 1, 2] as const;

const Preview = ({
	face,
	t,
	onHide,
}: {
	face: FaceConfig;
	t: Team;
	onHide: () => void;
}) => (
	<Cluster>
		<Avatar kind="player" frame="lg" colors={t.colors} face={face} />
		<JerseyNumber
			number={SAMPLE_NUMBER}
			start={SAMPLE_START}
			end={SAMPLE_END}
			t={{ colors: t.colors, name: t.name, region: t.region }}
		/>
		<TextButton onClick={onHide}>{copy.teamForm.hidePreview}</TextButton>
	</Cluster>
);

// The colors, the jersey style and a preview of both. Each can be switched on its own when the form edits only some fields
export const JerseyFields = ({
	t,
	toggles,
	onChange,
	bare,
}: {
	t: Team;
	toggles: Toggles | undefined;
	onChange: (field: string, value: string) => void;
	// A table cell already sits under a column title, so it needs no label of its own
	bare?: boolean;
}) => {
	const [face, setFace] = useState<FaceConfig | undefined>();

	const ensureFace = async () => {
		if (!face) {
			setFace(await toWorker("main", "generateJerseyFace", undefined));
		}
	};

	const controls = (
		<Cluster gap="xs">
			{COLOR_SLOTS.map((slot) => (
				<ColorPicker
					key={slot}
					disabled={toggles ? !toggles.colors.enabled : false}
					reason={copy.terms.unavailable.colorsOff}
					onClick={ensureFace}
					onChange={(value) => onChange(`colors${slot}`, value)}
					value={t.colors[slot]}
				/>
			))}
			<Select
				aria-label={copy.teamForm.jersey}
				disabled={toggles ? !toggles.jersey.enabled : false}
				onMouseDown={ensureFace}
				onChange={async (e) => {
					onChange("jersey", e.target.value);
					await ensureFace();
				}}
				value={t.jersey ?? DEFAULT_JERSEY}
			>
				{helpers.entries(JERSEYS).map(([jersey, name]) => (
					<option key={jersey} value={jersey}>
						{name}
					</option>
				))}
			</Select>
		</Cluster>
	);

	const preview = face ? (
		<Preview face={face} t={t} onHide={() => setFace(undefined)} />
	) : null;

	if (!toggles && bare) {
		return (
			<Stack gap="sm">
				{controls}
				{preview}
			</Stack>
		);
	}
	if (!toggles) {
		return (
			<Stack gap="sm">
				<FieldGroup label={copy.teamForm.jersey}>{controls}</FieldGroup>
				{preview}
			</Stack>
		);
	}
	return (
		<Stack gap="xs">
			<Checkbox
				label={copy.teamForm.colors}
				checked={toggles.colors.enabled}
				onChange={toggles.colors.toggle}
			/>
			<Checkbox
				label={copy.teamForm.jersey}
				checked={toggles.jersey.enabled}
				onChange={toggles.jersey.toggle}
			/>
			{controls}
			{preview}
		</Stack>
	);
};

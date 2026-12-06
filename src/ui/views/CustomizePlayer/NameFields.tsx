import {
	Cluster,
	FormField,
	FieldGroup,
	FormGrid,
	NumberField,
	Select,
	TextField,
} from "@fne/ui";
import { PLAYER } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { bindValue } from "./bindValue.ts";
import type { SectionProps } from "./formState.ts";
import { AGE, HEIGHT_INCHES, WEIGHT_POUNDS } from "./limits.ts";
import { RandomButton } from "./RandomButton.tsx";
import { TeamOptions } from "./TeamOptions.tsx";

type Team = { tid: number; text: string };

const NameField = ({ p, handleChange, updateP }: SectionProps) => (
	<FieldGroup label={copy.customizePlayer.name}>
		<Cluster>
			<TextField
				label={copy.customizePlayer.firstName}
				placeholder={copy.customizePlayer.firstName}
				value={p.firstName}
				onChange={bindValue(handleChange, "root", "firstName")}
			/>
			<TextField
				label={copy.customizePlayer.lastName}
				placeholder={copy.customizePlayer.lastName}
				value={p.lastName}
				onChange={bindValue(handleChange, "root", "lastName")}
			/>
			<RandomButton
				onRandom={async () => {
					const { firstName, lastName } = await toWorker(
						"main",
						"getRandomName",
						p.born.loc,
					);
					updateP((prev) => ({ ...prev, firstName, lastName }));
				}}
			/>
		</Cluster>
	</FieldGroup>
);

const TeamField = ({
	p,
	godMode,
	handleChange,
	teams,
}: SectionProps & { teams: Team[] }) => (
	<FormField label={copy.terms.team.label}>
		<Select
			onChange={handleChange.bind(null, "root", "tid")}
			value={p.tid}
			disabled={!godMode}
		>
			<option value={PLAYER.RETIRED}>{copy.customizePlayer.retired}</option>
			<option value={PLAYER.UNDRAFTED}>
				{copy.customizePlayer.draftProspect}
			</option>
			<option value={PLAYER.FREE_AGENT}>
				{copy.customizePlayer.freeAgent}
			</option>
			<TeamOptions teams={teams} />
		</Select>
	</FormField>
);

const BodyFields = ({ p, godMode, handleChange }: SectionProps) => (
	<FormGrid columns={3}>
		<FormField label={copy.terms.age.label}>
			<NumberField
				label={copy.terms.age.label}
				value={String(p.age)}
				onChange={bindValue(handleChange, "root", "age")}
				disabled={!godMode}
				{...AGE}
			/>
		</FormField>
		<FormField
			label={copy.customizePlayer.height}
			tip={copy.customizePlayer.heightTip}
		>
			<NumberField
				label={copy.customizePlayer.height}
				value={String(p.hgt)}
				onChange={bindValue(handleChange, "root", "hgt")}
				{...HEIGHT_INCHES}
			/>
		</FormField>
		<FormField
			label={copy.customizePlayer.weight}
			tip={copy.customizePlayer.weightTip}
		>
			<NumberField
				label={copy.customizePlayer.weight}
				value={String(p.weight)}
				onChange={bindValue(handleChange, "root", "weight")}
				{...WEIGHT_POUNDS}
			/>
		</FormField>
	</FormGrid>
);

export const NameFields = (props: SectionProps & { teams: Team[] }) => (
	<>
		<FormGrid columns={2}>
			<NameField {...props} />
			<TeamField {...props} />
		</FormGrid>
		<BodyFields {...props} />
	</>
);

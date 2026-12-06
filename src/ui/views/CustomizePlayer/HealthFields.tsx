import {
	Button,
	Cluster,
	FormField,
	FieldGroup,
	FormGrid,
	NumberField,
	Select,
	TextField,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { bindValue } from "./bindValue.ts";
import type { SectionProps } from "./formState.ts";
import { GAMES_OUT } from "./limits.ts";

const NO_PLACEHOLDER = "";

const YearOfDeathField = ({ p, godMode, handleChange }: SectionProps) => (
	<FormField label={copy.customizePlayer.yearOfDeath}>
		<TextField
			disabled={!godMode}
			label={copy.customizePlayer.yearOfDeath}
			placeholder={NO_PLACEHOLDER}
			value={String(p.diedYear ?? "")}
			onChange={bindValue(handleChange, "root", "diedYear")}
		/>
	</FormField>
);

const HallOfFameField = ({ p, godMode, handleChange }: SectionProps) => (
	<FormField label={copy.customizePlayer.hallOfFame}>
		<Select
			onChange={handleChange.bind(null, "root", "hof")}
			value={p.hof ? "yes" : "no"}
			disabled={!godMode}
		>
			<option value="yes">{copy.customizePlayer.yes}</option>
			<option value="no">{copy.customizePlayer.no}</option>
		</Select>
	</FormField>
);

const InjuryButton = ({ p, godMode, updateP }: SectionProps) => {
	if (p.injury.type !== "Healthy" || p.injury.gamesRemaining !== 0) {
		return (
			<Button
				onClick={() => {
					updateP((prev) => ({
						...prev,
						injury: {
							type: "Healthy",
							gamesRemaining: 0,
						},
					}));
				}}
				disabled={!godMode}
				reason={copy.terms.unavailable.godMode}
			>
				{copy.customizePlayer.heal}
			</Button>
		);
	}

	return (
		<Button
			onClick={async () => {
				const injury = await toWorker("main", "getRandomInjury", undefined);
				if (injury.gamesRemaining === 0) {
					injury.gamesRemaining = 1;
				}

				updateP((prev) => ({ ...prev, injury }));
			}}
			disabled={!godMode}
			reason={copy.terms.unavailable.godMode}
		>
			{copy.customizePlayer.injure}
		</Button>
	);
};

const InjuryField = (props: SectionProps) => {
	const { p, godMode, handleChange } = props;
	return (
		<FieldGroup label={copy.customizePlayer.injuryAndGames}>
			<Cluster>
				<TextField
					disabled={!godMode}
					label={copy.customizePlayer.injury}
					placeholder={copy.customizePlayer.injury}
					value={p.injury.type}
					onChange={bindValue(handleChange, "injury", "type")}
				/>
				<NumberField
					label={copy.customizePlayer.gamesOut}
					suffix={copy.customizePlayer.gamesOut}
					value={String(p.injury.gamesRemaining)}
					onChange={bindValue(handleChange, "injury", "gamesRemaining")}
					disabled={!godMode}
					{...GAMES_OUT}
				/>
				<InjuryButton {...props} />
			</Cluster>
		</FieldGroup>
	);
};

export const HealthFields = (props: SectionProps) => (
	<>
		<FormGrid columns={2}>
			<HallOfFameField {...props} />
			<YearOfDeathField {...props} />
		</FormGrid>
		<InjuryField {...props} />
	</>
);

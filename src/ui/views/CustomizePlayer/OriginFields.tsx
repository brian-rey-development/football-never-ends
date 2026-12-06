import { Cluster, FieldGroup, FormGrid, TextField } from "@fne/ui";
import { copy } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { bindValue } from "./bindValue.ts";
import type { SectionProps } from "./formState.ts";
import { LockableText } from "./LockableText.tsx";
import { RandomButton } from "./RandomButton.tsx";

const NO_PLACEHOLDER = "";

const CountryField = ({ p, godMode, handleChange, updateP }: SectionProps) => (
	<FieldGroup label={copy.customizePlayer.country}>
		<Cluster>
			<LockableText
				locked={!godMode}
				label={copy.customizePlayer.country}
				placeholder={NO_PLACEHOLDER}
				value={p.born.loc}
				onChange={bindValue(handleChange, "born", "loc")}
			/>
			<RandomButton
				disabled={!godMode}
				onRandom={async () => {
					const country = await toWorker("main", "getRandomCountry", undefined);
					updateP((prev) => ({
						...prev,
						born: { ...prev.born, loc: country },
					}));
				}}
			/>
		</Cluster>
	</FieldGroup>
);

const CollegeField = ({ p, handleChange, updateP }: SectionProps) => (
	<FieldGroup label={copy.customizePlayer.college}>
		<Cluster>
			<TextField
				label={copy.customizePlayer.college}
				placeholder={NO_PLACEHOLDER}
				value={p.college}
				onChange={bindValue(handleChange, "root", "college")}
			/>
			<RandomButton
				onRandom={async () => {
					const college = await toWorker("main", "getRandomCollege", undefined);
					updateP((prev) => ({ ...prev, college }));
				}}
			/>
		</Cluster>
	</FieldGroup>
);

export const OriginFields = (props: SectionProps) => (
	<FormGrid columns={2}>
		<CountryField {...props} />
		<CollegeField {...props} />
	</FormGrid>
);

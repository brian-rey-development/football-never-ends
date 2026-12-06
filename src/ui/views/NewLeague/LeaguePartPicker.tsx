import {
	CheckboxGroup,
	Cluster,
	FieldGroup,
	Stack,
	Text,
	TextButton,
} from "@fne/ui";
import type { LabeledFileStoreName } from "../../../common/storeDefs.ts";
import { copy } from "../../copy.ts";

// A file store that is not listed here fails to compile, so a new store cannot reach the picker without a name
const leagueParts: Record<
	LabeledFileStoreName | "startingSeason" | "releasedPlayers",
	string
> = copy.leagueParts;

const leaguePartDescriptions: Record<string, string> = leagueParts;

const sortedKeys = (allKeys: string[]) => {
	const known = Object.keys(leaguePartDescriptions).filter((key) =>
		allKeys.includes(key),
	);
	return [...known, ...allKeys.filter((key) => !known.includes(key))];
};

const LeaguePartPicker = ({
	allKeys,
	keptKeys,
	setKeptKeys,
}: {
	allKeys: string[];
	keptKeys: string[];
	setKeptKeys: (keys: string[]) => void;
}) => {
	if (allKeys.length === 0) {
		return null;
	}

	return (
		<FieldGroup label={copy.leaguePartPicker.useFrom}>
			<Stack gap="sm">
				<CheckboxGroup
					label={copy.leaguePartPicker.useFrom}
					options={sortedKeys(allKeys).map((key) => ({
						id: key,
						label: leaguePartDescriptions[key] ?? key,
					}))}
					value={keptKeys}
					onChange={setKeptKeys}
				/>
				<Cluster gap="md">
					<TextButton onClick={() => setKeptKeys([...allKeys])}>
						{copy.leaguePartPicker.all}
					</TextButton>
					<TextButton onClick={() => setKeptKeys([])}>
						{copy.leaguePartPicker.none}
					</TextButton>
				</Cluster>
				<Text tone="alert" as="p">
					{copy.leaguePartPicker.warning}
				</Text>
			</Stack>
		</FieldGroup>
	);
};

export default LeaguePartPicker;

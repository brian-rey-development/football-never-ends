import { CheckboxGroup } from "@fne/ui";
import type { Dispatch, SetStateAction } from "react";
import { copy } from "../../copy.ts";
import { COLUMN_GROUPS } from "./choices.ts";

const OPTIONS = COLUMN_GROUPS.map(({ key, label }) => ({ id: key, label }));

export const ShowStatTypes = ({
	showStatTypes,
	setShowStatTypes,
}: {
	showStatTypes: string[];
	setShowStatTypes: Dispatch<SetStateAction<string[]>>;
}) => (
	<CheckboxGroup
		label={copy.advancedPlayerSearch.additionalColumns}
		options={OPTIONS}
		value={showStatTypes}
		onChange={setShowStatTypes}
	/>
);

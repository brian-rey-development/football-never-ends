import { useState } from "react";
import { copy, fill } from "../../copy.ts";
import {
	confirmConsequence,
	leagueName,
} from "../../util/confirmConsequence.tsx";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";

export const CHOICES = [
	"boxScores",
	"teamStats",
	"teamHistory",
	"retiredPlayersUnnotable",
	"retiredPlayers",
	"playerStatsUnnotable",
	"playerStats",
	"events",
] as const;

export type Choice = (typeof CHOICES)[number];

type Checked = Record<Choice, boolean>;

const everything = (value: boolean): Checked => ({
	boxScores: value,
	teamStats: value,
	teamHistory: value,
	retiredPlayersUnnotable: value,
	retiredPlayers: value,
	playerStatsUnnotable: value,
	playerStats: value,
	events: value,
});

// Which kinds of old data to delete, all chosen at first, and the deletion itself
export const useDeleteOldDataState = () => {
	const [checked, setChecked] = useState(everything(true));
	const { busy: deleting, run } = useAction();

	const chosen = CHOICES.filter((choice) => checked[choice]);

	const confirmed = () =>
		confirmConsequence({
			title: fill(copy.deleteOldData.confirm.title, { league: leagueName() }),
			consequences: [
				fill(copy.deleteOldData.confirm.deletes, {
					kinds: chosen
						.map((choice) => copy.deleteOldData.choices[choice].toLowerCase())
						.join(", "),
				}),
				...copy.deleteOldData.confirm.lines,
			],
			confirmLabel: copy.deleteOldData.submit,
		});

	const submit = async () => {
		if (!(await confirmed())) {
			return;
		}
		await run(async () => {
			await toWorker("main", "deleteOldData", checked);
			showNotification({
				type: "success",
				text: copy.deleteOldData.deleted,
			});
		});
	};

	return {
		checked,
		deleting,
		anyChosen: chosen.length > 0,
		toggle: (key: Choice, value: boolean) =>
			setChecked((prev) => ({ ...prev, [key]: value })),
		setAll: (value: boolean) => setChecked(everything(value)),
		submit,
	};
};

export type DeleteOldDataState = ReturnType<typeof useDeleteOldDataState>;

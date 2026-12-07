import { useState } from "react";
import { copy } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";

const CHOICES = [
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
	const [confirming, setConfirming] = useState(false);
	const { busy: deleting, run } = useAction();

	const submit = async () => {
		await run(async () => {
			await toWorker("main", "deleteOldData", checked);
			showNotification({
				type: "success",
				text: copy.deleteOldData.deleted,
			});
		});
		setConfirming(false);
	};

	return {
		checked,
		picked: CHOICES.filter((choice) => checked[choice]),
		confirming,
		setConfirming,
		deleting,
		toggle: (key: Choice, value: boolean) =>
			setChecked((prev) => ({ ...prev, [key]: value })),
		setAll: (value: boolean) => setChecked(everything(value)),
		submit,
	};
};

export type DeleteOldDataState = ReturnType<typeof useDeleteOldDataState>;

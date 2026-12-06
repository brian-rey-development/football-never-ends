import { copy, fill } from "../../copy.ts";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { Text } from "@fne/ui";
import { money } from "../../components/domain/money.ts";

export type Releasable = {
	pid: number;
	name: string;
	exp: number;
	justDrafted: boolean;

	// Football only, in thousands. Without them the notice says the contract is owed through exp.
	deadMoney?: number;
	capSavings?: number;
};

const OwedLines = ({ deadMoney, capSavings, exp }: Releasable) => {
	if (deadMoney === undefined || capSavings === undefined) {
		return <Text tone="worse">{fill(copy.roster.actions.owed, { exp })}</Text>;
	}
	return (
		<>
			{deadMoney > 0 ? (
				<Text tone="worse">
					{fill(copy.roster.actions.deadMoney, { amount: money(deadMoney) })}
				</Text>
			) : (
				<Text tone="better">{copy.roster.actions.nothingOwed}</Text>
			)}
			{capSavings > 0 ? (
				<>
					<br />
					<Text tone="better">
						{fill(copy.roster.actions.capSavings, {
							amount: money(capSavings),
						})}
					</Text>
				</>
			) : null}
		</>
	);
};

// Releasing is undoable for as long as the notification stays open, so no confirmation step is needed
export const releasePlayer = async (player: Releasable) => {
	const { pid, name, justDrafted } = player;
	const response = await toWorker("main", "releasePlayer", { pids: [pid] });
	if (typeof response === "string") {
		showNotification({ type: "error", text: response });
		return;
	}
	if (typeof response === "number") {
		showUndoNotification({
			actionName: "release",
			undoKey: response,
			title: (
				<>
					{fill(copy.roster.actions.released, { name })}
					<br />
					{justDrafted ? (
						<Text tone="better">{copy.roster.actions.rookieContract}</Text>
					) : (
						<OwedLines {...player} />
					)}
				</>
			),
		});
	}
};

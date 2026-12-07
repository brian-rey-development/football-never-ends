import { copy, fill } from "../../copy.ts";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import { showNotification } from "../../util/showNotification.ts";
import { confirm } from "../../util/confirm.tsx";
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

const consequence = ({
	justDrafted,
	deadMoney,
	capSavings,
	exp,
}: Releasable) => {
	if (justDrafted) {
		return copy.roster.actions.rookieContract;
	}
	if (deadMoney === undefined || capSavings === undefined) {
		return fill(copy.roster.actions.releaseOwed, { exp });
	}
	return [
		deadMoney > 0
			? fill(copy.roster.actions.deadMoney, { amount: money(deadMoney) })
			: copy.roster.actions.nothingOwed,
		capSavings > 0
			? fill(copy.roster.actions.capSavings, { amount: money(capSavings) })
			: undefined,
	]
		.filter((line) => line !== undefined)
		.join(". ");
};

// The dead money stays on the books even after an undo window closes, so the GM reads the consequence and names the player before the release happens
export const releasePlayer = async (player: Releasable) => {
	const { pid, name, justDrafted } = player;
	const proceed = await confirm(
		`${fill(copy.roster.actions.releaseTitle, { name })} ${consequence(player)}`,
		{ okText: copy.roster.actions.releaseConfirm },
	);
	if (!proceed) {
		return;
	}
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

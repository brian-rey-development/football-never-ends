import { copy, fill } from "../../copy.ts";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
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
		return (
			<span className="text-danger">
				{fill(copy.roster.actions.owed, { exp })}
			</span>
		);
	}
	return (
		<>
			{deadMoney > 0 ? (
				<span className="text-danger">
					{fill(copy.roster.actions.deadMoney, { amount: money(deadMoney) })}
				</span>
			) : (
				<span className="text-success">{copy.roster.actions.nothingOwed}</span>
			)}
			{capSavings > 0 ? (
				<>
					<br />
					<span className="text-success">
						{fill(copy.roster.actions.capSavings, {
							amount: money(capSavings),
						})}
					</span>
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
						<span className="text-success">
							{copy.roster.actions.rookieContract}
						</span>
					) : (
						<OwedLines {...player} />
					)}
				</>
			),
		});
	}
};

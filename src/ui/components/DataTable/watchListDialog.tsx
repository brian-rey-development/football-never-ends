import { confirmable, createConfirmation } from "react-confirm";
import { range } from "../../../common/utils.ts";
import { Flag } from "../WatchBlock.tsx";
import { Dialog } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

const Confirm = confirmable<
	{
		numPlayers: number;
		numWatchColors: number;
	},
	number | null
>(({ show, proceed, numPlayers, numWatchColors }) => {
	const cancel = () => proceed(null);

	return (
		<Dialog
			open={show}
			onClose={cancel}
			size="sm"
			label={copy.dialogLabels.watchList}
			footer={
				<button className="btn btn-secondary" onClick={cancel}>
					{copy.buttons.cancel}
				</button>
			}
		>
			<h3>
				{numPlayers === 1
					? copy.watchListDialog.question
					: fill(copy.watchListDialog.questionMany, { count: numPlayers })}
			</h3>
			<div className="d-flex flex-wrap gap-2">
				{range(numWatchColors + 1).map((watch) => {
					return (
						<button
							key={watch}
							className="btn btn-light"
							onClick={() => {
								proceed(watch);
							}}
						>
							{watch === 0 ? copy.watchListDialog.clear : watch}{" "}
							<Flag watch={watch} />
						</button>
					);
				})}
			</div>
		</Dialog>
	);
});

const confirmFunction = createConfirmation(Confirm);

export const watchListDialog = (arg: {
	numPlayers: number;
	numWatchColors: number;
}) => {
	return confirmFunction(arg);
};

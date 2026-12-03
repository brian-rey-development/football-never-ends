import { copy } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";

export const RandomizeContracts = ({ godMode }: { godMode: boolean }) => {
	const { busy, run } = useAction();

	return (
		<>
			<h2>{copy.dangerZone.randomizeContracts.title}</h2>

			<p>{copy.dangerZone.randomizeContracts.desc}</p>

			<button
				type="button"
				className="btn btn-god-mode"
				disabled={busy || !godMode}
				onClick={() =>
					run(async () => {
						await toWorker("main", "randomizeContracts", undefined);

						showNotification({
							text: copy.dangerZone.randomizeContracts.done,
							type: "info",
						});
					})
				}
			>
				{copy.dangerZone.randomizeContracts.title}
			</button>
		</>
	);
};

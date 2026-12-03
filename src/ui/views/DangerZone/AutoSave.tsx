import { useState } from "react";
import { copy } from "../../copy.ts";
import { useAction } from "../../util/useAction.ts";
import { toWorker } from "../../util/toWorker.ts";

const AutoSave = ({
	autoSave,
	godMode,
}: {
	autoSave: boolean;
	godMode: boolean;
}) => {
	const { busy: processing, run } = useAction();
	const [autoSaveTemp, setAutoSaveTemp] = useState(autoSave);

	const disabled = processing || !godMode;

	return (
		<>
			<p>
				{copy.dangerZone.autoSave.status}{" "}
				{autoSaveTemp ? (
					<span className="text-success">
						{copy.dangerZone.autoSave.enabled}
					</span>
				) : (
					<span className="text-danger">
						{copy.dangerZone.autoSave.disabled}
					</span>
				)}
			</p>

			{autoSaveTemp ? (
				<button
					className="btn btn-light-bordered"
					disabled={disabled}
					onClick={() =>
						run(async () => {
							await toWorker("main", "setAutoSave", false);
							setAutoSaveTemp(false);
						})
					}
				>
					{copy.dangerZone.autoSave.disable}
				</button>
			) : (
				<>
					<button
						className="btn btn-success"
						disabled={disabled}
						onClick={() =>
							run(async () => {
								await toWorker("main", "setAutoSave", true);
								setAutoSaveTemp(true);
							})
						}
					>
						{copy.dangerZone.autoSave.saveAndEnable}
					</button>
					<div className="mt-3">
						<button
							className="btn btn-danger"
							disabled={disabled}
							onClick={() =>
								run(async () => {
									await toWorker("main", "discardUnsavedProgress", undefined);
									await toWorker("main", "setAutoSave", false);
									setAutoSaveTemp(false);
								})
							}
						>
							{copy.dangerZone.autoSave.discard}
						</button>
					</div>
				</>
			)}
		</>
	);
};

export default AutoSave;

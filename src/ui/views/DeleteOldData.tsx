import { toolPage } from "../components/ToolFrame.tsx";
import { copy } from "../copy.ts";
import { richInline } from "../util/richText.tsx";
import { useState, type SubmitEvent, type ChangeEvent } from "react";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import { showNotification } from "../util/showNotification.ts";
import { toWorker } from "../util/toWorker.ts";
import { useAction } from "../util/useAction.ts";
import { ActionButton } from "../components/ActionButton.tsx";

const DeleteOldData = () => {
	const [state, setState] = useState({
		boxScores: true,
		events: true,
		teamStats: true,
		teamHistory: true,
		retiredPlayersUnnotable: true,
		retiredPlayers: true,
		playerStatsUnnotable: true,
		playerStats: true,
	});
	const { busy: deleting, run } = useAction();

	const handleChange =
		(name: keyof typeof state) => (event: ChangeEvent<HTMLInputElement>) => {
			setState({
				...state,
				[name]: event.target.checked,
			});
		};

	const handleSubmit = async (event: SubmitEvent) => {
		event.preventDefault();
		await run(async () => {
			await toWorker("main", "deleteOldData", state);

			showNotification({
				type: "success",
				text: copy.deleteOldData.deleted,
			});
		});
	};

	useTitleBar({
		hideBar: true,
		title: copy.deleteOldData.title,
	});

	return (
		<div style={{ maxWidth: 600 }}>
			<p>{copy.deleteOldData.intro}</p>

			<div className="d-flex gap-2 mb-3">
				<button
					className="btn btn-secondary"
					onClick={() => {
						const newState = {
							...state,
						};
						for (const key of helpers.keys(newState)) {
							newState[key] = true;
						}
						setState(newState);
					}}
				>
					{copy.deleteOldData.selectAll}
				</button>
				<button
					className="btn btn-secondary"
					onClick={() => {
						const newState = {
							...state,
						};
						for (const key of helpers.keys(newState)) {
							newState[key] = false;
						}
						setState(newState);
					}}
				>
					{copy.deleteOldData.clear}
				</button>
			</div>

			<form onSubmit={handleSubmit}>
				<div className="form-check">
					<label className="form-check-label">
						<input
							className="form-check-input"
							onChange={handleChange("boxScores")}
							type="checkbox"
							checked={state.boxScores}
						/>
						{richInline(copy.deleteOldData.boxScores, {
							link: (
								<a href={helpers.leagueUrl(["settings"])}>
									{copy.deleteOldData.boxScoresLink}
								</a>
							),
						})}
					</label>
				</div>
				<div className="form-check">
					<label className="form-check-label">
						<input
							className="form-check-input"
							onChange={handleChange("teamStats")}
							type="checkbox"
							checked={state.teamStats}
						/>
						{copy.deleteOldData.teamStats}
					</label>
				</div>
				<div className="form-check">
					<label className="form-check-label">
						<input
							className="form-check-input"
							onChange={handleChange("teamHistory")}
							type="checkbox"
							checked={state.teamHistory}
						/>
						{copy.deleteOldData.teamHistory}
					</label>
				</div>
				<div className="form-check">
					<label className="form-check-label">
						<input
							className="form-check-input"
							onChange={handleChange("retiredPlayersUnnotable")}
							type="checkbox"
							checked={state.retiredPlayersUnnotable}
						/>
						{copy.deleteOldData.retiredPlayersUnnotable}
						<br />
						<i>{copy.deleteOldData.keepNotable}</i>
					</label>
				</div>
				<div className="form-check">
					<label className="form-check-label">
						<input
							className="form-check-input"
							onChange={handleChange("retiredPlayers")}
							type="checkbox"
							checked={state.retiredPlayers}
						/>
						{copy.deleteOldData.retiredPlayers}
					</label>
				</div>
				<div className="form-check">
					<label className="form-check-label">
						<input
							className="form-check-input"
							onChange={handleChange("playerStatsUnnotable")}
							type="checkbox"
							checked={state.playerStatsUnnotable}
						/>
						{copy.deleteOldData.playerStatsUnnotable}
						<br />
						<i>{copy.deleteOldData.keepNotable}</i>
					</label>
				</div>
				<div className="form-check">
					<label className="form-check-label">
						<input
							className="form-check-input"
							onChange={handleChange("playerStats")}
							type="checkbox"
							checked={state.playerStats}
						/>
						{copy.deleteOldData.playerStats}
					</label>
				</div>
				<div className="form-check">
					<label className="form-check-label">
						<input
							className="form-check-input"
							onChange={handleChange("events")}
							type="checkbox"
							checked={state.events}
						/>
						{copy.deleteOldData.events}
					</label>
				</div>

				<p className="alert alert-danger mt-3">
					{richInline(copy.deleteOldData.warning)}
				</p>

				<ActionButton
					processing={deleting}
					processingText={copy.deleteOldData.deleting}
					type="submit"
					variant="danger"
				>
					{copy.deleteOldData.submit}
				</ActionButton>
			</form>
		</div>
	);
};

export default toolPage(DeleteOldData, {
	context: "Tools",
	title: copy.deleteOldData.title,
	details: [copy.deleteOldData.details],
});

import { copy, fill } from "../../copy.ts";
import { gameSimSettingsText } from "./gameSimSettingsText.ts";
import type { ExhibitionState } from "./useExhibitionState.ts";

const GAME_ATTRIBUTES_SELECT_WIDTH = 200;

const PastSettingsWarning = ({
	gameAttributesInfo,
	teams,
	leagues,
}: Pick<ExhibitionState, "gameAttributesInfo" | "teams" | "leagues">) => {
	if (gameAttributesInfo.type !== "t0" && gameAttributesInfo.type !== "t1") {
		return null;
	}

	const entry = teams[gameAttributesInfo.type === "t0" ? 0 : 1];
	const league = entry?.league;
	if (!league) {
		return null;
	}

	const league2 = leagues?.find((league2) => league2.lid === league.lid);
	if (!league2 || entry.t.season === league.seasonEnd) {
		return null;
	}

	return (
		<div className="text-danger mb-2">
			{fill(copy.exhibition.pastSettingsWarning, {
				league: league2.name,
			})}
		</div>
	);
};

const SettingsOptions = ({
	teams,
	leagues,
	gameAttributesInfo,
}: Pick<ExhibitionState, "teams" | "leagues" | "gameAttributesInfo">) => (
	<>
		<option value="t1">{gameSimSettingsText(teams[1], leagues)}</option>
		{!teams[0] || teams[0].t.season !== teams[1]?.t.season ? (
			<option value="t0">{gameSimSettingsText(teams[0], leagues)}</option>
		) : null}
		<option value="default">{copy.exhibition.default}</option>
		{gameAttributesInfo.type === "custom" ? (
			<option value="custom">{copy.exhibition.custom}</option>
		) : null}
	</>
);

export const GameAttributesPicker = (state: ExhibitionState) => {
	const { gameAttributesInfo, simmingGame, loadingTeams } = state;

	return (
		<>
			<div className="mb-2" style={{ width: GAME_ATTRIBUTES_SELECT_WIDTH }}>
				<label htmlFor="gameAttributesSelect" className="form-label h2">
					{copy.exhibition.gameSimSettings}
				</label>
				<div className="input-group">
					<select
						id="gameAttributesSelect"
						className="form-select"
						value={gameAttributesInfo.type}
						onChange={(event) => {
							const type = event.target.value;

							if (type === "t0" || type === "t1" || type === "default") {
								state.setGameAttributesInfo({ type });
							} else {
								throw new Error("Should never happen");
							}
						}}
						disabled={simmingGame || loadingTeams}
					>
						<SettingsOptions {...state} />
					</select>
					<button
						className="btn btn-light-bordered"
						type="button"
						disabled={simmingGame || loadingTeams}
						onClick={() => {
							const custom = state.currentGameAttributes();
							state.setGameAttributesInfo({
								type: "custom",
								custom,
							});
							state.setShowCustomizeModal(true);
						}}
					>
						{copy.exhibition.customize}
					</button>
				</div>
			</div>
			<PastSettingsWarning {...state} />
		</>
	);
};

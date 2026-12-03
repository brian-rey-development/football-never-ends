import { useState } from "react";
import { confirmable, createConfirmation } from "react-confirm";
import { PHASE, PHASE_TEXT } from "../../common/constants.ts";
import { helpers } from "./helpers.ts";
import { selectOnMount } from "./refCallbacks.ts";
import { Dialog } from "@fne/ui";
import { copy } from "../copy.ts";

const Confirm = confirmable<
	{
		currentSeason: number;
		forceHistoricalRosters: boolean;
		repeatSeason: "players" | "playersAndRosters" | undefined;
	},
	{
		season: string;
		phase: string;
	} | null
>(({ show, proceed, currentSeason, forceHistoricalRosters, repeatSeason }) => {
	const [phase, setPhase] = useState(String(PHASE.PRESEASON));
	const [season, setSeason] = useState(String(currentSeason + 1));

	const cancel = () => proceed(null);
	const ok = () => proceed({ season, phase });

	const phases: {
		phase: string;
		text: string;
	}[] = [];
	for (const [phase, text] of Object.entries(PHASE_TEXT)) {
		const phaseInt = Number.parseInt(phase);
		if (phaseInt < 0) {
			continue;
		}

		if (
			(repeatSeason === "playersAndRosters" || forceHistoricalRosters) &&
			phaseInt >= PHASE.DRAFT
		) {
			continue;
		}

		if (
			repeatSeason === "players" &&
			(phaseInt === PHASE.DRAFT || phaseInt === PHASE.AFTER_DRAFT)
		) {
			continue;
		}

		if (phaseInt === PHASE.AFTER_TRADE_DEADLINE) {
			continue;
		}

		phases.push({
			phase,
			text: helpers.upperCaseFirstLetter(text),
		});
	}

	return (
		<Dialog
			open={show}
			onClose={cancel}
			size="sm"
			label={copy.dialogLabels.autoPlay}
			footer={
				<>
					<button className="btn btn-secondary" onClick={cancel}>
						{copy.buttons.cancel}
					</button>
					<button className="btn btn-primary" onClick={ok}>
						{copy.autoPlay.simulate}
					</button>
				</>
			}
		>
			{copy.autoPlay.prompt}
			<form
				className="mt-3"
				onSubmit={(event) => {
					event.preventDefault();
					ok();
				}}
			>
				<div className="row gx-2">
					<div className="col">
						<input
							ref={selectOnMount}
							type="number"
							className="form-control"
							placeholder={copy.terms.season.label}
							onChange={(event) => {
								setSeason(event.target.value);
							}}
							value={season}
							inputMode="numeric"
						/>
					</div>
					<div className="col">
						<select
							className="form-select"
							onChange={(event) => {
								setPhase(event.target.value);
							}}
							value={phase}
						>
							{phases.map(({ phase, text }) => (
								<option key={phase} value={phase}>
									{text}
								</option>
							))}
						</select>
					</div>
				</div>
			</form>
		</Dialog>
	);
});

const confirmFunction = createConfirmation(Confirm);

export const autoPlayDialog = (
	currentSeason: number,
	forceHistoricalRosters: boolean,
	repeatSeason: "players" | "playersAndRosters" | undefined,
) => {
	return confirmFunction({
		currentSeason,
		forceHistoricalRosters,
		repeatSeason,
	});
};

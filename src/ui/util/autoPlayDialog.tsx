import { useState } from "react";
import { confirmable, createConfirmation } from "react-confirm";
import { PHASE, PHASE_TEXT } from "../../common/constants.ts";
import { helpers } from "./helpers.ts";
import { Button, Dialog, FormGrid, Select, Stack, TextInput } from "@fne/ui";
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
					<Button onClick={cancel}>{copy.buttons.cancel}</Button>
					<Button variant="primary" onClick={ok}>
						{copy.autoPlay.simulate}
					</Button>
				</>
			}
		>
			<Stack>
				{copy.autoPlay.prompt}
				<form
					onSubmit={(event) => {
						event.preventDefault();
						ok();
					}}
				>
					<FormGrid>
						<TextInput
							label={copy.terms.season.label}
							placeholder={copy.terms.season.label}
							onFocus={(event) => event.currentTarget.select()}
							onChange={(event) => {
								setSeason(event.target.value);
							}}
							value={season}
							inputMode="numeric"
						/>
						<Select
							aria-label={copy.terms.phase.label}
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
						</Select>
					</FormGrid>
				</form>
			</Stack>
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

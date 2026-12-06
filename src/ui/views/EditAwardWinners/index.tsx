import { useId } from "react";
import type { View } from "@fne/contract";
import { Button, Grid, Page, PageHeader } from "@fne/ui";
import { groupByUnique } from "../../../common/utils.ts";
import { isCurrentSeasonComplete } from "../../../common/seasons.ts";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { copy } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { getAwardKey } from "../AwardRaces/awards.ts";
import { AwardPanel } from "./AwardPanel.tsx";
import { refOf } from "./model.ts";
import { useAwardEdits } from "./useAwardEdits.ts";

const COPY = copy.editAwardWinners;

type Edited = ReturnType<typeof useAwardEdits>["edited"];

// Awards exist only for finished seasons, so the season in progress is not offered until the playoffs end
const useSeasonRange = () => {
	const { season, phase, nextPhase, startingSeason } = useLocal([
		"season",
		"phase",
		"nextPhase",
		"startingSeason",
	]);
	const complete = isCurrentSeasonComplete({ season, phase, nextPhase });
	return { first: startingSeason, last: complete ? season : season - 1 };
};

// A team award is one panel per team, such as first and second team, and any other award is one panel
const targetsOf = (edited: Edited) =>
	edited.flatMap((award) =>
		award.numTeams === undefined
			? [{ key: getAwardKey(award), target: refOf(award, undefined) }]
			: award.winner.map((_, i) => ({
					key: getAwardKey({ ...award, rank: i + 1 }),
					target: refOf(award, i),
				})),
	);

const EditAwardWinners = (view: View<"editAwardWinners">) => {
	const { season, players, abbrevsByTid, confs, divs } = view;
	const { edited, saving, add, set, save } = useAwardEdits(view);
	const range = useSeasonRange();
	const formId = useId();
	const playersByPid = groupByUnique(players, "pid");
	return (
		<Page>
			<PageHeader
				title={COPY.title}
				actions={
					<>
						<SeasonSelect
							value={season}
							range={range}
							onChange={(next) => navigateLeague(["edit_award_winners", next])}
						/>
						<Button
							type="submit"
							form={formId}
							variant="primary"
							disabled={saving}
						>
							{saving ? COPY.saving : COPY.save}
						</Button>
					</>
				}
			/>
			<form
				id={formId}
				key={season}
				onSubmit={(event) => {
					event.preventDefault();
					save();
				}}
			>
				<Grid>
					{targetsOf(edited).map(({ key, target }) => (
						<AwardPanel
							key={key}
							target={target}
							disabled={saving}
							abbrevsByTid={abbrevsByTid}
							confs={confs}
							divs={divs}
							players={players}
							playersByPid={playersByPid}
							onAdd={add}
							onSet={set}
						/>
					))}
				</Grid>
			</form>
		</Page>
	);
};

export default EditAwardWinners;

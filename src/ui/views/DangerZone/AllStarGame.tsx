import { Button, Notice, Panel, Stack } from "@fne/ui";
import { PHASE } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";

const COPY = copy.dangerZone.allStar;

const scheduleNow = async () => {
	await toWorker("main", "allStarGameNow", undefined);
	showNotification({ text: COPY.scheduled, type: "info" });
};

export const AllStarGame = ({
	godMode,
	phase,
}: {
	godMode: boolean;
	phase: number;
}) => {
	const inSeason =
		phase === PHASE.REGULAR_SEASON || phase === PHASE.AFTER_TRADE_DEADLINE;
	return (
		<Panel title={COPY.title}>
			<Stack>
				<p>{COPY.desc}</p>
				<p>{COPY.extra}</p>
				{inSeason ? null : (
					<Notice tone="warning">{copy.dangerZone.regularSeasonOnly}</Notice>
				)}
				<div>
					<Button
						disabled={!godMode || !inSeason}
						reason={
							godMode
								? copy.dangerZone.unavailable.regularSeasonOnly
								: copy.terms.unavailable.godMode
						}
						onClick={scheduleNow}
					>
						{COPY.schedule}
					</Button>
				</div>
			</Stack>
		</Panel>
	);
};

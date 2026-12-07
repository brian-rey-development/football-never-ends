import { Button, Text } from "@fne/ui";
import { PHASE } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { Block } from "./Block.tsx";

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
		<Block
			title={COPY.title}
			desc={COPY.desc}
			note={
				inSeason ? null : (
					<Text tone="sub" as="p">
						{copy.dangerZone.unavailable.regularSeasonOnly}
					</Text>
				)
			}
		>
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
		</Block>
	);
};

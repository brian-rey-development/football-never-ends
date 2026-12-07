import type { View } from "@fne/contract";
import { DecisionFlowLayout, Notice, Stack, TextLink } from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { richInline } from "../../util/richText.tsx";
import { AllStarGame } from "./AllStarGame.tsx";
import AutoSave from "./AutoSave.tsx";
import { RandomizeContracts } from "./RandomizeContracts.tsx";
import { SkipAhead } from "./SkipAhead.tsx";
import { TradeDeadline } from "./TradeDeadline.tsx";
import WorkerConsole from "./WorkerConsole.tsx";

const GodModeOnly = () => (
	<Notice tone="warning">
		{richInline(copy.dangerZone.godModeOnly, {
			link: (
				<TextLink href={helpers.leagueUrl(["god_mode"])}>
					{copy.dangerZone.godModeLink}
				</TextLink>
			),
		})}
	</Notice>
);

// Independent actions that can break a league, so each carries its own button and confirmation and the page has no single primary action
export const DangerZone = ({ autoSave }: View<"dangerZone">) => {
	const { godMode, phase } = useLocal(["godMode", "phase"]);
	return (
		<DecisionFlowLayout
			header={{
				title: copy.dangerZone.title,
				meta: copy.dangerZone.details,
			}}
		>
			<Stack gap="lg">
				{godMode ? null : <GodModeOnly />}
				<SkipAhead godMode={godMode} />
				<TradeDeadline godMode={godMode} phase={phase} />
				<AllStarGame godMode={godMode} phase={phase} />
				<RandomizeContracts godMode={godMode} />
				<AutoSave autoSave={autoSave} godMode={godMode} />
				<WorkerConsole godMode={godMode} />
			</Stack>
		</DecisionFlowLayout>
	);
};

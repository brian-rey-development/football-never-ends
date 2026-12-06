import type { View } from "@fne/contract";
import { Grid, GridColumn, Notice, Page, PageHeader, TextLink } from "@fne/ui";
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

const HALF = 6;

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

export const DangerZone = ({ autoSave }: View<"dangerZone">) => {
	const { godMode, phase } = useLocal(["godMode", "phase"]);
	return (
		<Page>
			<PageHeader
				title={copy.dangerZone.title}
				meta={copy.dangerZone.details}
			/>
			{godMode ? null : <GodModeOnly />}
			<Grid>
				<GridColumn span={HALF}>
					<SkipAhead godMode={godMode} />
					<TradeDeadline godMode={godMode} phase={phase} />
					<AllStarGame godMode={godMode} phase={phase} />
					<RandomizeContracts godMode={godMode} />
				</GridColumn>
				<GridColumn span={HALF}>
					<AutoSave autoSave={autoSave} godMode={godMode} />
					<WorkerConsole godMode={godMode} />
				</GridColumn>
			</Grid>
		</Page>
	);
};

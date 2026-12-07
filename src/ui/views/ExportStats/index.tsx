import type { View } from "@fne/contract";
import {
	Button,
	DecisionFlowLayout,
	FormField,
	FormGrid,
	Select,
	Stack,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { GROUPINGS, useExportStatsState } from "./useExportStatsState.ts";

const ALL_SEASONS = "all";

const Consequence = ({ season }: { season: string }) => (
	<Stack gap="xs">
		<Text tone={undefined} as="p">
			{fill(copy.exportStats.consequence, {
				span:
					season === ALL_SEASONS
						? copy.exportStats.spanAll
						: fill(copy.exportStats.spanOne, { season }),
			})}
		</Text>
		<Text tone="sub" as="p">
			{richInline(copy.exportStats.intro, {
				link: (
					<a href="http://www.libreoffice.org/">
						{copy.exportStats.libreOffice}
					</a>
				),
			})}
		</Text>
	</Stack>
);

const ExportStats = ({ seasons }: View<"exportStats">) => {
	const state = useExportStatsState();
	return (
		<DecisionFlowLayout
			header={{
				title: copy.exportStats.title,
				context: copy.exportStats.details,
			}}
			title={copy.exportStats.playerStats}
			actions={
				<Button
					variant="primary"
					busy={state.exporting}
					onClick={() => void state.submit()}
				>
					{state.exporting
						? copy.exportStats.exporting
						: copy.exportStats.submit}
				</Button>
			}
		>
			<Stack gap="lg">
				<FormGrid columns={2}>
					<FormField label={copy.exportStats.grouping}>
						<Select
							aria-label={copy.exportStats.grouping}
							value={state.grouping}
							onChange={(e) => state.pickGrouping(e.target.value)}
						>
							{GROUPINGS.map(({ id, label }) => (
								<option key={id} value={id}>
									{label}
								</option>
							))}
						</Select>
					</FormField>
					<FormField label={copy.exportStats.season}>
						<Select
							aria-label={copy.exportStats.season}
							value={state.season}
							onChange={(e) => state.pickSeason(e.target.value)}
						>
							{seasons.map((s) => (
								<option key={s.key} value={s.key}>
									{s.val}
								</option>
							))}
						</Select>
					</FormField>
				</FormGrid>
				<Consequence season={state.season} />
				{state.error ? (
					<Text tone="worse" as="p">
						{state.error}
					</Text>
				) : null}
			</Stack>
		</DecisionFlowLayout>
	);
};

export default ExportStats;

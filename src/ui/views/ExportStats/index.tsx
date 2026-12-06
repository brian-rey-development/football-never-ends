import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	Page,
	PageHeader,
	Panel,
	Select,
	Stack,
	Text,
} from "@fne/ui";
import { LabeledField } from "../../components/LabeledField.tsx";
import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { GROUPINGS, useExportStatsState } from "./useExportStatsState.ts";

const ExportStats = ({ seasons }: View<"exportStats">) => {
	const state = useExportStatsState();
	const submit = (
		<Button
			variant="primary"
			disabled={state.exporting}
			onClick={() => void state.submit()}
		>
			{state.exporting ? copy.exportStats.exporting : copy.exportStats.submit}
		</Button>
	);
	return (
		<Page narrow>
			<PageHeader
				title={copy.exportStats.title}
				meta={copy.exportStats.details}
			/>
			<Panel title={copy.exportStats.playerStats} actions={submit}>
				<Stack>
					<p>
						{richInline(copy.exportStats.intro, {
							link: (
								<a href="http://www.libreoffice.org/">
									{copy.exportStats.libreOffice}
								</a>
							),
						})}
					</p>
					<Cluster>
						<LabeledField label={copy.exportStats.grouping}>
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
						</LabeledField>
						<LabeledField label={copy.exportStats.season}>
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
						</LabeledField>
					</Cluster>
					{state.error ? (
						<Text tone="worse" as="p">
							{state.error}
						</Text>
					) : null}
				</Stack>
			</Panel>
		</Page>
	);
};

export default ExportStats;

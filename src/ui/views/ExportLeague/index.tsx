import type { View } from "@fne/contract";
import {
	Button,
	Checkbox,
	Cluster,
	Grid,
	Page,
	PageHeader,
	Panel,
	ProgressBar,
	Segmented,
	Stack,
	Table,
	Text,
	type Column,
} from "@fne/ui";
import { ImportExportLinks } from "../../components/ImportExportLinks.tsx";
import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { categories, type BulkType, type Category } from "./model.ts";
import {
	HAS_FILE_SYSTEM_ACCESS_API,
	useExportLeagueState,
	type ExportLeagueState,
} from "./useExportLeagueState.ts";

type StateProps = { state: ExportLeagueState };

const BULK_TYPES: BulkType[] = [
	"default",
	"none",
	"all",
	"teamsOnly",
	"leagueSettingsOnly",
];

const columnsOf = (state: ExportLeagueState): Column<Category>[] => [
	{
		key: "data",
		label: copy.exportLeague.columns.data,
		align: "left",
		cell: (category) => (
			<Checkbox
				label={category.title}
				checked={state.checked[category.name]}
				onChange={() => state.toggle(category.name)}
			/>
		),
	},
	{
		key: "includes",
		label: copy.exportLeague.columns.includes,
		align: "left",
		fill: true,
		wrap: true,
		cell: (category) => <Text tone="sub">{category.desc}</Text>,
	},
];

const Presets = ({ state }: StateProps) => (
	<Segmented
		label={copy.exportLeague.presets.label}
		items={BULK_TYPES.map((id) => ({
			id,
			label: copy.exportLeague.bulk[id],
		}))}
		value={state.bulk}
		onChange={state.pickBulk}
	/>
);

const DataPanel = ({ state }: StateProps) => (
	<Panel
		span={7}
		title={copy.exportLeague.panels.data}
		flush
		actions={<Presets state={state} />}
	>
		<Table
			columns={columnsOf(state)}
			rows={categories}
			rowKey={(category) => category.name}
		/>
	</Panel>
);

const DownloadActions = ({ state }: StateProps) => (
	<Cluster>
		{state.running ? (
			<Button onClick={state.cancel}>{copy.buttons.cancel}</Button>
		) : null}
		<Button
			variant="primary"
			disabled={state.running}
			onClick={() => void state.download()}
		>
			{copy.exportLeague.download}
		</Button>
	</Cluster>
);

const Streaming = ({ state }: StateProps) => (
	<div>
		<Checkbox
			label={copy.exportLeague.streaming}
			checked={state.streamDownload}
			onChange={state.setStreamDownload}
		/>
		<Text tone="sub" as="p">
			{HAS_FILE_SYSTEM_ACCESS_API
				? copy.exportLeague.streamingSupported
				: copy.exportLeague.streamingUnsupported}
		</Text>
	</div>
);

const showFirefoxWarning = (state: ExportLeagueState) =>
	!HAS_FILE_SYSTEM_ACCESS_API &&
	state.streamDownload &&
	navigator.userAgent.includes("Firefox");

const progressText = (state: ExportLeagueState) =>
	state.processingStore
		? fill(copy.exportLeague.processingStore, { store: state.processingStore })
		: copy.exportLeague.processing;

const Progress = ({ state }: StateProps) =>
	state.percentDone >= 0 ? (
		<Stack gap="xs">
			<ProgressBar
				label={progressText(state)}
				percent={state.percentDone}
				active
			/>
			<Text tone="sub">{progressText(state)}</Text>
		</Stack>
	) : null;

const OptionsPanel = ({ state }: StateProps) => (
	<Panel
		span={5}
		title={copy.exportLeague.options}
		actions={<DownloadActions state={state} />}
	>
		<Stack>
			<Checkbox
				label={copy.exportLeague.compress}
				checked={state.compressed}
				onChange={state.setCompressed}
			/>
			{typeof CompressionStream === "undefined" ? null : (
				<Checkbox
					label={copy.exportLeague.gzip}
					checked={state.gzip}
					onChange={state.setGzip}
				/>
			)}
			<Streaming state={state} />
			{showFirefoxWarning(state) ? (
				<Text tone="alert" as="p">
					{richInline(copy.exportLeague.firefoxWarning)}
				</Text>
			) : null}
			<Progress state={state} />
			{state.error ? (
				<Text tone="worse" as="p">
					<b>{copy.exportLeague.error}</b> {state.error}
				</Text>
			) : null}
		</Stack>
	</Panel>
);

const ExportLeague = ({ stats }: View<"exportLeague">) => {
	const state = useExportLeagueState(stats.max);
	return (
		<Page>
			<PageHeader
				title={copy.exportLeague.pageTitle}
				meta={richInline(copy.exportLeague.intro)}
				actions={<ImportExportLinks current="export_league" />}
			/>
			<Grid>
				<DataPanel state={state} />
				<OptionsPanel state={state} />
			</Grid>
		</Page>
	);
};

export default ExportLeague;

import type { View } from "@fne/contract";
import {
	Button,
	Checkbox,
	Cluster,
	DecisionFlowLayout,
	FieldGroup,
	ProgressBar,
	SectionHeading,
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
	<FieldGroup label={copy.exportLeague.presets.label}>
		<Segmented
			label={copy.exportLeague.presets.label}
			items={BULK_TYPES.map((id) => ({
				id,
				label: copy.exportLeague.bulk[id],
			}))}
			value={state.bulk}
			onChange={state.pickBulk}
		/>
	</FieldGroup>
);

const DataSection = ({ state }: StateProps) => (
	<Stack gap="sm">
		<SectionHeading>{copy.exportLeague.dataHeading}</SectionHeading>
		<Presets state={state} />
		<Table
			columns={columnsOf(state)}
			rows={categories}
			rowKey={(category) => category.name}
		/>
	</Stack>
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

const FileSection = ({ state }: StateProps) => (
	<Stack gap="sm">
		<SectionHeading>{copy.exportLeague.fileHeading}</SectionHeading>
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
	</Stack>
);

const Status = ({ state }: StateProps) => (
	<Stack gap="sm">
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
);

const DownloadActions = ({ state }: StateProps) => (
	<Cluster>
		{state.running ? (
			<Button onClick={state.cancel}>{copy.buttons.cancel}</Button>
		) : null}
		<Button
			variant="primary"
			busy={state.running}
			onClick={() => void state.download()}
		>
			{copy.exportLeague.download}
		</Button>
	</Cluster>
);

const ExportLeague = ({ stats }: View<"exportLeague">) => {
	const state = useExportLeagueState(stats.max);
	return (
		<DecisionFlowLayout
			header={{
				title: copy.exportLeague.pageTitle,
				context: copy.exportLeague.context,
				actions: <ImportExportLinks current="export_league" />,
			}}
			title={copy.exportLeague.panel}
			actions={<DownloadActions state={state} />}
		>
			<Stack gap="lg">
				<Text tone="sub" as="p">
					{copy.exportLeague.intro}
				</Text>
				<DataSection state={state} />
				<FileSection state={state} />
				<Text tone={undefined} as="p">
					{copy.exportLeague.consequence}
				</Text>
				<Status state={state} />
			</Stack>
		</DecisionFlowLayout>
	);
};

export default ExportLeague;

import {
	Button,
	Checkbox,
	DecisionFlowLayout,
	SectionHeading,
	Stack,
	Text,
} from "@fne/ui";
import { ImportExportLinks } from "../../components/ImportExportLinks.tsx";
import {
	LeagueFileUpload,
	type LeagueFileUploadOutput,
} from "../../components/LeagueFileUpload.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { richInline } from "../../util/richText.tsx";
import { cloneButton, importColumns, type Listed } from "./columns.tsx";
import { destinationsOf, nameOf, rowsFromFile } from "./model.ts";
import {
	useImportPlayersState,
	type ImportPlayersState,
} from "./useImportPlayersState.ts";

type StateProps = { state: ImportPlayersState };

const NeedsGodMode = () => (
	<Text tone={undefined} as="p">
		{richInline(copy.importPlayers.godModeOnly, {
			link: (
				<a href={helpers.leagueUrl(["god_mode"])}>
					{copy.importPlayers.godModeLink}
				</a>
			),
		})}
	</Text>
);

const FileSection = ({ state }: StateProps) => {
	const { teamInfoCache, season, phase } = useLocal([
		"teamInfoCache",
		"season",
		"phase",
	]);
	const onDone = (output: Error | LeagueFileUploadOutput) => {
		if (output instanceof Error) {
			state.stopLoading();
			return;
		}
		state.load(
			rowsFromFile(output.basicInfo, {
				teamInfoCache,
				currentSeason: season,
				phase,
			}),
		);
	};
	return (
		<Stack gap="sm">
			<SectionHeading>{copy.importPlayers.headings.file}</SectionHeading>
			<Text tone="sub" as="p">
				{copy.importPlayers.intro}
			</Text>
			<LeagueFileUpload
				disabled={state.busy}
				includePlayersInBasicInfo
				onLoading={state.startLoading}
				onDone={onDone}
			/>
		</Stack>
	);
};

const useCurrency = () => {
	const { currencyFormat } = useLocal(["currencyFormat"]);
	return {
		prefix: currencyFormat[0],
		suffix: `M ${currencyFormat[2]}`.trim(),
	};
};

const PlayersSection = ({ state }: StateProps) => {
	const { challengeNoRatings, teamInfoCache } = useLocal([
		"challengeNoRatings",
		"teamInfoCache",
	]);
	const columns = importColumns({
		state,
		destinations: destinationsOf(teamInfoCache),
		showRatings: !challengeNoRatings,
		currency: useCurrency(),
	});
	const listed: Listed[] = state.rows.map((row, i) => ({ row, n: i + 1 }));
	const table = useLeagueTable({
		name: "import-players",
		columns,
		rows: listed,
		rowKey: ({ row }) => row.id,
		initialSort: { key: "n", dir: "asc" },
		check: {
			isChecked: ({ row }) => row.picked,
			onCheck: ({ row }, picked) => state.update(row.id, { picked }),
			allChecked: state.picked === state.rows.length,
			onCheckAll: state.tickAll,
			name: ({ row }) => nameOf(row),
		},
		rowActions: cloneButton(state),
	});
	return (
		<Stack gap="sm">
			<SectionHeading>{copy.importPlayers.headings.players}</SectionHeading>
			<Text tone="sub" as="p">
				{fill(copy.importPlayers.selected, {
					picked: state.picked,
					count: state.rows.length,
				})}
			</Text>
			{table.body}
		</Stack>
	);
};

const OptionsSection = ({ state }: StateProps) => (
	<Stack gap="sm">
		<SectionHeading>{copy.importPlayers.headings.options}</SectionHeading>
		<Checkbox
			label={copy.importPlayers.includeStats}
			checked={state.includeStats}
			onChange={state.setIncludeStats}
		/>
	</Stack>
);

const Result = ({ state }: StateProps) => (
	<>
		{state.status === "success" ? (
			<Text tone="better" as="p">
				{copy.importPlayers.success}
			</Text>
		) : null}
		{state.error ? (
			<Text tone="worse" as="p">
				{fill(copy.importPlayers.error, { message: state.error })}
			</Text>
		) : null}
	</>
);

const importLabel = (state: ImportPlayersState) => {
	if (state.status === "importing") {
		return copy.importPlayers.importing;
	}
	const template =
		state.picked === 1
			? copy.importPlayers.import
			: copy.importPlayers.importPlural;
	return fill(template, { count: state.picked });
};

const ImportButton = ({
	state,
	godMode,
}: StateProps & { godMode: boolean }) => (
	<Button
		variant="primary"
		busy={state.busy}
		disabled={!godMode || state.picked === 0}
		reason={
			godMode
				? copy.importPlayers.unavailable.nonePicked
				: copy.terms.unavailable.godMode
		}
		onClick={() => void state.runImport()}
	>
		{importLabel(state)}
	</Button>
);

const ImportPlayers = () => {
	const { godMode } = useLocal(["godMode"]);
	const state = useImportPlayersState();
	return (
		<DecisionFlowLayout
			header={{
				title: copy.importPlayers.title,
				context: copy.importPlayers.details,
				actions: <ImportExportLinks current="import_players" />,
			}}
			title={copy.importPlayers.panels.file}
			actions={<ImportButton state={state} godMode={godMode} />}
		>
			{godMode ? (
				<Stack gap="lg">
					<FileSection state={state} />
					{state.rows.length > 0 ? <PlayersSection state={state} /> : null}
					{state.rows.length > 0 ? <OptionsSection state={state} /> : null}
					<Text tone={undefined} as="p">
						{copy.importPlayers.consequence}
					</Text>
					<Result state={state} />
				</Stack>
			) : (
				<NeedsGodMode />
			)}
		</DecisionFlowLayout>
	);
};

export default ImportPlayers;

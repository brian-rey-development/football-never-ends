import {
	Button,
	Checkbox,
	Cluster,
	Page,
	PageHeader,
	Panel,
	Stack,
	Table,
	Text,
	useColumnSort,
	usePages,
} from "@fne/ui";
import { ImportExportLinks } from "../../components/ImportExportLinks.tsx";
import {
	LeagueFileUpload,
	type LeagueFileUploadOutput,
} from "../../components/LeagueFileUpload.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { richInline } from "../../util/richText.tsx";
import { importColumns, type Listed } from "./columns.tsx";
import { destinationsOf, rowsFromFile } from "./model.ts";
import {
	useImportPlayersState,
	type ImportPlayersState,
} from "./useImportPlayersState.ts";

const PAGE_SIZE = 50;

const NeedsGodMode = () => (
	<Panel title={copy.importPlayers.panels.godMode}>
		<p>
			{richInline(copy.importPlayers.godModeOnly, {
				link: (
					<a href={helpers.leagueUrl(["god_mode"])}>
						{copy.importPlayers.godModeLink}
					</a>
				),
			})}
		</p>
	</Panel>
);

const FilePanel = ({ state }: { state: ImportPlayersState }) => {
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
		<Panel title={copy.importPlayers.panels.file}>
			<Stack>
				<p>{copy.importPlayers.intro}</p>
				<LeagueFileUpload
					disabled={state.busy}
					includePlayersInBasicInfo
					onLoading={state.startLoading}
					onDone={onDone}
				/>
			</Stack>
		</Panel>
	);
};

const useCurrency = () => {
	const { currencyFormat } = useLocal(["currencyFormat"]);
	return {
		prefix: currencyFormat[0],
		suffix: `M ${currencyFormat[2]}`.trim(),
	};
};

const ImportActions = ({ state }: { state: ImportPlayersState }) => (
	<Cluster>
		<Checkbox
			label={copy.importPlayers.includeStats}
			checked={state.includeStats}
			onChange={state.setIncludeStats}
		/>
		<Button
			variant="primary"
			busy={state.busy}
			disabled={state.picked === 0}
			reason={copy.importPlayers.unavailable.nonePicked}
			onClick={() => void state.runImport()}
		>
			{state.status === "importing"
				? copy.importPlayers.importing
				: fill(
						state.picked === 1
							? copy.importPlayers.import
							: copy.importPlayers.importPlural,
						{ count: state.picked },
					)}
		</Button>
	</Cluster>
);

const PlayersPanel = ({ state }: { state: ImportPlayersState }) => {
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
	const { sort, rows } = useColumnSort(listed, columns, {
		key: "n",
		dir: "asc",
	});
	const { shown, pager } = usePages(rows, PAGE_SIZE);
	return (
		<Panel
			title={copy.importPlayers.panels.players}
			flush
			actions={<ImportActions state={state} />}
		>
			<Table
				columns={columns}
				rows={shown}
				rowKey={({ row }) => row.id}
				sort={sort}
			/>
			{pager}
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
		</Panel>
	);
};

const ImportPlayers = () => {
	const { godMode } = useLocal(["godMode"]);
	const state = useImportPlayersState();
	return (
		<Page>
			<PageHeader
				title={copy.importPlayers.title}
				meta={copy.importPlayers.details}
				actions={<ImportExportLinks current="import_players" />}
			/>
			{godMode ? (
				<>
					<FilePanel state={state} />
					{state.rows.length > 0 ? <PlayersPanel state={state} /> : null}
				</>
			) : (
				<NeedsGodMode />
			)}
		</Page>
	);
};

export default ImportPlayers;

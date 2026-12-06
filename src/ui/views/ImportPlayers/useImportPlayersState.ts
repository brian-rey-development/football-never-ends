import { useState } from "react";
import useLocalStorageState from "use-local-storage-state";
import { toWorker } from "../../util/toWorker.ts";
import { importEntry, type ImportRow } from "./model.ts";

type Status = "loading" | "importing" | "success" | undefined;

export type RowPatch = Partial<
	Pick<
		ImportRow,
		"picked" | "contractAmount" | "contractExp" | "draftYear" | "season" | "tid"
	>
>;

// The players read from a file, with what the user changed on each, and the import of the picked ones
export const useImportPlayersState = () => {
	const [status, setStatus] = useState<Status>();
	const [error, setError] = useState<string | undefined>();
	const [rows, setRows] = useState<ImportRow[]>([]);
	const [nextId, setNextId] = useState(0);
	const [includeStats, setIncludeStats] = useLocalStorageState(
		"importIncludeStats",
		{ defaultValue: true },
	);
	const picked = rows.filter((row) => row.picked);

	const update = (id: number, patch: RowPatch) =>
		setRows((prev) =>
			prev.map((row) => (row.id === id ? { ...row, ...patch } : row)),
		);

	const clone = (id: number) => {
		setRows((prev) =>
			prev.flatMap((row) =>
				row.id === id ? [row, { ...row, id: nextId }] : [row],
			),
		);
		setNextId((prev) => prev + 1);
	};

	const load = (loaded: ImportRow[]) => {
		setRows(loaded);
		setNextId(loaded.length);
		setStatus(undefined);
	};

	const runImport = async () => {
		setStatus("importing");
		setError(undefined);
		try {
			await toWorker("main", "importPlayers", {
				includeStats,
				players: picked.map(importEntry),
			});
			setStatus("success");
		} catch (error_) {
			console.error(error_);
			setError(error_.message);
			setStatus(undefined);
		}
	};

	return {
		rows,
		picked: picked.length,
		status,
		error,
		busy: status === "loading" || status === "importing",
		includeStats,
		setIncludeStats,
		startLoading: () => setStatus("loading"),
		load,
		stopLoading: () => setStatus(undefined),
		update,
		clone,
		tickAll: (on: boolean) =>
			setRows((prev) => prev.map((row) => ({ ...row, picked: on }))),
		runImport,
	};
};

export type ImportPlayersState = ReturnType<typeof useImportPlayersState>;

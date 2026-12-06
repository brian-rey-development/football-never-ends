import { useRef, useState } from "react";
import { exportLeagueFile, CANCEL_BUTTON } from "./exportFile.ts";
import {
	bulkChecked,
	currentBulk,
	loadChecked,
	loadCompressed,
	loadGzip,
	saveDefaults,
	toggled,
	type BulkType,
	type Checked,
	type ExportLeagueKey,
} from "./model.ts";

export const HAS_FILE_SYSTEM_ACCESS_API = !!window.showSaveFilePicker;

const NOT_STARTED = -1;

// What to export, how to write it, and the running download with its progress
export const useExportLeagueState = (maxStats: readonly string[]) => {
	const [checked, setChecked] = useState<Checked>(loadChecked);
	const [compressed, setCompressed] = useState(loadCompressed);
	const [gzip, setGzip] = useState(loadGzip);
	const [streamDownload, setStreamDownload] = useState(
		HAS_FILE_SYSTEM_ACCESS_API,
	);
	const [running, setRunning] = useState(false);
	const [error, setError] = useState<string | undefined>();
	const [processingStore, setProcessingStore] = useState<string | undefined>();
	const [percentDone, setPercentDone] = useState(NOT_STARTED);
	const abortController = useRef<AbortController | undefined>(undefined);

	const finish = (message?: string) => {
		abortController.current = undefined;
		setError(message);
		setRunning(false);
		setPercentDone(NOT_STARTED);
		setProcessingStore(undefined);
	};

	const download = async () => {
		setError(undefined);
		setRunning(true);
		setPercentDone(0);
		saveDefaults(checked, compressed, gzip);
		abortController.current = new AbortController();
		try {
			const written = await exportLeagueFile({
				maxStats,
				checked,
				compressed,
				gzip,
				streamDownload,
				signal: abortController.current.signal,
				onPercentDone: setPercentDone,
				onProcessingStore: setProcessingStore,
			});
			if (!written) {
				abortController.current.abort();
			}
			finish();
		} catch (error_) {
			const cancelled = error_.message === CANCEL_BUTTON;
			finish(cancelled ? undefined : error_.message);
			if (!cancelled) {
				throw error_;
			}
		}
	};

	const cancel = () => {
		abortController.current?.abort(new Error(CANCEL_BUTTON));
		finish();
	};

	return {
		checked,
		compressed,
		gzip,
		streamDownload,
		running,
		error,
		processingStore,
		percentDone,
		bulk: currentBulk(checked),
		toggle: (name: ExportLeagueKey) =>
			setChecked((prev) => toggled(prev, name)),
		pickBulk: (type: BulkType | "custom") =>
			setChecked((prev) => (type === "custom" ? prev : bulkChecked(type))),
		setCompressed,
		setGzip,
		setStreamDownload,
		download,
		cancel,
	};
};

export type ExportLeagueState = ReturnType<typeof useExportLeagueState>;

import { toWorker } from "../../util/toWorker.ts";
import { getExportInfo, type Checked } from "./model.ts";

export const CANCEL_BUTTON = "Cancel button";

export type ExportRequest = {
	maxStats: readonly string[];
	checked: Checked;
	compressed: boolean;
	gzip: boolean;
	streamDownload: boolean;
	signal: AbortSignal;
	onPercentDone: (percent: number) => void;
	onProcessingStore: (store: string) => void;
};

const canGzip = (gzip: boolean) =>
	gzip && typeof CompressionStream !== "undefined";

const pickFile = async (
	request: ExportRequest,
	filename: string,
): Promise<WritableStream | undefined> => {
	const { downloadFileStream } = await import("../../util/exportLeague.ts");
	try {
		return await downloadFileStream(
			request.streamDownload,
			filename,
			request.gzip,
		);
	} catch (error_) {
		if (error_.name === "AbortError") {
			// User clicked "cancel" in the file picker
			return undefined;
		}
		throw error_;
	}
};

// Writes the chosen parts of the league to a file the user picks. Resolves false when the user closes the file picker
export const exportLeagueFile = async (request: ExportRequest) => {
	const filename = await toWorker("main", "getExportFilename", "league");
	const { stores, filter, forEach, map } = getExportInfo(
		request.maxStats,
		request.checked,
	);
	const { makeExportStream } = await import("../../util/exportLeague.ts");
	const readable = await makeExportStream(stores, {
		compressed: request.compressed,
		filter,
		forEach,
		includeCollege: request.checked.players,
		map,
		name: await toWorker("main", "getLeagueName", undefined),
		onPercentDone: request.onPercentDone,
		onProcessingStore: request.onProcessingStore,
		signal: request.signal,
	});
	const file = await pickFile(
		request,
		canGzip(request.gzip) ? `${filename}.gz` : filename,
	);
	if (!file) {
		return false;
	}
	let stream = readable.pipeThrough(new TextEncoderStream());
	if (canGzip(request.gzip)) {
		stream = stream.pipeThrough(new CompressionStream("gzip"));
	}
	await stream.pipeTo(file, { signal: request.signal });
	return true;
};

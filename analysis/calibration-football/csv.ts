import { createReadStream } from "node:fs";
import { createGunzip } from "node:zlib";

const QUOTE = '"';
const SEPARATOR = ",";
const NEWLINE = "\n";

type Cursor = { value: string; next: number };

const readQuoted = (line: string, start: number): Cursor => {
	let value = "";
	let pos = start + 1;
	for (;;) {
		const close = line.indexOf(QUOTE, pos);
		if (close === -1) {
			throw new Error("Malformed CSV, unterminated quoted field");
		}
		value += line.slice(pos, close);
		if (line[close + 1] !== QUOTE) {
			return { value, next: close + 1 };
		}
		value += QUOTE;
		pos = close + 2;
	}
};

const readPlain = (line: string, start: number): Cursor => {
	const separator = line.indexOf(SEPARATOR, start);
	const end = separator === -1 ? line.length : separator;
	return { value: line.slice(start, end), next: end };
};

export const splitRecord = (line: string): string[] => {
	const fields: string[] = [];
	let pos = 0;
	while (pos <= line.length) {
		const field =
			line[pos] === QUOTE ? readQuoted(line, pos) : readPlain(line, pos);
		fields.push(field.value);
		pos = field.next + 1;
	}
	return fields;
};

type ScanState = { buffer: string; scanPos: number; inQuotes: boolean };

const stripCarriageReturn = (line: string) => line.replace(/\r$/, "");

const drainLines = (state: ScanState): string[] => {
	const lines: string[] = [];
	let start = 0;
	for (; state.scanPos < state.buffer.length; state.scanPos += 1) {
		const char = state.buffer[state.scanPos];
		if (char === QUOTE) {
			state.inQuotes = !state.inQuotes;
		} else if (char === NEWLINE && !state.inQuotes) {
			lines.push(stripCarriageReturn(state.buffer.slice(start, state.scanPos)));
			start = state.scanPos + 1;
		}
	}
	state.buffer = state.buffer.slice(start);
	state.scanPos -= start;
	return lines.filter((line) => line !== "");
};

const newState = (): ScanState => ({
	buffer: "",
	scanPos: 0,
	inQuotes: false,
});

const feed = (state: ScanState, chunk: string): string[][] => {
	state.buffer += chunk;
	return drainLines(state).map(splitRecord);
};

const finish = (state: ScanState): string[][] =>
	state.buffer.trim() === ""
		? []
		: [splitRecord(stripCarriageReturn(state.buffer))];

export function* parseChunks(chunks: Iterable<string>): Generator<string[]> {
	const state = newState();
	for (const chunk of chunks) {
		yield* feed(state, chunk);
	}
	yield* finish(state);
}

async function* textChunks(path: URL): AsyncGenerator<string> {
	const gunzip = createGunzip();
	const source = createReadStream(path).on("error", (e) => gunzip.destroy(e));
	const stream = source.pipe(gunzip);
	stream.setEncoding("utf8");
	for await (const chunk of stream) {
		yield String(chunk);
	}
}

export async function* readRecords(path: URL): AsyncGenerator<string[]> {
	const state = newState();
	for await (const chunk of textChunks(path)) {
		yield* feed(state, chunk);
	}
	yield* finish(state);
}

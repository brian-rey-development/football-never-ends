import { niceDomain, ticks, type Domain } from "./scale.ts";

type WaterfallKind = "total" | "up" | "down";

export type WaterfallBar = { from: number; to: number; kind: WaterfallKind };

export type WaterfallStep = { key: string; label: string; delta: number };

const DOMAIN_TICKS = 3;

// The start total, then one bar per step floating from the running level to the next one
export const runningSteps = (
	start: { value: number },
	steps: readonly { delta: number }[],
): WaterfallBar[] => {
	const bars: WaterfallBar[] = [{ from: 0, to: start.value, kind: "total" }];
	let level = start.value;
	for (const step of steps) {
		const next = level + step.delta;
		bars.push({ from: level, to: next, kind: step.delta < 0 ? "down" : "up" });
		level = next;
	}
	return bars;
};

export const finalLevel = (bars: readonly WaterfallBar[]) =>
	bars.length === 0 ? 0 : bars.at(-1)!.to;

// Zero and the reference always stay inside. A bar that ends on the lowest edge gets one more tick below it, so its value label never lands on the category labels
const LABEL_ROOM = 0.5;

export const waterfallDomain = (
	bars: readonly WaterfallBar[],
	reference?: number,
): Domain => {
	const values = [
		0,
		...(reference === undefined ? [] : [reference]),
		...bars.flatMap((bar) => [bar.from, bar.to]),
	];
	const dom = niceDomain(values, DOMAIN_TICKS);
	const lowest = Math.min(...values);
	const [first, second] = ticks(dom, DOMAIN_TICKS);
	const step = second! - first!;
	// A negative bar carries its value under it, so the scale keeps at least half a step of room below the lowest bar
	if (lowest >= 0 || lowest - dom[0] >= step * LABEL_ROOM) {
		return dom;
	}
	return [dom[0] - step, dom[1]];
};

const clip = (text: string, maxChars: number) =>
	text.length <= maxChars ? text : `${text.slice(0, maxChars - 1)}…`;

// Splits a label over at most maxLines lines of maxChars letters, cutting the last line short with an ellipsis
export const wrapLabel = (
	text: string,
	maxChars: number,
	maxLines: number,
): string[] => {
	const lines: string[] = [];
	let line = "";
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const joined = line ? `${line} ${word}` : word;
		if (joined.length <= maxChars || !line) {
			line = joined;
			continue;
		}
		lines.push(line);
		line = word;
	}
	if (line) {
		lines.push(line);
	}
	const kept = lines.slice(0, maxLines);
	if (lines.length > maxLines) {
		kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
	}
	return kept.map((text) => clip(text, maxChars));
};

import type { LineMarker, MarkerShape } from "@fne/ui";

// Every flagged season gets the same symbol on the line, named once in the chart's key
export const seasonMarkers = (
	flags: readonly boolean[],
	label: string,
	shape: MarkerShape = "diamond",
): LineMarker[] =>
	flags.flatMap((flag, index) => (flag ? [{ index, label, shape }] : []));

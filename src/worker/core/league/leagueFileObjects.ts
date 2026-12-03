// Keys in a league file that are a single object, rather than an array of objects
const cumulativeObjects = [
	"gameAttributes",
	"meta",
	"startingSeason",
	"version",
] as const;
// The college world is one object that createStream reads on its own, so it is not a store
export const COLLEGE_FILE_KEY = "college";
export const CUMULATIVE_OBJECTS = new Set<string>(cumulativeObjects);
export type CumulativeObjects = (typeof cumulativeObjects)[number];

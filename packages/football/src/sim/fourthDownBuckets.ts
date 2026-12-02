import { bucketBy } from "./situation.ts";

const FOURTH_DOWN_DISTANCE_EDGES = [1, 2, 3, 4, 6, 9] as const;
const FOURTH_DOWN_ZONE_EDGES = [10, 20, 29, 35, 40, 45, 50, 60, 70] as const;

export const FOURTH_DOWN_DISTANCE_BUCKETS =
	FOURTH_DOWN_DISTANCE_EDGES.length + 1;
export const FOURTH_DOWN_ZONE_BUCKETS = FOURTH_DOWN_ZONE_EDGES.length + 1;

export const bucketFourthDownDistance = (toGo: number) =>
	bucketBy(toGo, FOURTH_DOWN_DISTANCE_EDGES);

export const bucketFourthDownZone = (yardsToGoal: number) =>
	bucketBy(yardsToGoal, FOURTH_DOWN_ZONE_EDGES);

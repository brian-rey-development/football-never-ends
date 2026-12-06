import { bucketBy } from "./situation.ts";

const FOURTH_DOWN_DISTANCE_EDGES = [1, 2, 3, 4, 6, 9] as const;
const FOURTH_DOWN_ZONE_EDGES = [10, 20, 29, 35, 40, 45, 50, 60, 70] as const;
// Trailing by three scores or more, two, one that needs a touchdown, one a field goal answers, tied, leading by one score, by more. A team down 9 to 16 goes for it late where one down 17 or more gives up and punts, and a table that pooled them held out worse, -2679.1 against -2652.7 for the choice to go (choose-fourth-down-phases.ts)
const FOURTH_DOWN_SCORE_EDGES = [-17, -9, -4, -1, 0, 8] as const;

export const FOURTH_DOWN_DISTANCE_BUCKETS =
	FOURTH_DOWN_DISTANCE_EDGES.length + 1;
export const FOURTH_DOWN_ZONE_BUCKETS = FOURTH_DOWN_ZONE_EDGES.length + 1;
export const FOURTH_DOWN_SCORE_BUCKETS = FOURTH_DOWN_SCORE_EDGES.length + 1;

export const bucketFourthDownDistance = (toGo: number) =>
	bucketBy(toGo, FOURTH_DOWN_DISTANCE_EDGES);

export const bucketFourthDownZone = (yardsToGoal: number) =>
	bucketBy(yardsToGoal, FOURTH_DOWN_ZONE_EDGES);

export const bucketFourthDownScore = (scoreDiff: number) =>
	bucketBy(scoreDiff, FOURTH_DOWN_SCORE_EDGES);

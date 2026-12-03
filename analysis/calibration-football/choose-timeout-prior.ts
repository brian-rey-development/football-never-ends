// Chooses the timeout prior by held-out log-likelihood, fitting every season but the last and scoring the last, and writes it to timeoutPrior.ts for timeoutFit.ts. A cell is pulled toward the rate of the cell one dimension coarser by that many pseudo-hits, which weigh as much as the snaps that would carry that many hits at the coarser rate.
import { fileURLToPath } from "node:url";
import { TIMEOUT_BUCKET_EDGES, TIMEOUT_BUCKETS } from "@fne/football/sim";
import { generatedHeader, writeGenerated } from "./generated.ts";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import { required } from "./stats.ts";
import { collectLog, LOG_COLUMNS, type SnapLogData } from "./snapLog.ts";
import {
	heldOutLogLikelihood,
	pseudoHitsPrior,
	pseudoSnapsPrior,
	SIX_BUCKET_EDGES,
	SIX_BUCKETS,
	TABLE_BUCKETS,
} from "./timeoutFit.ts";

const OUTPUT = new URL("./timeoutPrior.ts", import.meta.url);
const CANDIDATE_PSEUDO_HITS = [0.5, 1, 2, 4, 8, 16];
const FIRST_PRIOR_PSEUDO_SNAPS = 25;
const HELD_OUT_SEASON = required(SEASONS.at(-1), "last season");
const SCORE_DECIMALS = 1;
const edgeList = (edges: readonly number[]) => edges.join(", ");

const read = async (season: number) => {
	const data: SnapLogData = { snaps: [], gameIds: [] };
	await collectLog(readNflRows(seasonPath(season), LOG_COLUMNS), season, data);
	return data.snaps;
};

const train = (
	await Promise.all(SEASONS.filter((s) => s !== HELD_OUT_SEASON).map(read))
).flat();
const test = await read(HELD_OUT_SEASON);
const scored = CANDIDATE_PSEUDO_HITS.map((hits) => ({
	hits,
	score: heldOutLogLikelihood(train, test, pseudoHitsPrior(hits)),
}));
const best = scored.reduce((a, b) => (b.score > a.score ? b : a));
const first = heldOutLogLikelihood(
	train,
	test,
	pseudoSnapsPrior(FIRST_PRIOR_PSEUDO_SNAPS),
);
const sixBuckets = Math.max(
	...CANDIDATE_PSEUDO_HITS.map((hits) =>
		heldOutLogLikelihood(train, test, pseudoHitsPrior(hits), SIX_BUCKETS),
	),
);
const pooledKneels = Math.max(
	...CANDIDATE_PSEUDO_HITS.map((hits) =>
		heldOutLogLikelihood(
			train,
			test,
			pseudoHitsPrior(hits),
			TABLE_BUCKETS,
			true,
		),
	),
);
const lines = [
	...scored.map(
		({ hits, score }) =>
			`// ${hits} pseudo-hits: ${score.toFixed(SCORE_DECIMALS)}${hits === best.hits ? " (chosen)" : ""}`,
	),
	`// ${FIRST_PRIOR_PSEUDO_SNAPS} pseudo-snaps, the first prior: ${first.toFixed(SCORE_DECIMALS)}`,
	`// The chosen prior on the table's ${TIMEOUT_BUCKETS} minute buckets, edges ${edgeList(TIMEOUT_BUCKET_EDGES)}: ${best.score.toFixed(SCORE_DECIMALS)}`,
	`// The best candidate prior on the ${SIX_BUCKET_EDGES.length + 1} buckets the table had before, edges ${edgeList(SIX_BUCKET_EDGES)}: ${sixBuckets.toFixed(SCORE_DECIMALS)}`,
	`// The best candidate prior with a kneel pooled with the plays that leave the clock running, as the table had it before the kneel class: ${pooledKneels.toFixed(SCORE_DECIMALS)}`,
];
const fitted = SEASONS.filter((s) => s !== HELD_OUT_SEASON).join(", ");
await writeGenerated(
	OUTPUT,
	`${await generatedHeader("choose-timeout-prior.ts")}
// Held-out log-likelihood of the timeouts in ${HELD_OUT_SEASON} under the rates fitted on ${fitted}, for each candidate prior
${lines.join("\n")}
export const TIMEOUT_PSEUDO_HITS = ${best.hits};
`,
);
console.log(lines.join("\n"));
console.log(`Wrote ${fileURLToPath(OUTPUT)}`);

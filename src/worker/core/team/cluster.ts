import { uniform, shuffle } from "../../../common/random.ts";
import type { Div } from "../../../common/types/gameAttributes.ts";

type Clusters = {
	center: [number, number];
	pointIndexes: number[];
	distance: number;
}[];

const stringifyClusters = (clusters: Clusters) => {
	const clusters2 = clusters.map((cluster) => cluster.pointIndexes.toSorted());

	return JSON.stringify(clusters2);
};

/*const calcDistance = (a: [number, number], b: [number, number]) =>
	(a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;*/

/*// Haversine distance http://www.movable-type.co.uk/scripts/gis-faq-5.1.html
const calcDistance = (x: [number, number], y: [number, number]) => {
	const lat1 = x[0] * Math.PI / 180;
	const lon1 = x[1] * Math.PI / 180;
	const lat2 = y[0] * Math.PI / 180;
	const lon2 = y[1] * Math.PI / 180;

	const dlat = lat2 - lat1;
	const dlon = lon2 - lon1;
	const a = Math.sin(dlat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dlon / 2) ** 2;
	const c = Math.asin(Math.min(1, Math.sqrt(a)));

	// Don't need to scale for the size of the earth because we're always on earth
	return 2 * c * 6371;
}*/

// Rough estimates, see "conference coordinates.ods"
export const DEFAULT_COORDS: Record<string, [number, number]> = {
	// basketball
	Atlantic: [42.5, -74.5],
	Central: [43.3, -87.2],
	Southeast: [32.4, -82],
	Southwest: [31.9, -97.2],
	Northwest: [44.9, -112.4],
	Pacific: [35.5, -121.4],

	// football
	East: [38.3, -75.7],
	North: [42.1, -85.7],
	South: [31.5, -87.9],
	West: [38.7, -119.7],

	// hockey
	Metropolitan: [39.5, -75.2],

	// extra
	Northeast: [43.7, -74.1],
};

export const calcDistance = (
	a: Readonly<[number, number]>,
	b: Readonly<[number, number]>,
) => {
	// Factor makes it so 60 degrees (on original scale) is now 0, so that's where the discontinuity is. Not perfect for all situations, but mostly works to put Asian/Australian teams in the western conference
	const factor = 300;
	const lat1 = a[0];
	const lon1 = (a[1] + factor) % 360;
	const lat2 = b[0];
	const lon2 = (b[1] + factor) % 360;

	return (lat1 - lat2) ** 2 + (lon1 - lon2) ** 2;
};

type Point = Readonly<[number, number]>;
type Bounds = { minima: Point; maxima: Point };

const KMEANS_NUM_TRIES = 100;
const KMEANS_ITERATION_LIMIT = 1000;
const SORT_BY_DIVS_NUM_TRIES = 20; // Seems to converge pretty quick

const newCluster = (center: [number, number]): Clusters[number] => ({
	center,
	pointIndexes: [],
	distance: 0,
});

// The first item with the lowest score, so ties keep the earlier one. Items without a score are skipped
const argMin = <T>(
	items: Iterable<T>,
	getScore: (item: T) => number | undefined,
) => {
	let best: { item: T; score: number } | undefined;
	for (const item of items) {
		const score = getScore(item);
		if (score !== undefined && score < (best?.score ?? Infinity)) {
			best = { item, score };
		}
	}
	return best;
};

const argMinOrThrow = <T>(
	items: Iterable<T>,
	getScore: (item: T) => number | undefined,
	message: string,
) => {
	const best = argMin(items, getScore);
	if (!best) {
		throw new Error(message);
	}
	return best;
};

// Initialize with random center
const initClusters = (
	clusterSizes: number[],
	{ minima, maxima }: Bounds,
): Clusters =>
	clusterSizes.map(() =>
		newCluster([uniform(minima[0], maxima[0]), uniform(minima[1], maxima[1])]),
	);

const averagePoint = (pointIndexes: number[], points: Point[]) => {
	let latitude = 0;
	let longitude = 0;
	for (const pointIndex of pointIndexes) {
		const point = points[pointIndex]!;
		latitude += point[0];
		longitude += point[1];
	}
	return [latitude / pointIndexes.length, longitude / pointIndexes.length] as [
		number,
		number,
	];
};

// Update centers, see if we do better next time
const recenterClusters = (
	prevClusters: Clusters,
	points: Point[],
	clusterSizes: number[],
): Clusters =>
	clusterSizes.map((clusterSize, i) =>
		newCluster(averagePoint(prevClusters[i]!.pointIndexes, points)),
	);

type KmeansInputs = {
	points: Point[];
	clusterSizes: number[];
	bounds: Bounds;
	pointIndexes: number[];
};

const closestOpenCluster = (
	clusters: Clusters,
	point: Point,
	clusterSizes: number[],
) =>
	argMinOrThrow(
		clusters.entries(),
		([i, cluster]) =>
			cluster.pointIndexes.length >= clusterSizes[i]!
				? undefined
				: calcDistance(point, cluster.center),
		"undefined clusterIndex",
	);

const assignPointsToClusters = (clusters: Clusters, inputs: KmeansInputs) => {
	const { points, pointIndexes, clusterSizes } = inputs;

	// Randomize order of points, to help find different solutions given the cluster size constraint
	shuffle(pointIndexes);

	// Assign each point to the closest cluster that still has room
	for (const pointIndex of pointIndexes) {
		const point = points[pointIndex]!;
		const closest = closestOpenCluster(clusters, point, clusterSizes);
		const [, cluster] = closest.item;
		cluster.pointIndexes.push(pointIndex);
		cluster.distance += closest.score;
	}
};

const runKmeansTry = (inputs: KmeansInputs) => {
	const { points, clusterSizes } = inputs;
	let clusters = initClusters(clusterSizes, inputs.bounds);
	let prevClusters = "";

	for (let iteration = 1; ; iteration++) {
		assignPointsToClusters(clusters, inputs);

		const clustersString = stringifyClusters(clusters);
		if (clustersString === prevClusters || iteration > KMEANS_ITERATION_LIMIT) {
			return clusters;
		}

		clusters = recenterClusters(clusters, points, clusterSizes);
		prevClusters = clustersString;
	}
};

const scoreClusters = (clusters: Clusters) => {
	let score = 0;
	for (const { distance } of clusters) {
		score += distance;
	}
	return score;
};

const getBounds = (points: Point[]): Bounds => {
	const x = points.map((row) => row[0]);
	const y = points.map((row) => row[1]);
	return {
		minima: [Math.min(...x), Math.min(...y)],
		maxima: [Math.max(...x), Math.max(...y)],
	};
};

// This is normal k-means clustering, just with some very crudely imposed static cluster sizes. Still seems to work pretty well, assuming `points` is fairly small and `NUM_TRIES` is fairly large.
export const kmeansFixedSize = (
	points: Readonly<[number, number]>[],
	clusterSizes: number[],
) => {
	const inputs: KmeansInputs = {
		points,
		clusterSizes,
		bounds: getBounds(points),
		pointIndexes: points.map((point, i) => i),
	};
	const tries = Array.from({ length: KMEANS_NUM_TRIES }, () =>
		runKmeansTry(inputs),
	);

	return argMinOrThrow(tries, scoreClusters, "undefined bestClusters").item;
};

// Need all divs to be same size, otherwise it may behave strangely. Also bail out if any div has a non-default name
const canSortByDivs = (divs: Div[], numTeamsPerDiv: number[]) => {
	const numTeams = numTeamsPerDiv[0];
	for (const numTeams2 of numTeamsPerDiv) {
		if (numTeams !== numTeams2) {
			return false;
		}
	}

	for (const div of divs) {
		if (!DEFAULT_COORDS[div.name]) {
			return false;
		}
	}

	return true;
};

const closestToDiv = (clusters: Clusters, divCoords: Point) =>
	argMinOrThrow(
		clusters,
		(cluster) => calcDistance(cluster.center, divCoords),
		"undefined bestCluster",
	);

// Go one div at a time finding the closest remaining cluster
const assignClustersToDivs = (
	clusters: Clusters,
	divs: Div[],
	divIndexes: number[],
) => {
	const newClusters: Clusters = [];
	let remaining = [...clusters];
	shuffle(remaining);

	let score = 0;
	for (const divIndex of divIndexes) {
		const divCoords = DEFAULT_COORDS[divs[divIndex]!.name]!;
		const closest = closestToDiv(remaining, divCoords);
		newClusters[divIndex] = closest.item;
		remaining = remaining.filter((c) => c !== closest.item);
		score += closest.score;
	}

	return { newClusters, score };
};

// When using default divs, try to match clusters geographically with the default divs
export const sortByDivs = (
	clusters: Clusters,
	divs: Div[],
	numTeamsPerDiv: number[],
) => {
	if (!canSortByDivs(divs, numTeamsPerDiv)) {
		return { geoSorted: false, clusters };
	}

	// Shuffle divs, then go one at a time finding best cluster, find lowest distance
	const divIndexes = divs.map((div, i) => i);
	const tries = Array.from({ length: SORT_BY_DIVS_NUM_TRIES }, () => {
		shuffle(divIndexes);
		return assignClustersToDivs(clusters, divs, divIndexes);
	});

	const best = argMinOrThrow(tries, (t) => t.score, "undefined bestClusters");
	return { geoSorted: true, clusters: best.item.newClusters };
};

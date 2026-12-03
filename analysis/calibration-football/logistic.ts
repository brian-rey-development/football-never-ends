import { logistic } from "@fne/kernel";

export type Sample = { x: readonly number[]; y: 0 | 1 };

export type LogisticOptions = {
	ridge: number;
	maxIterations: number;
	tolerance: number;
};

const dot = (a: readonly number[], b: readonly number[]) =>
	a.reduce((total, v, i) => total + v * b[i]!, 0);

const pivotRow = (a: number[][], col: number) =>
	a.reduce(
		(best, row, i) =>
			i >= col && Math.abs(row[col]!) > Math.abs(a[best]![col]!) ? i : best,
		col,
	);

const eliminate = (a: number[][], col: number) => {
	const lead = a[col]![col]!;
	if (Math.abs(lead) < Number.EPSILON) {
		throw new Error("Singular matrix in logistic fit");
	}
	for (let row = col + 1; row < a.length; row += 1) {
		const factor = a[row]![col]! / lead;
		a[row] = a[row]!.map((v, k) => (k < col ? v : v - factor * a[col]![k]!));
	}
};

const backSubstitute = (a: number[][]): number[] => {
	const n = a.length;
	const x = new Array<number>(n).fill(0);
	for (let row = n - 1; row >= 0; row -= 1) {
		const known = a[row]!.slice(row + 1, n).reduce(
			(total, v, i) => total + v * x[row + 1 + i]!,
			0,
		);
		x[row] = (a[row]![n]! - known) / a[row]![row]!;
	}
	return x;
};

const solve = (matrix: number[][], rhs: number[]): number[] => {
	const a = matrix.map((row, i) => [...row, rhs[i]!]);
	for (let col = 0; col < a.length; col += 1) {
		const pivot = pivotRow(a, col);
		[a[col], a[pivot]] = [a[pivot]!, a[col]!];
		eliminate(a, col);
	}
	return backSubstitute(a);
};

type Newton = { gradient: number[]; hessian: number[][] };

const addSample = (
	{ gradient, hessian }: Newton,
	beta: readonly number[],
	{ x, y }: Sample,
) => {
	const p = logistic(dot(beta, x));
	const weight = p * (1 - p);
	x.forEach((xi, i) => {
		gradient[i]! += (y - p) * xi;
		x.forEach((xj, j) => {
			hessian[i]![j]! += weight * xi * xj;
		});
	});
};

const newtonTerms = (
	samples: readonly Sample[],
	beta: readonly number[],
	ridge: number,
): Newton => {
	const k = beta.length;
	const terms: Newton = {
		gradient: beta.map((b, i) => (i === 0 ? 0 : -ridge * b)),
		hessian: Array.from({ length: k }, (_, i) =>
			Array.from({ length: k }, (_, j) => (i === j && i > 0 ? ridge : 0)),
		),
	};
	for (const sample of samples) {
		addSample(terms, beta, sample);
	}
	return terms;
};

// Newton-Raphson, which for the logistic link is iteratively reweighted least squares. Index 0 of x is the intercept and is not penalised
export const fitLogistic = (
	samples: readonly Sample[],
	options: LogisticOptions,
): number[] => {
	let beta = new Array<number>(samples[0]!.x.length).fill(0);
	for (let iteration = 0; iteration < options.maxIterations; iteration += 1) {
		const { gradient, hessian } = newtonTerms(samples, beta, options.ridge);
		const step = solve(hessian, gradient);
		beta = beta.map((b, i) => b + step[i]!);
		if (Math.max(...step.map(Math.abs)) < options.tolerance) {
			break;
		}
	}
	return beta;
};

export const predict = (beta: readonly number[], x: readonly number[]) =>
	logistic(dot(beta, x));

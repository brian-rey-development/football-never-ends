import { DEFAULT_POINTS_FORMULA } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import { FormulaEvaluator } from "../../util/FormulaEvaluator.ts";

const SYMBOLS = ["W", "L", "T", "OTL"] as const;

// Would be nicer if it inferred `typeof SYMBOLS` from the super call, but it seems not to.
export class PointsFormulaEvaluator extends FormulaEvaluator<
	typeof SYMBOLS,
	[]
> {
	constructor(equation: string) {
		super(equation.toUpperCase(), SYMBOLS, []);

		// Run it once, just to confirm it works up front
		this.evaluate({
			W: 1,
			L: 2,
			OTL: 3,
			T: 4,
		});
	}
}

const formulaCache: Record<string, PointsFormulaEvaluator> = {};

type Record4 = { won: number; lost: number; otl: number; tied: number };
type FormulaOptions = { formula?: string; season?: number };

const getPointsFormula = ({
	formula,
	season = g.get("season"),
}: FormulaOptions) => {
	const pointsFormula = formula ?? g.get("pointsFormula", season);

	// Even if no formula defined (sort by win%), use the default, so points can still be displayed
	return pointsFormula === "" ? DEFAULT_POINTS_FORMULA : pointsFormula;
};

const getEvaluator = (pointsFormula: string) => {
	formulaCache[pointsFormula] ??= new PointsFormulaEvaluator(pointsFormula);
	return formulaCache[pointsFormula];
};

const evaluatePointsFormula = (data: Record4, options: FormulaOptions = {}) =>
	getEvaluator(getPointsFormula(options)).evaluate({
		W: data.won,
		L: data.lost,
		OTL: data.otl,
		T: data.tied,
	});

export default evaluatePointsFormula;

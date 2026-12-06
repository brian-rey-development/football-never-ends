import { useState } from "react";
import { toWorker } from "../../util/toWorker.ts";

export type FormulaKind = "career" | "season";

export const useGoatFormulaState = (initial: string, type: FormulaKind) => {
	const [formula, setFormula] = useState(initial);
	const [errorMessage, setErrorMessage] = useState<string | undefined>();
	const [submitting, setSubmitting] = useState(false);

	const save = async () => {
		setErrorMessage(undefined);
		setSubmitting(true);
		try {
			await toWorker("main", "setGOATFormula", { formula, type });
		} catch (error) {
			setErrorMessage(error.message);
		}
		setSubmitting(false);
	};

	return { formula, setFormula, errorMessage, submitting, save };
};

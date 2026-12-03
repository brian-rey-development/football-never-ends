import type { PhaseReturn } from "../../../common/types/phase.ts";
import { runHook } from "../executive/index.ts";

const newPhaseAfterTradeDeadline = async (): Promise<PhaseReturn> => {
	await runHook("onTradeDeadline");

	return {};
};

export default newPhaseAfterTradeDeadline;

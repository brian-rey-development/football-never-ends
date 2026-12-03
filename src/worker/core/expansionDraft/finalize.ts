import { ensureExecutivesSafely } from "../executive/gm/index.ts";
import deleteLotteryResultIfNoDraftYet from "../draft/deleteLotteryResultIfNoDraftYet.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

const finalize = async () => {
	await setGameAttributes({
		expansionDraft: {
			phase: "setup",
		},
	});

	await deleteLotteryResultIfNoDraftYet();
	await ensureExecutivesSafely();
};

export default finalize;

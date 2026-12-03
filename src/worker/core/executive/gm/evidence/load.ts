import type { Executive } from "../../../../../common/executiveTypes.ts";
import { loadEvidenceInputs } from "./loadMany.ts";
import type { EvidenceInput } from "../../../../../common/executiveEvidenceTypes.ts";

export const loadEvidenceInput = async (
	executive: Executive,
	tid: number,
): Promise<EvidenceInput> => {
	const inputs = await loadEvidenceInputs([{ executive, tid }]);
	return inputs.get(executive.eid)!;
};

import type { RelationshipWord } from "../../../common/meetingsTypes.ts";
import { copy } from "../../copy.ts";

// The word carries the state, so the dot is only a mark beside it
export const RelationshipValue = ({ word }: { word: RelationshipWord }) => (
	<>
		<span className="st-dot" aria-hidden="true" />
		{copy.staffTerms.relationship[word]}
	</>
);

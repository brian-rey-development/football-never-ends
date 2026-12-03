import { RangeBar, roundRangeTo, type Domain } from "@fne/ui";
import type { ComponentProps } from "react";
import { GRADE_STEP } from "@fne/football";

// Scouted ranges widen outward to multiples of five, so the scouts never look more precise than they are
export const roundRange = (range: Domain): Domain =>
	roundRangeTo(range, GRADE_STEP);

export const RangeTrack = (
	props: Omit<ComponentProps<typeof RangeBar>, "step">,
) => <RangeBar {...props} step={GRADE_STEP} />;

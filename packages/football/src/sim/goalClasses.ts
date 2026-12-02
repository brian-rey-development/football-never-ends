const GOAL_EDGES = [1, 2, 5, 10, 20] as const;

export const GOAL_CLASS_LABELS = [
	"1 yard to goal",
	"2 yards to goal",
	"3-5 yards to goal",
	"6-10 yards to goal",
	"11-20 yards to goal",
] as const;

// Inside the 20, yards to the goal line cap what a play can gain, so those plays get their own yardage tables. Returns undefined for the rest of the field.
export const goalClass = (yardsToGoal: number): number | undefined => {
	const index = GOAL_EDGES.findIndex((edge) => yardsToGoal <= edge);
	return index === -1 ? undefined : index;
};

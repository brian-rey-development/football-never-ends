export type Pending<
	Snap extends { offenseTimeout: boolean; defenseTimeout: boolean },
> = {
	snap: Snap;
	offense: string;
	defense: string;
};

// A timeout row belongs to the snap before it, to the side of the team that called it
export const creditTimeout = (
	pending:
		| Pending<{ offenseTimeout: boolean; defenseTimeout: boolean }>
		| undefined,
	team: string,
) => {
	if (!pending) {
		return;
	}
	pending.snap.offenseTimeout ||= team === pending.offense;
	pending.snap.defenseTimeout ||= team === pending.defense;
};

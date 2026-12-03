const EXCLUSIVE: Record<string, string> = {
	prospects: "bestCurrentPlayers",
	bestCurrentPlayers: "prospects",
};

export const picked = (values: Record<string, boolean>) =>
	Object.keys(values).filter((key) => values[key]);

// Prospects and the best current players pull an offer in opposite directions, so picking one drops the other
export const withPicked = (
	key: string,
	before: Record<string, boolean>,
	ids: string[],
) => {
	const next = Object.fromEntries(
		Object.keys(before).map((id) => [id, ids.includes(id)]),
	);
	const added = ids.find((id) => !before[id]);
	const rival = added === undefined ? undefined : EXCLUSIVE[added];
	return key === "assets" && rival ? { ...next, [rival]: false } : next;
};

// Box score rows hold their stats beside names and objects, so a stat is read by name and kept only when it is a number
export const boxScoreStat = (
	row: { readonly [key: string]: unknown },
	key: string,
) => {
	const value = row[key];
	return typeof value === "number" ? value : undefined;
};

export const PHYSICAL_RATINGS = ["spd", "stre", "hgt", "endu"];

// The attributes that decide each position, in the groups a scout reports them
export const RATING_GROUPS: Record<string, [string, string[]][]> = {
	QB: [
		["Passing", ["thv", "tha", "thp"]],
		["Mobility", ["spd", "elu", "bsc"]],
		["Physical", ["hgt", "stre", "endu"]],
	],
	RB: [
		["Running", ["elu", "bsc", "spd", "stre"]],
		["Receiving", ["rtr", "hnd"]],
		["Blocking", ["pbk"]],
		["Physical", ["hgt", "endu"]],
	],
	WR: [
		["Receiving", ["rtr", "hnd"]],
		["After the catch", ["spd", "elu", "bsc"]],
		["Physical", ["hgt", "stre", "endu"]],
	],
	TE: [
		["Receiving", ["rtr", "hnd"]],
		["Blocking", ["rbk", "pbk"]],
		["Physical", PHYSICAL_RATINGS],
	],
	OL: [
		["Blocking", ["pbk", "rbk"]],
		["Physical", ["stre", "hgt", "spd", "endu"]],
	],
	DL: [
		["Pass rush", ["prs"]],
		["Run defense", ["rns", "tck"]],
		["Physical", ["stre", "spd", "hgt", "endu"]],
	],
	LB: [
		["Run defense", ["rns", "tck"]],
		["Coverage", ["pcv"]],
		["Pass rush", ["prs"]],
		["Physical", PHYSICAL_RATINGS],
	],
	CB: [
		["Coverage", ["pcv"]],
		["Tackling", ["tck"]],
		["Physical", PHYSICAL_RATINGS],
	],
	S: [
		["Coverage", ["pcv"]],
		["Run defense", ["tck", "rns"]],
		["Physical", PHYSICAL_RATINGS],
	],
	K: [["Kicking", ["kac", "kpw"]]],
	P: [["Punting", ["pac", "ppw"]]],
};

export type KitKey =
	| "jersey"
	| "yoke"
	| "trim"
	| "num"
	| "numOut"
	| "pants"
	| "pstripe"
	| "pstripe2"
	| "sock"
	| "sock2"
	| "shoe"
	| "glove"
	| "sleeve";

export type TeamStyle = {
	sleeve?: "double" | "band" | "solid";
	pants?: "tri" | "single" | "double" | "none";
	sock?: "stripe";
};

export type TeamIdentity = {
	id: string;
	abbr: string;
	city: string;
	name: string;
	st: TeamStyle;
	p: string;
	s: string;
	helmet: string;
	hs: string;
	mask: string;
	hp: string;
	dc: [string, string];
	he?: string;
	uniform?: [Partial<Record<KitKey, string>>, Partial<Record<KitKey, string>>];
	decal?: "both" | "right" | "none";
	mirror?: boolean;
	facesLeft?: boolean;
	tint?: string;
};

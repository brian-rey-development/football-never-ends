// Written by tools/blender/build.py. Do not edit.
export const CLIPS = {
	jog: {
		duration: 0.7333333333333333,
		speed: 4.08737051250595,
		strike: 0.273,
	},
	sprint: {
		duration: 0.5,
		speed: 5.848190486431122,
		strike: 0.867,
	},
	carry: {
		duration: 0.5,
		speed: 5.848190486431122,
		strike: 0.867,
	},
	idle: {
		duration: 2.8,
		speed: 0,
	},
	stance: {
		duration: 2.0,
		speed: 0,
	},
	block: {
		duration: 0.9,
		speed: 0,
	},
	throw: {
		duration: 1.3,
		speed: 0,
		event: 0.52,
	},
	catch: {
		duration: 1.5,
		speed: 0,
		event: 0.62,
		hands: ["left", "right"],
		tuck: [0.95, 1.5],
		from: [0.0, -1.0, -17.0],
	},
	tackle: {
		duration: 2.0,
		speed: 0,
		event: 0.18,
	},
	tackled: {
		duration: 2.0,
		speed: 0,
		event: 0.0,
	},
	stance2: {
		duration: 2.0,
		speed: 0,
	},
	ready: {
		duration: 2.0,
		speed: 0,
	},
	huddle: {
		duration: 2.0,
		speed: 0,
	},
	stanceQB: {
		duration: 2.0,
		speed: 0,
	},
	stanceGun: {
		duration: 2.0,
		speed: 0,
	},
	qbSet: {
		duration: 2.0,
		speed: 0,
	},
	cradle: {
		duration: 2.0,
		speed: 0,
	},
	kneel: {
		duration: 2.0,
		speed: 0,
	},
	hold: {
		duration: 2.0,
		speed: 0,
	},
	celebrate: {
		duration: 0.9,
		speed: 0,
	},
	kick: {
		duration: 1.2,
		speed: 0,
		event: 0.23333333333333334,
	},
	punt: {
		duration: 1.0,
		speed: 0,
		event: 0.26666666666666666,
	},
	fallForward: {
		duration: 2.0,
		speed: 0,
		event: 0.0,
	},
	miss: {
		duration: 1.3,
		speed: 0,
		event: 0.16,
	},
	getUpFront: {
		duration: 0.9,
		speed: 0,
	},
	getUpBack: {
		duration: 0.9,
		speed: 0,
	},
	walk: {
		duration: 1.0,
		speed: 1.4895662069320679,
		strike: 0.967,
	},
	backpedal: {
		duration: 0.5333333333333333,
		speed: 2.73089662194252,
	},
	shuffleLeft: {
		duration: 0.4666666666666667,
		speed: 0.6495767086744308,
	},
	shuffleRight: {
		duration: 0.4666666666666667,
		speed: 0.6495767086744308,
	},
	catchRun: {
		duration: 2.0,
		speed: 5.848190486431122,
		event: 0.8,
		hands: ["left", "right"],
		tuck: [0.9, 1.2],
		from: [-7.0, -1.0, -13.0],
	},
	oneHand: {
		duration: 2.0,
		speed: 5.848190486431122,
		event: 0.8,
		hands: ["right"],
		tuck: [0.95, 1.35],
		from: [-2.0, -2.0, -15.0],
	},
} as const;

export const TACKLE_SPACING = {
	step: 0.1,
	front: [
		0.53, 0.493, 0.482, 0.468, 0.512, 0.602, 0.662, 0.661, 0.66, 0.66, 0.66,
		0.659, 0.659, 0.658, 0.657, 0.657, 0.656, 0.656, 0.655, 0.655, 0.655,
	],
	behind: [
		-0.465, -0.514, -0.534, -0.555, -0.583, -0.599, -0.598, -0.596, -0.595,
		-0.595, -0.595, -0.594, -0.594, -0.593, -0.592, -0.592, -0.591, -0.591,
		-0.591, -0.591, -0.591,
	],
} as const;

export const KIT_CELLS = [
	"skin",
	"lips",
	"eye",
	"bicep",
	"forearm",
	"wristTape",
	"glove",
	"gloveTrim",
	"sleeve",
	"sleeveStripe",
	"sleeveGap",
	"sleeveCuff",
	"collar",
	"belt",
	"buckle",
	"pants",
	"pantsStripe",
	"pantsStripeEdge",
	"towel",
	"sock",
	"sockBand",
	"sockLow",
	"shoe",
	"shoeTrim",
	"sole",
	"cleat",
	"shoeSwoosh",
	"shoeCollar",
	"swoosh",
	"swooshPants",
	"swooshGlove",
	"mask",
	"strap",
	"bumper",
	"dark",
	"pad",
] as const;

export const KIT_GRID = 8;

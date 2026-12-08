import type { CompositeRating } from "@fne/football/sim";

// Mean and deviation of each composite among the starters at a position, measured on five generated leagues of 32 teams
export type NormPosition =
	| "QB"
	| "RB"
	| "WR"
	| "TE"
	| "OL"
	| "DL"
	| "LB"
	| "CB"
	| "S";

type Norm = readonly [mean: number, deviation: number];

export type RatedComposite = Extract<
	CompositeRating,
	| "passingAccuracy"
	| "catching"
	| "rushing"
	| "passBlocking"
	| "runBlocking"
	| "passRushing"
	| "runStopping"
	| "tackling"
	| "passCoverage"
	| "kickingAccuracy"
	| "speed"
	| "passingDeep"
	| "passingVision"
	| "avoidingSacks"
	| "gettingOpen"
>;

export const RATING_NORMS: Record<
	NormPosition,
	Record<RatedComposite, Norm>
> = {
	QB: {
		passingAccuracy: [0.688, 0.127],
		catching: [0.273, 0.111],
		rushing: [0.337, 0.108],
		passBlocking: [0.264, 0.073],
		runBlocking: [0.27, 0.071],
		passRushing: [0.264, 0.055],
		runStopping: [0.211, 0.051],
		tackling: [0.156, 0.06],
		passCoverage: [0.333, 0.107],
		kickingAccuracy: [0.083, 0.082],
		speed: [0.457, 0.171],
		passingDeep: [0.689, 0.114],
		passingVision: [0.57, 0.116],
		avoidingSacks: [0.41, 0.116],
		gettingOpen: [0.299, 0.078],
	},
	RB: {
		passingAccuracy: [0.192, 0.103],
		catching: [0.398, 0.147],
		rushing: [0.65, 0.052],
		passBlocking: [0.287, 0.065],
		runBlocking: [0.323, 0.053],
		passRushing: [0.277, 0.053],
		runStopping: [0.255, 0.043],
		tackling: [0.247, 0.051],
		passCoverage: [0.449, 0.081],
		kickingAccuracy: [0.087, 0.075],
		speed: [0.719, 0.122],
		passingDeep: [0.199, 0.106],
		passingVision: [0.256, 0.106],
		avoidingSacks: [0.465, 0.076],
		gettingOpen: [0.392, 0.116],
	},
	WR: {
		passingAccuracy: [0.226, 0.098],
		catching: [0.755, 0.054],
		rushing: [0.371, 0.091],
		passBlocking: [0.222, 0.063],
		runBlocking: [0.242, 0.063],
		passRushing: [0.269, 0.052],
		runStopping: [0.217, 0.052],
		tackling: [0.17, 0.065],
		passCoverage: [0.359, 0.103],
		kickingAccuracy: [0.074, 0.077],
		speed: [0.519, 0.167],
		passingDeep: [0.211, 0.089],
		passingVision: [0.302, 0.099],
		avoidingSacks: [0.243, 0.092],
		gettingOpen: [0.719, 0.045],
	},
	TE: {
		passingAccuracy: [0.216, 0.095],
		catching: [0.564, 0.133],
		rushing: [0.328, 0.089],
		passBlocking: [0.494, 0.079],
		runBlocking: [0.512, 0.078],
		passRushing: [0.373, 0.052],
		runStopping: [0.33, 0.051],
		tackling: [0.241, 0.06],
		passCoverage: [0.328, 0.112],
		kickingAccuracy: [0.076, 0.088],
		speed: [0.449, 0.168],
		passingDeep: [0.217, 0.088],
		passingVision: [0.317, 0.101],
		avoidingSacks: [0.187, 0.09],
		gettingOpen: [0.528, 0.105],
	},
	OL: {
		passingAccuracy: [0.212, 0.098],
		catching: [0.122, 0.058],
		rushing: [0.261, 0.063],
		passBlocking: [0.666, 0.046],
		runBlocking: [0.636, 0.043],
		passRushing: [0.398, 0.043],
		runStopping: [0.361, 0.038],
		tackling: [0.245, 0.053],
		passCoverage: [0.22, 0.09],
		kickingAccuracy: [0.075, 0.075],
		speed: [0.222, 0.13],
		passingDeep: [0.21, 0.087],
		passingVision: [0.307, 0.098],
		avoidingSacks: [0.186, 0.067],
		gettingOpen: [0.172, 0.049],
	},
	DL: {
		passingAccuracy: [0.249, 0.099],
		catching: [0.15, 0.066],
		rushing: [0.288, 0.061],
		passBlocking: [0.45, 0.043],
		runBlocking: [0.438, 0.04],
		passRushing: [0.629, 0.041],
		runStopping: [0.609, 0.041],
		tackling: [0.395, 0.078],
		passCoverage: [0.255, 0.084],
		kickingAccuracy: [0.078, 0.082],
		speed: [0.292, 0.126],
		passingDeep: [0.239, 0.091],
		passingVision: [0.353, 0.098],
		avoidingSacks: [0.189, 0.069],
		gettingOpen: [0.205, 0.048],
	},
	LB: {
		passingAccuracy: [0.21, 0.102],
		catching: [0.11, 0.066],
		rushing: [0.283, 0.065],
		passBlocking: [0.282, 0.081],
		runBlocking: [0.295, 0.074],
		passRushing: [0.453, 0.088],
		runStopping: [0.473, 0.084],
		tackling: [0.61, 0.057],
		passCoverage: [0.379, 0.098],
		kickingAccuracy: [0.081, 0.078],
		speed: [0.475, 0.14],
		passingDeep: [0.204, 0.091],
		passingVision: [0.271, 0.104],
		avoidingSacks: [0.141, 0.073],
		gettingOpen: [0.165, 0.049],
	},
	CB: {
		passingAccuracy: [0.158, 0.095],
		catching: [0.101, 0.081],
		rushing: [0.384, 0.057],
		passBlocking: [0.174, 0.053],
		runBlocking: [0.221, 0.052],
		passRushing: [0.231, 0.051],
		runStopping: [0.224, 0.05],
		tackling: [0.257, 0.062],
		passCoverage: [0.729, 0.062],
		kickingAccuracy: [0.076, 0.073],
		speed: [0.849, 0.096],
		passingDeep: [0.16, 0.083],
		passingVision: [0.201, 0.093],
		avoidingSacks: [0.113, 0.07],
		gettingOpen: [0.182, 0.067],
	},
	S: {
		passingAccuracy: [0.173, 0.094],
		catching: [0.083, 0.065],
		rushing: [0.392, 0.057],
		passBlocking: [0.222, 0.061],
		runBlocking: [0.263, 0.06],
		passRushing: [0.293, 0.059],
		runStopping: [0.326, 0.069],
		tackling: [0.462, 0.105],
		passCoverage: [0.667, 0.093],
		kickingAccuracy: [0.082, 0.077],
		speed: [0.804, 0.107],
		passingDeep: [0.166, 0.088],
		passingVision: [0.216, 0.103],
		avoidingSacks: [0.134, 0.071],
		gettingOpen: [0.153, 0.061],
	},
};

import type { LogEventType } from "./types/events.ts";

export const categories = {
	award: {
		text: "Awards",
	},
	draft: {
		text: "Draft",
	},
	league: {
		text: "League",
	},
	injury: {
		text: "Injuries",
	},
	playerFeat: {
		text: "Player feats",
	},
	playoffs: {
		text: "Playoffs",
	},
	rare: {
		text: "Rare events",
	},
	transaction: {
		text: "Transactions",
	},
	team: {
		text: "Teams",
	},
};

export const types: Partial<
	Record<
		LogEventType,
		{
			text: string;
			category: keyof typeof categories;
		}
	>
> = {
	injured: {
		text: "Injury",
		category: "injury",
	},
	healed: {
		text: "Recovery",
		category: "injury",
	},
	playerFeat: {
		text: "Player feat",
		category: "playerFeat",
	},
	playoffs: {
		text: "Playoffs",
		category: "playoffs",
	},
	madePlayoffs: {
		text: "Playoffs",
		category: "playoffs",
	},
	freeAgent: {
		text: "Free agent",
		category: "transaction",
	},
	reSigned: {
		text: "Re-signing",
		category: "transaction",
	},
	release: {
		text: "Released",
		category: "transaction",
	},
	retired: {
		text: "Retirement",
		category: "transaction",
	},
	trade: {
		text: "Trade",
		category: "transaction",
	},
	award: {
		text: "Award",
		category: "award",
	},
	hallOfFame: {
		text: "Hall of Fame",
		category: "award",
	},
	retiredJersey: {
		text: "Jersey retirement",
		category: "award",
	},
	ageFraud: {
		text: "Fraud",
		category: "rare",
	},
	sisyphusTeam: {
		text: "Sisyphus mode",
		category: "rare",
	},
	tragedy: {
		text: "Tragic death",
		category: "rare",
	},
	teamContraction: {
		text: "Contraction",
		category: "team",
	},
	teamExpansion: {
		text: "Expansion",
		category: "team",
	},
	teamLogo: {
		text: "New logo",
		category: "team",
	},
	teamRelocation: {
		text: "Relocation",
		category: "team",
	},
	executiveChange: {
		text: "Front office",
		category: "team",
	},
	teamRename: {
		text: "Rename",
		category: "team",
	},
	scoutingReport: {
		text: "Scouting report",
		category: "team",
	},
	gameAttribute: {
		text: "League",
		category: "league",
	},
	draft: {
		text: "Draft",
		category: "draft",
	},
	draftLottery: {
		text: "Draft lottery",
		category: "draft",
	},
	newLeague: {
		text: "New league",
		category: "league",
	},
	luxuryTax: {
		text: "Luxury tax",
		category: "team",
	},
	luxuryTaxDist: {
		text: "Luxury tax dist",
		category: "team",
	},
	minPayroll: {
		text: "Minimum payroll",
		category: "team",
	},
};

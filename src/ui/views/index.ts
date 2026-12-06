import type { ViewId } from "@fne/contract";

// Each screen is its own chunk, loaded when its route is first visited, so the first page does not wait for the code of every other one. Every view ID in routeInfos needs a loader here under its name with the first letter capitalized.
export const viewLoaders: Record<Capitalize<ViewId>, () => Promise<unknown>> = {
	Achievements: async () => (await import("./Achievements/index.tsx")).default,
	AdvancedPlayerSearch: async () =>
		(await import("./AdvancedPlayerSearch/index.tsx")).default,
	AllStar: async () => (await import("./AllStar.tsx")).default,
	AllStarHistory: async () => (await import("./AllStarHistory.tsx")).default,
	AllStarTeams: async () => (await import("./AllStarTeams/index.tsx")).default,
	AutoExpand: async () => (await import("./AutoExpand.tsx")).default,
	AutoRelocate: async () => (await import("./AutoRelocate.tsx")).default,
	AwardRaces: async () => (await import("./AwardRaces/index.tsx")).default,
	AwardSettings: async () =>
		(await import("./AwardSettings/index.tsx")).default,
	AwardsRecords: async () =>
		(await import("./AwardsRecords/index.tsx")).default,
	Coach: async () => (await import("./Coach/index.tsx")).default,
	Coaches: async () => (await import("./Coaches/index.tsx")).default,
	College: async () => (await import("./College/index.tsx")).default,
	CollegeDraftClass: async () =>
		(await import("./CollegeDraftClass.tsx")).default,
	CollegeGame: async () => (await import("./CollegeGame/index.tsx")).default,
	CollegePlayer: async () =>
		(await import("./CollegePlayer/index.tsx")).default,
	CollegeProgram: async () =>
		(await import("./CollegeProgram/index.tsx")).default,
	CollegePrograms: async () => (await import("./CollegePrograms.tsx")).default,
	Colleges: async () => (await import("./Colleges/index.tsx")).default,
	ComparePlayers: async () =>
		(await import("./ComparePlayers/index.tsx")).default,
	Countries: async () => (await import("./Countries.tsx")).default,
	CustomizePlayer: async () =>
		(await import("./CustomizePlayer/index.tsx")).default,
	DailySchedule: async () =>
		(await import("./DailySchedule/index.tsx")).default,
	DangerZone: async () => (await import("./DangerZone/index.tsx")).DangerZone,
	Dashboard: async () => (await import("./Dashboard/index.tsx")).default,
	DefaultNewLeagueSettings: async () =>
		(await import("./DefaultNewLeagueSettings/index.tsx")).default,
	DeleteOldData: async () =>
		(await import("./DeleteOldData/index.tsx")).default,
	Depth: async () => (await import("./Depth/index.tsx")).default,
	Draft: async () => (await import("./Draft/index.tsx")).default,
	DraftBoard: async () => (await import("./DraftBoard/index.tsx")).default,
	DraftHistory: async () => (await import("./DraftHistory/index.tsx")).default,
	DraftLottery: async () => (await import("./DraftLottery/index.tsx")).default,
	DraftPicks: async () => (await import("./DraftPicks/index.tsx")).default,
	DraftScouting: async () =>
		(await import("./DraftScouting/index.tsx")).default,
	DraftTeamHistory: async () =>
		(await import("./DraftTeamHistory/index.tsx")).default,
	EditAwardWinners: async () =>
		(await import("./EditAwardWinners/index.tsx")).default,
	Exhibition: async () => (await import("./Exhibition/index.tsx")).default,
	ExhibitionGame: async () => (await import("./ExhibitionGame.tsx")).default,
	ExpansionDraft: async () =>
		(await import("./ExpansionDraft/index.tsx")).default,
	ExportLeague: async () => (await import("./ExportLeague/index.tsx")).default,
	ExportPlayers: async () =>
		(await import("./ExportPlayers/index.tsx")).default,
	ExportStats: async () => (await import("./ExportStats/index.tsx")).default,
	FantasyDraft: async () => (await import("./FantasyDraft/index.tsx")).default,
	FootballAnalytics: async () =>
		(await import("./FootballAnalytics/index.tsx")).default,
	FreeAgents: async () => (await import("./FreeAgents/index.tsx")).default,
	Frivolities: async () => (await import("./Frivolities/index.tsx")).default,
	FrivolitiesDraftClasses: async () =>
		(await import("./FrivolitiesDraftClasses/index.tsx")).default,
	FrivolitiesDraftPosition: async () =>
		(await import("./FrivolitiesDraftPosition.tsx")).default,
	FrivolitiesJerseyNumbers: async () =>
		(await import("./FrivolitiesJerseyNumbers.tsx")).default,
	FrivolitiesTeamSeasons: async () =>
		(await import("./FrivolitiesTeamSeasons/index.tsx")).default,
	FrivolitiesTrades: async () =>
		(await import("./FrivolitiesTrades/index.tsx")).default,
	FrontOffices: async () => (await import("./FrontOffices.tsx")).default,
	GameLog: async () => (await import("./GameLog/index.tsx")).default,
	GlobalSettings: async () =>
		(await import("./GlobalSettings/index.tsx")).default,
	Gm: async () => (await import("./Gm/index.tsx")).default,
	GmHistory: async () => (await import("./GmHistory/index.tsx")).default,
	GodMode: async () => (await import("./GodMode.tsx")).default,
	HallOfFame: async () => (await import("./HallOfFame/index.tsx")).default,
	HeadToHead: async () => (await import("./HeadToHead/index.tsx")).default,
	HeadToHeadAll: async () =>
		(await import("./HeadToHeadAll/index.tsx")).default,
	History: async () => (await import("./History/index.tsx")).default,
	HistoryAll: async () => (await import("./HistoryAll/index.tsx")).default,
	ImportPlayers: async () =>
		(await import("./ImportPlayers/index.tsx")).default,
	Inbox: async () => (await import("./Inbox/index.tsx")).default,
	Injuries: async () => (await import("./Injuries/index.tsx")).default,
	KeyboardShortcuts: async () =>
		(await import("./KeyboardShortcuts/index.tsx")).default,
	Leaders: async () => (await import("./Leaders/index.tsx")).default,
	LeadersProgressive: async () =>
		(await import("./LeadersProgressive/index.tsx")).default,
	LeadersYears: async () => (await import("./LeadersYears/index.tsx")).default,
	LeagueDashboard: async () =>
		(await import("./LeagueDashboard/index.tsx")).default,
	LeagueFinances: async () =>
		(await import("./LeagueFinances/index.tsx")).default,
	LeagueStats: async () => (await import("./LeagueStats/index.tsx")).default,
	LiveGame: async () => (await import("./LiveGame/index.tsx")).default,
	ManageConfs: async () => (await import("./ManageConfs/index.tsx")).default,
	ManageTeams: async () => (await import("./ManageTeams/index.tsx")).default,
	Message: async () => (await import("./Message/index.tsx")).default,
	Most: async () => (await import("./Most/index.tsx")).default,
	MultiTeamMode: async () => (await import("./MultiTeamMode.tsx")).default,
	NegotiationList: async () =>
		(await import("./NegotiationList/index.tsx")).default,
	NewLeague: async () => (await import("./NewLeague/index.tsx")).default,
	NewTeam: async () => (await import("./NewTeam/index.tsx")).default,
	News: async () => (await import("./News/index.tsx")).default,
	Notes: async () => (await import("./Notes/index.tsx")).default,
	Office: async () => (await import("./Office/index.tsx")).default,
	Player: async () => (await import("./Player/index.tsx")).default,
	PlayerBios: async () => (await import("./PlayerBios/index.tsx")).default,
	PlayerFeats: async () => (await import("./PlayerFeats/index.tsx")).default,
	PlayerGameLog: async () =>
		(await import("./PlayerGameLog/index.tsx")).default,
	PlayerGraphs: async () => (await import("./PlayerGraphs/index.tsx")).default,
	PlayerRatingDists: async () =>
		(await import("./PlayerRatingDists/index.tsx")).default,
	PlayerRatings: async () =>
		(await import("./PlayerRatings/index.tsx")).default,
	PlayerStatDists: async () =>
		(await import("./PlayerStatDists/index.tsx")).default,
	PlayerStats: async () => (await import("./PlayerStats/index.tsx")).default,
	Playoffs: async () => (await import("./Playoffs/index.tsx")).default,
	PowerRankings: async () =>
		(await import("./PowerRankings/index.tsx")).default,
	ProtectPlayers: async () =>
		(await import("./ProtectPlayers/index.tsx")).default,
	Relatives: async () => (await import("./Relatives/index.tsx")).default,
	Roster: async () => (await import("./Roster/index.tsx")).default,
	RosterContinuity: async () =>
		(await import("./RosterContinuity/index.tsx")).default,
	SavedTrades: async () => (await import("./SavedTrades/index.tsx")).default,
	Schedule: async () => (await import("./Schedule/index.tsx")).default,
	ScheduleEditor: async () =>
		(await import("./ScheduleEditor/index.tsx")).default,
	ScheduledEvents: async () =>
		(await import("./ScheduledEvents/index.tsx")).default,
	ScoutingReports: async () => (await import("./ScoutingReports.tsx")).default,
	SeasonPreview: async () =>
		(await import("./SeasonPreview/index.tsx")).default,
	Settings: async () => (await import("./Settings/index.tsx")).default,
	Staff: async () => (await import("./Staff/index.tsx")).default,
	Standings: async () => (await import("./Standings/index.tsx")).default,
	TeamFinances: async () => (await import("./TeamFinances/index.tsx")).default,
	TeamGraphs: async () => (await import("./TeamGraphs/index.tsx")).default,
	TeamHistory: async () => (await import("./TeamHistory/index.tsx")).default,
	TeamRecords: async () => (await import("./TeamRecords/index.tsx")).default,
	TeamStatDists: async () =>
		(await import("./TeamStatDists/index.tsx")).default,
	TeamStats: async () => (await import("./TeamStats/index.tsx")).default,
	Trade: async () => (await import("./Trade/index.tsx")).default,
	TradeProposals: async () =>
		(await import("./TradeProposals/index.tsx")).default,
	TradeSummary: async () => (await import("./TradeSummary/index.tsx")).default,
	TradingBlock: async () => (await import("./TradingBlock/index.tsx")).default,
	TragicDeaths: async () => (await import("./TragicDeaths/index.tsx")).default,
	Training: async () => (await import("./Training/index.tsx")).default,
	Transactions: async () => (await import("./Transactions/index.tsx")).default,
	UpcomingFreeAgents: async () =>
		(await import("./UpcomingFreeAgents/index.tsx")).default,
	WatchList: async () => (await import("./WatchList/index.tsx")).default,
};

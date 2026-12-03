import type { View } from "@fne/contract";

export type Schedule = View<"scheduleEditor">["schedule"];

// Not All-Star Game or Trade Deadline
export type ActualGame = Extract<
	Schedule[number],
	{ type: "completed" | "game" }
>;

export type ScheduleDay = {
	day: number;
	gamesByAwayTid: Record<number, ActualGame>;
	gamesByHomeTid: Record<number, ActualGame>;
	special: "allStarGame" | "tradeDeadline" | undefined;
};

export type Team = View<"scheduleEditor">["teams"][number];

export type SpecialType = "allStarGame" | "tradeDeadline";

export type ScheduleAction =
	| {
			type: "swapHomeAway" | "delete";
			game: ActualGame;
	  }
	| {
			type: "switchAwayTeam";
			away: Team;
			game: ActualGame;
	  }
	| {
			type: "switchHomeTeam";
			home: Team;
			game: ActualGame;
	  }
	| {
			type: "newGame";
			day: number;
			away: Team;
			home: Team;
	  }
	| {
			type: "deleteDay" | "addDay";
			day: number;
	  }
	| {
			type: "dragDay";
			oldDay: number;
			newDay: number;
	  }
	| {
			type: "swapDays";
			day1: number;
			day2: number;
	  }
	| {
			type: "resetSchedule";
			schedule: Schedule;
			dirty: boolean;
	  }
	| {
			type: "clearSchedule";
			maxDayAlreadyPlayed: number;
	  }
	| {
			type: "deleteSpecial";
			special: SpecialType;
	  }
	| {
			type: "placeSpecial";
			special: SpecialType;
			value: number;
	  };

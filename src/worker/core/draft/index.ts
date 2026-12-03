import afterPicks from "./afterPicks.ts";
import deleteLotteryResultIfNoDraftYet from "./deleteLotteryResultIfNoDraftYet.ts";
import genOrder from "./genOrder.ts";
import genOrderFantasy from "./genOrderFantasy.ts";
import {
	enterUndraftedCollegeClass,
	leaveClassesToCollege,
	promoteCollegeClass,
} from "./collegeClasses.ts";
import genPicks from "./genPicks.ts";
import genPlayers from "./genPlayers.ts";
import { restoreGeneratedClasses } from "./restoreGeneratedClasses.ts";
import genPlayersWithoutSaving from "./genPlayersWithoutSaving.ts";
import getOrder from "./getOrder.ts";
import getRookieContractLength from "./getRookieContractLength.ts";
import getRookieSalaries from "./getRookieSalaries.ts";
import {
	getRookieSalary,
	getRookieSalaryByPickNumber,
} from "./getRookieSalary.ts";
import runPicks from "./runPicks.ts";
import { selectPlayer } from "./selectPlayer.ts";

export default {
	afterPicks,
	deleteLotteryResultIfNoDraftYet,
	enterUndraftedCollegeClass,
	genOrder,
	genOrderFantasy,
	genPicks,
	genPlayers,
	restoreGeneratedClasses,
	genPlayersWithoutSaving,
	leaveClassesToCollege,
	getOrder,
	getRookieContractLength,
	getRookieSalaries,
	getRookieSalary,
	getRookieSalaryByPickNumber,
	promoteCollegeClass,
	runPicks,
	selectPlayer,
};

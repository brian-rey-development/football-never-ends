import { profileStatus } from "./status.ts";
import { PLAYER } from "../../../common/constants.ts";
import { owedThroughOnRelease } from "../../../common/contractGuarantees.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import { contractLedger } from "../../../common/contractLedger.ts";
import { type ProfileAvailability, type ProfileContract } from "@fne/football";
import { getInjurySeverity } from "@fne/football/scouting";
import type { Player } from "../../../common/types/player.ts";
import { getContractForRelease } from "../../core/contract/index.ts";
import g from "../../util/g.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import getPayroll from "../../core/team/getPayroll.ts";

const remainingYears = (p: Player) => {
	const season = g.get("season");
	const contract = getCurrentContract(p);
	if (contract) {
		return contract.amounts
			.map((amount, i) => ({ season: contract.start + i, amount }))
			.filter((year) => year.season >= season);
	}
	const demand = p.contractDemand;
	if (!demand || profileStatus(p.tid) === "prospect") {
		return [];
	}
	return Array.from({ length: demand.exp - season + 1 }, (_, i) => ({
		season: season + i,
		amount: demand.amount,
	}));
};

const capSpace = async () =>
	g.get("salaryCap") - (await getPayroll(g.get("userTid")));

const guaranteeOf = (p: Player): ProfileContract["guarantee"] => {
	const contract = getCurrentContract(p);
	if (!contract || contract.guaranteedThrough === undefined) {
		return undefined;
	}
	const startSeason = getContractStartSeason();
	return {
		startSeason,
		through: owedThroughOnRelease(getContractForRelease(contract), startSeason),
	};
};

export const getContract = async (p: Player): Promise<ProfileContract> => {
	const years = remainingYears(p);
	const exp = years.at(-1)?.season;
	const space = await capSpace();
	const onTeam = p.tid === g.get("userTid");
	const firstYear = years[0]?.amount;
	return {
		years,
		ledger: contractLedger(p.contracts, {
			tid: p.tid,
			now: getContractStartSeason(),
		}),
		salaryCap: g.get("salaryCap"),
		exp,
		freeAgentAge: exp !== undefined ? exp + 1 - p.born.year : undefined,
		asking: profileStatus(p.tid) === "freeAgent",
		guarantee: guaranteeOf(p),
		capSpace: space,
		capAfter:
			!onTeam && p.tid !== PLAYER.RETIRED && firstYear !== undefined
				? space - firstYear
				: undefined,
	};
};

const missedBySeason = (p: Player) => {
	const bySeason = new Map<number, number>();
	for (const injury of p.injuries) {
		bySeason.set(
			injury.season,
			(bySeason.get(injury.season) ?? 0) + injury.games,
		);
	}
	return [...bySeason].map(([season, games]) => ({ season, games }));
};

export const getAvailability = (p: Player): ProfileAvailability => {
	const last = p.injuries.at(-1);
	return {
		gamesRemaining: p.injury.gamesRemaining,
		missedBySeason: missedBySeason(p),
		injuryType: p.injury.gamesRemaining > 0 ? p.injury.type : undefined,
		gamesMissedCareer: p.injuries.reduce(
			(total, injury) => total + injury.games,
			0,
		),
		careerInjuries: p.injuries.length,
		lastInjury: last
			? {
					type: last.type,
					season: last.season,
					games: last.games,
					severity: getInjurySeverity(last.games, g.get("numGames")),
				}
			: undefined,
	};
};

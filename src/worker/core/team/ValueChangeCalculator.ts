import { PUBLIC_TID } from "@fne/football/scouting";
import { idb } from "../../db/idb.ts";
import local from "../../util/local.ts";
import { loadTraitContext } from "../executive/gm/index.ts";
import type { TraitContext } from "../executive/index.ts";
import {
	createTeamPerception,
	type Perception,
} from "../player/teamPerception.ts";
import type { Player } from "../../../common/types/player.ts";
import updateOvrMeanStd from "../player/updateOvrMeanStd.ts";
import { loadScoutingLevels } from "../scouting/estimate/levels.ts";
import getPickValues from "../trade/getPickValues.ts";
import { getEstPicks } from "./valueChange/estPicks.ts";
import { getPicks } from "./valueChange/pickAssets.ts";
import { getPlayers } from "./valueChange/playerAssets.ts";
import {
	RISK_AVERSION,
	scaleRiskAversion,
} from "./valueChange/riskAversion.ts";
import { sumValues } from "./valueChange/sumValues.ts";
import {
	computeTeamOvrs,
	loadPlayersByTid,
	reusableOvrs,
} from "./valueChange/teamOvrs.ts";
import type {
	Asset,
	Perceive,
	PlayerAssetInputs,
	ToUpdate,
	ValueChangeCache,
} from "./valueChange/types.ts";

type EvaluateInputs = {
	tid: number;
	pidsAdd: number[];
	pidsRemove: number[];
	dpidsAdd: number[];
	dpidsRemove: number[];
	tradingPartnerTid: number | undefined;
};

type AssetInputs = EvaluateInputs & {
	cache: ValueChangeCache;
	perceive: PlayerAssetInputs["perceive"];
	riskAversion: PlayerAssetInputs["riskAversion"];
	teamTraits: PlayerAssetInputs["teamTraits"];
};

// Get value and skills for each player on team or involved in the proposed transaction
const gatherAssets = async (inputs: AssetInputs) => {
	const add: Asset[] = [];
	const remove: Asset[] = [];
	await getPlayers({ add, remove, ...inputs });
	await getPicks({ add, remove, ...inputs });
	return { add, remove };
};

const getStrategy = async (tid: number) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("Invalid team");
	}
	return t.strategy;
};

// tradingPartnerTid is currently just used to determine if this is a trade with the user, so additional fuzz can be applied
export class ValueChangeCalculator {
	private cache: ValueChangeCache | undefined;

	// Evaluations of one calculator run concurrently, and they must all wait for the same first initialization
	private initPromise: Promise<ValueChangeCache> | undefined;

	// Shared by every evaluation of this calculator, so a (team, player) pair is estimated once per operation
	private perceive: Perceive | undefined;

	private consensus: Perceive | undefined;

	// Less precise draft pick values, for when speed matters more
	private quick: boolean;

	private riskAversion: number;

	private traits: TraitContext | undefined;

	private traitsPromise: Promise<TraitContext> | undefined;

	private toUpdate: ToUpdate = {
		draft: true,
		teams: "all",
	};

	// riskAversion defaults to none in quick mode, because the uncertainty of every candidate asset is the slowest part of a valuation and AI-to-AI trades run every day
	constructor({
		quick = false,
		riskAversion = quick ? 0 : RISK_AVERSION,
		traits,
	}: { quick?: boolean; riskAversion?: number; traits?: TraitContext } = {}) {
		this.quick = quick;
		this.riskAversion = riskAversion;
		this.traits = traits;
	}

	// Loaded on first use and kept for the life of the calculator, because evaluations run thousands of times per day and GMs change rarely
	getTraits() {
		this.traitsPromise ??= this.traits
			? Promise.resolve(this.traits)
			: loadTraitContext();
		return this.traitsPromise;
	}

	private async init() {
		await updateOvrMeanStd();
		this.perceive = createTeamPerception(
			local.playerOvrMean,
			local.playerOvrStd,
			{ ovrs: false },
		);
		this.consensus = createTeamPerception(
			local.playerOvrMean,
			local.playerOvrStd,
		);
		await loadScoutingLevels([PUBLIC_TID]);
		return this.getUpdatedCache();
	}

	private async getReady() {
		if (!this.cache) {
			this.initPromise ??= this.init().catch((error: unknown) => {
				this.initPromise = undefined;
				throw error;
			});
			this.cache = await this.initPromise;
		} else if (this.toUpdate.draft || this.toUpdate.teams) {
			this.cache = await this.getUpdatedCache();
		}

		return { cache: this.cache, perceive: this.perceive! };
	}

	// What team tid believes about player p, for callers outside evaluate that need to rank players the same way a trade evaluation would
	async getPerception(tid: number, p: Player): Promise<Perception> {
		const { perceive } = await this.getReady();
		await loadScoutingLevels([tid]);
		return perceive(tid, p);
	}

	private async getUpdatedCache() {
		const toUpdate = { ...this.toUpdate };
		this.toUpdate = { draft: false, teams: false };

		const estValues =
			toUpdate.draft || !this.cache
				? await getPickValues()
				: this.cache.estValues;

		if (!toUpdate.teams && this.cache) {
			return { ...this.cache, estValues };
		}
		return { ...(await this.buildTeamCache(toUpdate.teams)), estValues };
	}

	private async buildTeamCache(teamsToUpdate: ToUpdate["teams"]) {
		const consensus = this.consensus!;
		const reuse = reusableOvrs(this.cache, teamsToUpdate);
		const teamOvrs = computeTeamOvrs(
			await loadPlayersByTid(),
			consensus,
			reuse,
		);

		return {
			...(await getEstPicks(teamOvrs)),
			currentFirstRoundPickProbs: undefined,
			quick: this.quick,
			consensus,
			teamOvrs,
		};
	}

	invalidateCache(toUpdate: Partial<ToUpdate>) {
		// Merge with existing this.toUpdate - probably never matters vs overwriting, but just to be sure
		if (toUpdate.draft !== undefined) {
			this.toUpdate.draft = this.toUpdate.draft || toUpdate.draft;
		}
		if (toUpdate.teams === "all") {
			this.toUpdate.teams = "all";
		} else if (Array.isArray(toUpdate.teams)) {
			if (Array.isArray(this.toUpdate.teams)) {
				this.toUpdate.teams = Array.from(
					new Set([...this.toUpdate.teams, ...toUpdate.teams]),
				);
			} else if (this.toUpdate.teams === false) {
				this.toUpdate.teams = toUpdate.teams;
			}
		}
	}

	async evaluate(inputs: EvaluateInputs): Promise<number> {
		const { tid } = inputs;
		const { cache, perceive } = await this.getReady();
		await loadScoutingLevels([tid]);

		const strategy = await getStrategy(tid);
		const teamTraits = (await this.getTraits()).forTeam(tid);
		const riskAversion = scaleRiskAversion(this.riskAversion, teamTraits);
		const context = { ...inputs, cache, perceive, riskAversion, teamTraits };
		const { add, remove } = await gatherAssets(context);

		const valuesAdd = sumValues(add, strategy, tid, "add", teamTraits);
		const valuesRemove = sumValues(remove, strategy, tid, "remove", teamTraits);
		return valuesAdd - valuesRemove;
	}
}

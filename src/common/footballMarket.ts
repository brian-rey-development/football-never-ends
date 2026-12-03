import type { Range } from "@fne/kernel";
import type { ScoutingStatus, RosterInjury, RosterSlot } from "@fne/football";
import type { MoodTrait } from "./types/player.ts";
import type { Phase } from "./types/phase.ts";

export type MarketMood = {
	willing: boolean;
	probWilling: number;
	traits: MoodTrait[];
};

export type MarketSigning = { tid: number; phase: Phase };

export type MarketPlayer = {
	pid: number;
	name: string;
	pos: string;
	age: number;
	tid: number;
	ovr: Range;
	pot: Range | undefined;
	injury: RosterInjury | undefined;
	watch: boolean;
	lastSeason: number | undefined;
	gp: number;
	av: number;
	keyStats: string;
	asking: number;
	exp: number;
	mood: MarketMood | undefined;
	currentMood: MarketMood | undefined;
	salary: number | undefined;
	rookie: boolean;
	signing: MarketSigning | undefined;
	// Undefined when the user can't scout him at all: his own player, or scouting is off
	scouting: ScoutingStatus | undefined;
};

export type FootballMarket = {
	players: MarketPlayer[];
	positions: RosterSlot[];
};

export type NegotiationEstimate = Pick<MarketPlayer, "pos" | "ovr" | "pot">;

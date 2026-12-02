import type { Range } from "@fne/kernel";
import type { FaceConfig } from "facesjs";
import type { RosterInjury, RosterSlot } from "./roster.ts";

export type TradePlayer = {
	pid: number;
	name: string;
	pos: string;
	jerseyNumber: string | undefined;
	imgURL: string | undefined;
	face: FaceConfig | undefined;
	age: number;
	ovr: Range;
	pot: Range | undefined;
	injury: RosterInjury | undefined;
	watch: boolean;
	lastSeason: number | undefined;
	gp: number;
	av: number;
	keyStats: string;
	amount: number;
	exp: number;
	untradable: string | undefined;
	included: boolean;
	excluded: boolean;
};

export type TradeGm = {
	eid: number;
	firstName: string;
	lastName: string;
	gender: "male" | "female";
};

export type FootballTrade = {
	user: TradePlayer[];
	other: TradePlayer[];
	positions: RosterSlot[];
	otherGm: TradeGm | undefined;
};

export type FootballTradingBlock = {
	players: TradePlayer[];
	positions: RosterSlot[];
};

import type { Position, Scheme } from "./base.ts";

/* ------- roster ------- */

/* Counting stats per player, built by newPS */
interface PlayerStats {
	patt: number; // pass attempts
	pcmp: number; // completions
	pyds: number;
	ptd: number;
	pint: number; // interceptions thrown
	ratt: number; // rush attempts
	ryds: number;
	rtd: number;
	rec: number;
	recyds: number;
	rectd: number;
	tgt: number;
	tkl: number;
	sack: number;
	int: number; // interceptions made
	fgm: number;
	fga: number;
	xpm: number;
	xpa: number;
	punts: number;
	puntyds: number;
}

/* Counting stats per team, built by newTS */
export interface TeamStats {
	plays: number;
	yds: number;
	pass: number; // passing yards
	rush: number; // rushing yards
	fd: number; // first downs
	to: number; // turnovers
	punts: number;
	sacked: number;
	t3a: number; // third down attempts
	t3c: number; // third down conversions
	top: number; // time of possession in seconds
}

/* Player as built by makeTeam. Ratings are 0..1 except spd (yards per second). */
export interface PlayerInfo {
	pos: Position;
	num: number; // jersey number
	name: string;
	short: string; // "M. Hale"
	last: string;
	spd: number;
	thr: number; // throwing
	hands: number;
	elu: number; // elusiveness
	blk: number; // blocking
	shed: number; // shedding blocks
	tkl: number; // tackling
	cov: number; // coverage
	kick: number;
	tone: number; // skin tone index 0..2
	s: PlayerStats;
	team: Team;
}

interface OffensePlayers {
	QB: PlayerInfo;
	RB: PlayerInfo;
	FB: PlayerInfo;
	WR1: PlayerInfo;
	WR2: PlayerInfo;
	WR3: PlayerInfo;
	TE: PlayerInfo;
	LT: PlayerInfo;
	LG: PlayerInfo;
	C: PlayerInfo;
	RG: PlayerInfo;
	RT: PlayerInfo;
}

interface DefensePlayers {
	DE1: PlayerInfo;
	DT1: PlayerInfo;
	DT2: PlayerInfo;
	DE2: PlayerInfo;
	LB1: PlayerInfo;
	LB2: PlayerInfo;
	LB3: PlayerInfo;
	CB1: PlayerInfo;
	CB2: PlayerInfo;
	NB: PlayerInfo; // nickel back
	FS: PlayerInfo;
	SS: PlayerInfo;
}

/* Team config passed in cfg.home and cfg.away */
export interface TeamConfig {
	city: string;
	name: string;
	abbr: string;
	seed?: number; // when set, the roster is generated from its own RNG
	q?: number; // quality offset added to every rating
	scheme?: Scheme;
}

/* makeTeam copies the config fields and adds the roster */
export interface Team extends TeamConfig {
	roster: PlayerInfo[];
	off: OffensePlayers;
	def: DefensePlayers;
	K: PlayerInfo;
	P: PlayerInfo;
}

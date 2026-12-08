import { useEffect, useMemo, useState } from "react";
import type { Sitter } from "@fne/field3d";
import { last } from "@fne/kernel";
import { playersToWatch } from "./matchup.ts";
import type { ExhibitionTeamAndSettings } from "./types.ts";

const MODEL_URL = "/files/player.glb";
const TURN = 0.45;

// The passer in the team's own kit and number
const sitterOf = ({ t }: ExhibitionTeamAndSettings, turn: number): Sitter => {
	const star = playersToWatch(t.players, true)[0];
	const worn = star?.stats.at(-1)?.jerseyNumber ?? star?.jerseyNumber;
	return {
		team: {
			abbr: t.abbrev,
			city: t.region,
			name: t.name,
			colors: t.colors ?? [],
			logoUrl: t.imgURL,
		},
		num: Number(worn ?? 1),
		last: (star?.lastName ?? "").toUpperCase(),
		pos: star ? last(star.ratings).pos : "QB",
		turn,
	};
};

// Stills of a player from each side, drawn by the 3D engine once the page is up. Left then right
export const usePortraits = (
	left: ExhibitionTeamAndSettings | undefined,
	right: ExhibitionTeamAndSettings | undefined,
) => {
	const [shots, setShots] = useState<[string, string]>();
	const sitters = useMemo(
		() =>
			left && right
				? ([sitterOf(left, TURN), sitterOf(right, -TURN)] as const)
				: undefined,
		[left, right],
	);
	useEffect(() => {
		if (!sitters) {
			return undefined;
		}
		let wanted = true;
		import("@fne/field3d")
			.then((engine) => engine.renderPortraits(MODEL_URL, sitters))
			// A machine that cannot draw them still gets the banners
			.then((next) => wanted && setShots(next), console.error);
		return () => {
			wanted = false;
		};
	}, [sitters]);
	return shots;
};

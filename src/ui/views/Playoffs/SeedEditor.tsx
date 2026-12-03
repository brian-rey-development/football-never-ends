import { copy, fill } from "../../copy.ts";
import type { Dispatch, SetStateAction } from "react";
import { Select, type BracketTeam } from "@fne/ui";
import type { PlayoffsView, SeriesTeam } from "./model.ts";

export type TeamToEdit = PlayoffsView["teamsToEdit"][number];

// When seeding is by conference, several teams share a seed, so the conference narrows it to one
const slotTeam = (view: PlayoffsView, teams: TeamToEdit[], team: SeriesTeam) =>
	teams.find(
		(t) => t.seed === team.seed && (!view.playoffsByConf || t.cid === team.cid),
	);

const swapSeeds = (teams: TeamToEdit[], from: TeamToEdit, to: TeamToEdit) =>
	teams.map((t) =>
		t.tid === from.tid
			? { ...t, seed: to.seed }
			: t.tid === to.tid
				? { ...t, seed: from.seed }
				: t,
	);

const optionText = (t: TeamToEdit) =>
	`${t.seed === undefined ? "" : `${t.seed}. `}${t.region} ${t.name} (${t.record})`;

// God Mode seeding: each slot of the first round becomes a picker, and choosing a team swaps the two teams' seeds
export const seedEditor =
	(
		view: PlayoffsView,
		teams: TeamToEdit[],
		setTeams: Dispatch<SetStateAction<TeamToEdit[]>>,
	) =>
	(team: SeriesTeam): Partial<BracketTeam> | undefined => {
		const current = slotTeam(view, teams, team);
		if (!current || team.pendingPlayIn) {
			return undefined;
		}
		const choices = view.playoffsByConf
			? teams.filter((t) => t.cid === current.cid)
			: teams;
		const onChange = (tid: number) => {
			const next = teams.find((t) => t.tid === tid);
			if (next) {
				setTeams((prev) => swapSeeds(prev, current, next));
			}
		};
		return {
			team: {
				abbrev: "",
				imgURL: current.imgURL,
				imgURLSmall: current.imgURLSmall,
			},
			href: undefined,
			title: undefined,
			subject: false,
			name: (
				<Select
					aria-label={fill(copy.playoffs.seedLabel, { seed: team.seed })}
					value={current.tid}
					onChange={(e) => onChange(Number(e.target.value))}
				>
					{choices.map((t) => (
						<option key={t.tid} value={t.tid}>
							{optionText(t)}
						</option>
					))}
				</Select>
			),
		};
	};

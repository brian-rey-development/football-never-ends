import { PHASE } from "../../common/constants.ts";
import { teamSlug as tidSlug } from "../util/links.ts";
import { useLocal } from "../util/local.ts";
import type { TeamInfo } from "../util/teamMark.ts";
import { Select } from "@fne/ui";
import { copy } from "../copy.ts";

export type TeamChoice<T extends string> = { value: T; label: string };

const sortedTeams = (cache: readonly TeamInfo[]) =>
	cache
		.map((t, tid) => ({ tid, name: `${t.region} ${t.name}`, t }))
		.filter(({ t }) => !t.disabled)
		.toSorted((a, b) => a.name.localeCompare(b.name));

// The URL names a team by abbreviation and id, so links stay readable and survive a rename
export const teamSlug = (team: number | string) =>
	typeof team === "number" ? tidSlug(team) : team;

// Pages that draw their own heading pick a team here. Some pages add choices above the teams, such as the whole league or the watch list
export const TeamSelect = <T extends string = never>({
	value,
	onChange,
	extra = [],
}: {
	value: number | NoInfer<T>;
	onChange: (team: number | NoInfer<T>, slug: string) => void;
	extra?: TeamChoice<T>[];
}) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const parse = (raw: string) =>
		extra.find((choice) => choice.value === raw)?.value ?? Number(raw);
	return (
		<Select
			aria-label={copy.terms.team.label}
			value={value}
			onChange={(e) => {
				const team = parse(e.target.value);
				onChange(team, teamSlug(team));
			}}
		>
			{extra.map((choice) => (
				<option key={choice.value} value={choice.value}>
					{choice.label}
				</option>
			))}
			{sortedTeams(teamInfoCache).map(({ tid, name }) => (
				<option key={tid} value={tid}>
					{name}
				</option>
			))}
		</Select>
	);
};

export type TeamFilter = number | "all" | "playoffs" | "watch";

// League-wide player lists filter by one team, the whole league, the teams still in the playoffs or the watch list
export const TeamFilterSelect = ({
	value,
	onChange,
}: {
	value: TeamFilter;
	onChange: (slug: string) => void;
}) => {
	const { phase } = useLocal(["phase"]);
	const extra: TeamChoice<Exclude<TeamFilter, number>>[] = [
		{ value: "all", label: copy.terms.allTeams.label },
		...(phase === PHASE.PLAYOFFS
			? [{ value: "playoffs" as const, label: copy.teamSelect.playoffTeams }]
			: []),
		{ value: "watch", label: copy.teamSelect.watchList },
	];
	return (
		<TeamSelect
			value={value}
			extra={extra}
			onChange={(_, slug) => onChange(slug)}
		/>
	);
};

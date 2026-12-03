import type { ReactNode } from "react";
import { markOfInfo } from "../util/teamMark.ts";
import { useLocal } from "../util/local.ts";
import { playerUrl, teamUrl, type TeamRoute } from "../util/links.ts";
import { TeamLabel, Text } from "@fne/ui";

const joined = (parts: readonly (string | undefined)[]) =>
	parts.filter(Boolean).join(", ");

// A player's name, linked unless he no longer exists, with up to two muted lines: who he is, then what he did
export const PlayerCell = ({
	pid,
	name,
	sub = [],
	detail,
	marks,
	strong,
}: {
	pid: number | undefined;
	name: string;
	sub?: readonly (string | undefined)[];
	detail?: ReactNode;
	marks?: ReactNode;
	strong?: boolean;
}) => {
	const label = strong ? <b>{name}</b> : name;
	const first = joined(sub);
	return (
		<>
			{pid === undefined ? label : <a href={playerUrl(pid)}>{label}</a>}
			{marks}
			{first ? <Text tone="sub">{first}</Text> : null}
			{detail ? <Text tone="sub">{detail}</Text> : null}
		</>
	);
};

type NameStyle = "abbrev" | "region" | "full";

// A team's mark and name, linked to one of its pages. Season pins the link to that year
export const TeamCell = ({
	tid,
	name = "full",
	season,
	route = "roster",
}: {
	tid: number;
	name?: NameStyle | { text: string };
	season?: number;
	route?: TeamRoute | null;
}) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[tid];
	const text =
		typeof name === "object"
			? name.text
			: name === "abbrev"
				? (info?.abbrev ?? "")
				: name === "region"
					? (info?.region ?? "")
					: `${info?.region ?? ""} ${info?.name ?? ""}`.trim();
	return (
		<TeamLabel
			team={markOfInfo(info)}
			name={text}
			href={route === null ? undefined : teamUrl(route, tid, season)}
		/>
	);
};

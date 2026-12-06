import { Pairs, Stack, Text } from "@fne/ui";
import type { LocalStateUI } from "../../../common/types/ui.ts";
import { copy, fill } from "../../copy.ts";
import { PlayerNameLabels } from "../../components/PlayerNameLabels.tsx";
import { type AugmentedScheduledEvent, gameAttributeName } from "./common.tsx";

type TeamInfoCache = LocalStateUI["teamInfoCache"];

type DetailsProps = {
	all: AugmentedScheduledEvent[];
	current: AugmentedScheduledEvent;
	teamInfoCache: TeamInfoCache;
};

const teamInfoKey = (key: string) =>
	Object.entries(copy.scheduledEvents.teamInfoFields).find(
		([field]) => field === key,
	)?.[1] ?? key;

const valueText = (value: unknown) =>
	Array.isArray(value) ? value.join(", ") : String(value);

const findFutureTeam = (all: AugmentedScheduledEvent[], tid: number) => {
	for (const scheduledEvent of all) {
		if (scheduledEvent.type === "expansionDraft") {
			const team = scheduledEvent.info.teams.find((t) => t.tid === tid);
			if (team) {
				return team;
			}
		}
	}
};

const TeamName = ({
	all,
	current,
	teamInfoCache,
}: DetailsProps & { current: { info: { tid: number } } }) => {
	const { tid } = current.info;
	const teamId = (
		<Text tone="sub" as="div">
			{fill(copy.scheduledEvents.teamId, { tid })}
		</Text>
	);

	const cached = teamInfoCache[tid];
	if (cached) {
		return (
			<div>
				{cached.region} {cached.name}
				{teamId}
			</div>
		);
	}

	// A team that does not exist yet comes from an expansion draft in another event
	const future = findFutureTeam(all, tid);
	if (future) {
		return (
			<div>
				{future.region} {future.name} {copy.scheduledEvents.futureExpansionTeam}
				{teamId}
			</div>
		);
	}

	return (
		<Text tone="alert" as="div">
			{copy.scheduledEvents.invalidTeam}
			{teamId}
		</Text>
	);
};

const KeyValues = ({ entries }: { entries: [string, unknown][] }) => (
	<Pairs
		rows={entries.map(([label, value]) => [{ label, value: valueText(value) }])}
	/>
);

export const EventDetails = ({ all, current, teamInfoCache }: DetailsProps) => {
	if (current.type === "contraction") {
		return (
			<TeamName all={all} current={current} teamInfoCache={teamInfoCache} />
		);
	}

	if (current.type === "awards") {
		return current.info.awards.map((award) => award.shortName).join(", ");
	}

	if (current.type === "confsDivs") {
		const { confs, divs } = current.info;
		return (
			<KeyValues
				entries={confs.map((conf) => [
					conf.name,
					divs.filter((div) => div.cid === conf.cid).map((div) => div.name),
				])}
			/>
		);
	}

	if (current.type === "expansionDraft") {
		return (
			<Stack gap="sm">
				{current.info.teams.map((t, i) => (
					<div key={i}>
						{t.region} {t.name}
						{t.tid !== undefined ? (
							<Text tone="sub" as="div">
								{fill(copy.scheduledEvents.teamId, { tid: t.tid })}
							</Text>
						) : null}
					</div>
				))}
			</Stack>
		);
	}

	if (current.type === "gameAttributes") {
		return (
			<KeyValues
				entries={Object.entries(current.info).map(([key, value]) => [
					gameAttributeName(key),
					value,
				])}
			/>
		);
	}

	if (current.type === "teamInfo") {
		return (
			<Stack gap="sm">
				<TeamName all={all} current={current} teamInfoCache={teamInfoCache} />
				<KeyValues
					entries={Object.entries(current.info)
						.filter(([key]) => key !== "tid" && key !== "srID")
						.map(([key, value]) => [teamInfoKey(key), value])}
				/>
			</Stack>
		);
	}

	return (
		<PlayerNameLabels
			pid={current.info.pid}
			skills={current.info.skills}
			legacyName={current.info.name}
		/>
	);
};

import { pct } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import { useState } from "react";
import playThroughInjuriesFactor from "../../../common/playThroughInjuriesFactor.ts";
import { KeyValues, Panel, Select, type StatItem } from "@fne/ui";
import { toWorker } from "../../util/toWorker.ts";

const MAX_GAMES = 10;
const GAME_OPTIONS = Array.from({ length: MAX_GAMES + 1 }, (_, i) => i);

const policyText = (games: number) =>
	games === 0
		? copy.roster.medical.healthyOnly
		: fill(copy.roster.medical.upTo, {
				games: countText(games, copy.players.shared.units.game),
			});

const performanceNote = (games: number) =>
	games === 0
		? undefined
		: fill(copy.roster.medical.performanceNote, {
				share: pct(playThroughInjuriesFactor(games)),
			});

const PolicySelect = ({
	tid,
	playoffs,
	initial,
}: {
	tid: number;
	playoffs: boolean;
	initial: number;
}) => {
	const [value, setValue] = useState(initial);
	return (
		<Select
			aria-label={
				playoffs
					? copy.roster.medical.playoffsPolicy
					: copy.roster.medical.regularPolicy
			}
			value={value}
			onChange={async (e) => {
				const games = Number(e.target.value);
				setValue(games);
				await toWorker("main", "updatePlayThroughInjuries", {
					tid,
					value: games,
					playoffs,
				});
			}}
		>
			{GAME_OPTIONS.map((games) => (
				<option key={games} value={games}>
					{policyText(games)}
				</option>
			))}
		</Select>
	);
};

const item = (
	label: string,
	games: number,
	edit: false | { tid: number; playoffs: boolean },
): StatItem => ({
	label,
	value: edit ? <PolicySelect {...edit} initial={games} /> : policyText(games),
	note: performanceNote(games),
});

// When injured players still suit up, set once for the team instead of on every roster visit
export const MedicalPolicy = ({
	tid,
	policy,
	editable,
}: {
	tid: number;
	policy: { regular: number; playoffs: number };
	editable: boolean;
}) => (
	<Panel title={copy.roster.medical.title}>
		<KeyValues
			items={[
				item(
					copy.terms.regularSeason.label,
					policy.regular,
					editable && { tid, playoffs: false },
				),
				item(
					copy.terms.playoffs.label,
					policy.playoffs,
					editable && { tid, playoffs: true },
				),
			]}
		/>
	</Panel>
);

import { Cluster, FormField, Segmented, Select, Text } from "@fne/ui";
import type { OffenseScheme } from "../../../common/executiveTypes.ts";
import { copy, fill } from "../../copy.ts";
import type { ExhibitionState } from "./useExhibitionState.ts";

const BOOKS = Object.keys(copy.staffTerms.offenseShort) as OffenseScheme[];
const SLOTS = [0, 1] as const;

const teamLabel = (teams: ExhibitionState["teams"], slot: 0 | 1) =>
	teams[slot]?.t.region ??
	(slot === 0 ? copy.exhibition.engine.first : copy.exhibition.engine.second);

const PlaybookSelect = ({
	slot,
	engine,
	setEngine,
	teams,
	simmingGame,
}: ExhibitionState & { slot: 0 | 1 }) => (
	<FormField
		label={fill(copy.exhibition.engine.playbook, {
			team: teamLabel(teams, slot),
		})}
	>
		<Select
			value={engine.playbooks[slot]}
			disabled={simmingGame}
			onChange={(event) => {
				const playbooks: typeof engine.playbooks = [...engine.playbooks];
				playbooks[slot] = event.target.value as OffenseScheme;
				setEngine({ ...engine, playbooks });
			}}
		>
			{BOOKS.map((book) => (
				<option key={book} value={book}>
					{copy.staffTerms.offenseShort[book]}
				</option>
			))}
		</Select>
	</FormField>
);

const SIDES = ["watch", "offense", "defense", "both"] as const;

const WATCHING = { team: 0, side: "watch" } as const;

const CallOptions = ({ engine, setEngine, teams }: ExhibitionState) => {
	const text = copy.exhibition.engine;
	const calls = engine.calls ?? WATCHING;
	return (
		<>
			<Segmented
				label={text.calls}
				value={calls.side}
				onChange={(side) => setEngine({ ...engine, calls: { ...calls, side } })}
				items={SIDES.map((id) => ({ id, label: text.sides[id] }))}
			/>
			{calls.side === "watch" ? null : (
				<Segmented
					label={text.calls}
					value={calls.team === 0 ? "first" : "second"}
					onChange={(id) =>
						setEngine({
							...engine,
							calls: { ...calls, team: id === "first" ? 0 : 1 },
						})
					}
					items={SLOTS.map((slot) => ({
						id: slot === 0 ? "first" : "second",
						label: fill(text.coachFor, { team: teamLabel(teams, slot) }),
					}))}
				/>
			)}
		</>
	);
};

export const EngineOptions = (state: ExhibitionState) => {
	const { engine, setEngine } = state;
	const text = copy.exhibition.engine;
	return (
		<Cluster gap="md">
			<Segmented
				label={text.label}
				value={engine.kind}
				onChange={(kind) => setEngine({ ...engine, kind })}
				items={[
					{ id: "sampled", label: text.sampled },
					{ id: "field", label: text.field },
				]}
			/>
			{engine.kind === "field" ? (
				<>
					{SLOTS.map((slot) => (
						<PlaybookSelect key={slot} slot={slot} {...state} />
					))}
					<CallOptions {...state} />
					<Text tone="sub">{text.fieldNote}</Text>
				</>
			) : null}
		</Cluster>
	);
};

import { useRef } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	DecisionFlowLayout,
	SectionHeading,
	Stack,
	Text,
} from "@fne/ui";
import { getAwardKey } from "../AwardRaces/awards.ts";
import { copy, fill } from "../../copy.ts";
import { resetFileInput } from "../../util/resetFileInput.ts";
import { Documentation } from "./Documentation.tsx";
import { EditSettings } from "./EditSettings.tsx";
import { ImportModal } from "./ImportModal.tsx";
import { Preview } from "./Preview.tsx";
import {
	awardAnchor,
	useAwardSettingsState,
	type AwardSettingsState,
} from "./useAwardSettingsState.ts";

type Props = View<"awardSettings">;

type StateProps = { state: AwardSettingsState };

const FILE_TYPES = ".json,.gz,application/json,application/gzip";

const ImportButton = ({ state }: StateProps) => {
	const input = useRef<HTMLInputElement>(null);
	return (
		<>
			<Button
				variant="quiet"
				busy={state.status !== "idle"}
				onClick={() => input.current?.click()}
			>
				{copy.awardSettings.importSettings}
			</Button>
			<input
				ref={input}
				hidden
				type="file"
				accept={FILE_TYPES}
				onClick={resetFileInput}
				onChange={(event) => {
					const file = event.target.files?.[0];
					if (file) {
						void state.importFile(file);
					}
				}}
			/>
		</>
	);
};

const Toolbar = ({ state }: StateProps) => {
	const idle = state.status === "idle";
	return (
		<Cluster>
			<Button busy={!idle} onClick={state.add}>
				{copy.awardSettings.addAward}
			</Button>
			<Button variant="quiet" busy={!idle} onClick={() => void state.reset()}>
				{copy.awardSettings.resetToDefault}
			</Button>
			<Button variant="quiet" busy={!idle} onClick={state.clear}>
				{copy.awardSettings.clearSettings}
			</Button>
			<Button variant="quiet" busy={!idle} onClick={state.exportAwards}>
				{copy.awardSettings.exportSettings}
			</Button>
			<ImportButton state={state} />
		</Cluster>
	);
};

const SaveButton = ({ state }: StateProps) => (
	<Button
		variant="primary"
		type="submit"
		form={state.formId}
		busy={state.status === "loading" || state.status === "saving"}
	>
		{state.status === "saving"
			? copy.awardSettings.saving
			: copy.awardSettings.save}
	</Button>
);

type GroupProps = StateProps & { index: number; props: Props };

const AwardGroup = ({ index, state, props }: GroupProps) => {
	const row = state.rows[index]!;
	return (
		<section id={awardAnchor(index)}>
			<Stack gap="sm">
				<SectionHeading>
					{row.editing.name || copy.awardSettings.newAward}
				</SectionHeading>
				<EditSettings
					canMoveDown={index < state.rows.length - 1}
					canMoveUp={index > 0}
					disabled={state.status !== "idle"}
					move={(direction) => state.move(index, direction)}
					numGamesPlayoffSeries={props.numGamesPlayoffSeries}
					playoffsByConf={props.playoffsByConf}
					remove={() => state.remove(index)}
					setState={(editing) => state.setEditing(index, editing)}
					state={row.editing}
				/>
				{row.awards.map((award) => (
					<Preview
						key={getAwardKey(award)}
						award={award}
						season={props.season}
						teams={props.teams}
						confs={props.confs}
						divs={props.divs}
						tableName={`award-settings-${getAwardKey(award)}`}
					/>
				))}
			</Stack>
		</section>
	);
};

const AwardSettings = (props: Props) => {
	const state = useAwardSettingsState(props);
	return (
		<>
			<DecisionFlowLayout
				header={{
					title: copy.awardSettings.title,
					context: fill(copy.awardSettings.context, { season: props.season }),
				}}
				title={copy.awardSettings.panel}
				actions={<SaveButton state={state} />}
			>
				<form id={state.formId} onSubmit={(event) => void state.save(event)}>
					<Stack gap="lg">
						<Stack gap="sm">
							<SectionHeading>
								{copy.awardSettings.documentation.title}
							</SectionHeading>
							<Documentation />
						</Stack>
						<Toolbar state={state} />
						{state.rows.map(({ awards }, index) => (
							<AwardGroup
								key={awards[0] ? getAwardKey(awards[0]) : index}
								index={index}
								state={state}
								props={props}
							/>
						))}
						<Text tone={undefined} as="p">
							{copy.awardSettings.consequence}
						</Text>
					</Stack>
				</form>
			</DecisionFlowLayout>
			<ImportModal
				awards={state.importing.awards}
				onCancel={state.closeImport}
				onImport={state.importAwards}
				show={state.importing.show}
			/>
		</>
	);
};

export default AwardSettings;

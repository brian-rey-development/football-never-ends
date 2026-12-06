import { useRef } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	Grid,
	GridColumn,
	Page,
	PageHeader,
	Panel,
	type Span,
} from "@fne/ui";
import { AwardRaceTable } from "../AwardRaces/AwardRaceTable.tsx";
import { getAwardKey, type InputAward } from "../AwardRaces/awards.ts";
import { copy } from "../../copy.ts";
import { resetFileInput } from "../../util/resetFileInput.ts";
import { Documentation } from "./Documentation.tsx";
import { EditSettings } from "./EditSettings.tsx";
import { ImportModal } from "./ImportModal.tsx";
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
				disabled={state.status !== "idle"}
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

const HeaderActions = ({ state }: StateProps) => {
	const idle = state.status === "idle";
	return (
		<Cluster>
			<Button disabled={!idle} onClick={state.add}>
				{copy.awardSettings.addAward}
			</Button>
			<Button disabled={!idle} onClick={() => void state.reset()}>
				{copy.awardSettings.resetToDefault}
			</Button>
			<Button disabled={!idle} onClick={state.clear}>
				{copy.awardSettings.clearSettings}
			</Button>
			<Button disabled={!idle} onClick={state.exportAwards}>
				{copy.awardSettings.exportSettings}
			</Button>
			<ImportButton state={state} />
			<Button
				variant="primary"
				type="submit"
				form={state.formId}
				disabled={state.status === "loading" || state.status === "saving"}
			>
				{state.status === "saving"
					? copy.awardSettings.saving
					: copy.awardSettings.save}
			</Button>
		</Cluster>
	);
};

const spanOf = (award: InputAward): Span => (award.mip ? 9 : 6);

type GroupProps = StateProps & {
	index: number;
	awards: InputAward[];
	props: Props;
};

const AwardGroup = ({ index, awards, state, props }: GroupProps) => {
	const row = state.rows[index]!;
	return awards.map((award, j) => (
		<GridColumn key={getAwardKey(award)} span={spanOf(award)}>
			{j === 0 ? (
				<div id={awardAnchor(index)}>
					<Panel>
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
					</Panel>
				</div>
			) : null}
			<AwardRaceTable
				confs={props.confs}
				divs={props.divs}
				rowsInfo={{ award, season: props.season, teams: props.teams }}
			/>
		</GridColumn>
	));
};

const AwardSettings = (props: Props) => {
	const state = useAwardSettingsState(props);
	return (
		<Page>
			<PageHeader
				title={copy.awardSettings.title}
				actions={<HeaderActions state={state} />}
			/>
			<form id={state.formId} onSubmit={(event) => void state.save(event)}>
				<Grid>
					<Panel span={12} title={copy.awardSettings.documentation.title}>
						<Documentation />
					</Panel>
					{state.rows.map(({ awards }, index) => (
						<AwardGroup
							key={awards[0] ? getAwardKey(awards[0]) : index}
							index={index}
							awards={awards}
							state={state}
							props={props}
						/>
					))}
				</Grid>
			</form>
			<ImportModal
				awards={state.importing.awards}
				onCancel={state.closeImport}
				onImport={state.importAwards}
				show={state.importing.show}
			/>
		</Page>
	);
};

export default AwardSettings;

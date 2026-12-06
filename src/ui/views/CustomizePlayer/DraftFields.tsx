import { FormField, FormGrid, NumberField, Select } from "@fne/ui";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { copy } from "../../copy.ts";
import { bindValue } from "./bindValue.ts";
import type { SectionProps } from "./formState.ts";
import { DRAFT_SLOT, YEAR } from "./limits.ts";
import { TeamOptions } from "./TeamOptions.tsx";
import type { FormPlayer } from "./types.ts";

type InvalidDraftYear = "activeBeforeDraftClass" | "statsBeforeDraftClass";

const getInvalidDraftYear = (
	p: FormPlayer,
	season: number,
	phase: Phase,
): InvalidDraftYear | undefined => {
	if (p.tid === PLAYER.UNDRAFTED) {
		return undefined;
	}
	const draftYear = Number.parseInt(String(p.draft.year));
	if (Number.isNaN(draftYear)) {
		return undefined;
	}
	if (draftYear > season || (draftYear === season && phase < PHASE.DRAFT)) {
		return "activeBeforeDraftClass";
	}
	const firstStatSeason = p.stats.find(
		(row) => row.tid !== PLAYER.DOES_NOT_EXIST,
	)?.season;
	if (firstStatSeason !== undefined && firstStatSeason <= draftYear) {
		return "statsBeforeDraftClass";
	}
	return undefined;
};

type DraftProps = SectionProps & {
	teams: { tid: number; text: string }[];
	season: number;
	phase: Phase;
};

const INVALID_DRAFT_YEAR_COPY = {
	activeBeforeDraftClass: copy.customizePlayer.draftClassFuture,
	statsBeforeDraftClass: copy.customizePlayer.draftClassStats,
};

const DraftClassField = ({
	p,
	godMode,
	handleChange,
	season,
	phase,
}: DraftProps) => {
	const invalidDraftYear = getInvalidDraftYear(p, season, phase);
	return (
		<FormField
			label={copy.customizePlayer.draftClass}
			error={
				invalidDraftYear ? INVALID_DRAFT_YEAR_COPY[invalidDraftYear] : undefined
			}
		>
			<NumberField
				label={copy.customizePlayer.draftClass}
				value={String(p.draft.year)}
				onChange={bindValue(handleChange, "draft", "year")}
				disabled={!godMode}
				{...YEAR}
			/>
		</FormField>
	);
};

const DraftNumberField = ({
	p,
	godMode,
	handleChange,
	field,
	label,
}: SectionProps & { field: "round" | "pick"; label: string }) => {
	const undrafted = String(p.draft.tid) === String(PLAYER.UNDRAFTED);
	return (
		<FormField label={label}>
			<NumberField
				label={label}
				value={String(undrafted ? 0 : p.draft[field])}
				onChange={bindValue(handleChange, "draft", field)}
				disabled={!godMode || undrafted}
				{...DRAFT_SLOT}
			/>
		</FormField>
	);
};

const DraftTeamField = ({ p, godMode, handleChange, teams }: DraftProps) => (
	<FormField label={copy.customizePlayer.draftTeam}>
		<Select
			onChange={handleChange.bind(null, "draft", "tid")}
			value={p.draft.tid}
			disabled={!godMode}
		>
			<option value={PLAYER.UNDRAFTED}>{copy.customizePlayer.undrafted}</option>
			<TeamOptions teams={teams} />
		</Select>
	</FormField>
);

export const DraftFields = (props: DraftProps) => (
	<FormGrid columns={4}>
		<DraftClassField {...props} />
		<DraftNumberField
			{...props}
			field="round"
			label={copy.customizePlayer.draftRound}
		/>
		<DraftNumberField
			{...props}
			field="pick"
			label={copy.customizePlayer.draftPick}
		/>
		<DraftTeamField {...props} />
	</FormGrid>
);

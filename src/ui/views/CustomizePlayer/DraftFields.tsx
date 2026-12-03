import clsx from "clsx";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { copy } from "../../copy.ts";
import type { SectionProps } from "./formState.ts";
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

const DraftClassField = ({
	p,
	godMode,
	handleChange,
	season,
	phase,
}: DraftProps) => {
	const invalidDraftYear = getInvalidDraftYear(p, season, phase);
	return (
		<div className="col-3 mb-3">
			<label className="form-label" htmlFor="customize-player-draft-class">
				{copy.customizePlayer.draftClass}
			</label>
			<input
				id="customize-player-draft-class"
				type="text"
				className={clsx(
					"form-control",
					invalidDraftYear !== undefined ? "is-invalid" : undefined,
				)}
				onChange={handleChange.bind(null, "draft", "year")}
				value={p.draft.year}
				disabled={!godMode}
			/>
			{invalidDraftYear === "activeBeforeDraftClass" ? (
				<div className="invalid-feedback">
					{copy.customizePlayer.draftClassFuture}
				</div>
			) : invalidDraftYear === "statsBeforeDraftClass" ? (
				<div className="invalid-feedback">
					{copy.customizePlayer.draftClassStats}
				</div>
			) : null}
		</div>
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
		<div className="col-3 mb-3">
			<label className="form-label" htmlFor={`customize-player-draft-${field}`}>
				{label}
			</label>
			<input
				id={`customize-player-draft-${field}`}
				type="text"
				className="form-control"
				onChange={handleChange.bind(null, "draft", field)}
				value={undrafted ? 0 : p.draft[field]}
				disabled={!godMode || undrafted}
			/>
		</div>
	);
};

const DraftTeamField = ({ p, godMode, handleChange, teams }: DraftProps) => (
	<div className="col-3 mb-3">
		<label className="form-label" htmlFor="customize-player-draft-team">
			{copy.customizePlayer.draftTeam}
		</label>
		<select
			id="customize-player-draft-team"
			className="form-select"
			onChange={handleChange.bind(null, "draft", "tid")}
			value={p.draft.tid}
			disabled={!godMode}
		>
			<option value={PLAYER.UNDRAFTED}>{copy.customizePlayer.undrafted}</option>
			<TeamOptions teams={teams} />
		</select>
	</div>
);

export const DraftFields = (props: DraftProps) => (
	<>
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
	</>
);

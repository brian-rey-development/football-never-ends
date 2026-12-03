import { copy, fill } from "../../copy.ts";
import { useState } from "react";
import { PHASE } from "../../../common/constants.ts";
import {
	getNextScheduledEventReplacing,
	getScheduledEventPhases,
	getSettingsBeforeScheduledEvent,
	getTeamsAtEndOfScheduledEventPhase,
	getTeamsBeforeScheduledEvent,
	isFutureScheduledEvent,
} from "../../../common/scheduledEvents.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type {
	ScheduledEvent,
	ScheduledEventWithoutKey,
} from "../../../common/types/gameAttributes.ts";
import type { View } from "@fne/contract";
import { toWorker } from "../../util/toWorker.ts";
import {
	type AugmentedScheduledEvent,
	formatPhase,
	formatType,
} from "./common.tsx";
import EditAwardSettings from "./EditAwardSettings.tsx";
import EditConfsDivs from "./EditConfsDivs.tsx";
import EditContraction from "./EditContraction.tsx";
import EditExpansionDraft from "./EditExpansionDraft.tsx";
import EditGameAttributes from "./EditGameAttributes.tsx";
import EditPlayer from "./EditPlayer.tsx";
import EditTeamInfo from "./EditTeamInfo.tsx";
import { Dialog } from "@fne/ui";

export type Editing = {
	type: ScheduledEvent["type"];

	// Undefined when creating a new event
	event: AugmentedScheduledEvent | undefined;
};

const getEvent = <Type extends ScheduledEvent["type"]>(
	editing: Editing,
	type: Type,
) => {
	if (editing.event && editing.event.type !== type) {
		throw new Error("Should never happen");
	}

	return editing.event as
		| Extract<AugmentedScheduledEvent, { type: Type }>
		| undefined;
};

const ScheduledEventEditor = ({
	awards,
	confs,
	current,
	defaultStadiumCapacity,
	divs,
	editing,
	initialSettings,
	numGamesPlayoffSeries,
	onClose,
	playoffsByConf,
	scheduledEvents,
	teams,
}: View<"scheduledEvents"> & {
	editing: Editing;
	onClose: () => void;
}) => {
	const { event, type } = editing;

	const phases = getScheduledEventPhases(type);

	// Default for a new event is the next preseason, which is always in the future
	const [season, setSeason] = useState(
		String(event ? event.season : current.season + 1),
	);
	const [phase, setPhase] = useState<Phase>(
		event ? event.phase : PHASE.PRESEASON,
	);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | undefined>();

	// When saving this event would change or delete other events, the user needs to confirm
	const [needsConfirmation, setNeedsConfirmation] = useState<
		| {
				changes: string[];
				event: ScheduledEventWithoutKey;
		  }
		| undefined
	>();

	const seasonInt = Number.parseInt(season);
	const target = {
		id: event?.id,
		type,
		season: seasonInt,
		phase,
	};

	let seasonPhaseError: string | undefined;
	if (Number.isNaN(seasonInt)) {
		seasonPhaseError = copy.scheduledEvents.editor.invalidSeason;
	} else if (!isFutureScheduledEvent(target, current)) {
		seasonPhaseError = copy.scheduledEvents.editor.mustBeFuture;
	}

	const teamsBefore = getTeamsBeforeScheduledEvent({
		current,
		events: scheduledEvents,
		target,
		teams,
	});
	const settingsBefore = getSettingsBeforeScheduledEvent({
		current,
		events: scheduledEvents,
		settings: {
			awards,
			confs,
			divs,
			numGamesPlayoffSeries,
		},
		target,
	});

	const replacedBy =
		type === "awards" || type === "confsDivs"
			? getNextScheduledEventReplacing({
					events: scheduledEvents,
					target: {
						...target,
						type,
					},
				})
			: undefined;

	const save = async (
		eventToSave: ScheduledEventWithoutKey,
		confirmed: boolean,
	) => {
		setError(undefined);
		setSaving(true);

		try {
			if (!confirmed) {
				const result = await toWorker("main", "upsertScheduledEvent", {
					dryRun: true,
					event: eventToSave,
				});

				if ("error" in result) {
					setError(result.error);
					return;
				}

				if (result.changes.length > 0) {
					setNeedsConfirmation({
						changes: result.changes,
						event: eventToSave,
					});
					return;
				}
			}

			const result = await toWorker("main", "upsertScheduledEvent", {
				dryRun: false,
				event: eventToSave,
			});

			if ("error" in result) {
				setNeedsConfirmation(undefined);
				setError(result.error);
				return;
			}

			onClose();
		} finally {
			setSaving(false);
		}
	};

	const onSave = async (info: ScheduledEvent["info"]) => {
		if (seasonPhaseError !== undefined) {
			setError(seasonPhaseError);
			return;
		}

		const eventToSave = {
			type,
			season: seasonInt,
			phase,
			info,
		} as ScheduledEventWithoutKey;
		if (event) {
			eventToSave.id = event.id;
		}

		await save(eventToSave, false);
	};

	const commonProps = {
		confs: settingsBefore.confs,
		divs: settingsBefore.divs,
		onCancel: onClose,
		onSave,
		saving,
		seasonPhaseInvalid: seasonPhaseError !== undefined,
		setError,
		teams: teamsBefore,
	};

	const large =
		type === "awards" ||
		type === "confsDivs" ||
		type === "expansionDraft" ||
		type === "gameAttributes";

	return (
		<Dialog
			open
			onClose={onClose}
			size={large ? "xl" : "lg"}
			title={fill(
				event
					? copy.scheduledEvents.editor.editTitle
					: copy.scheduledEvents.editor.addTitle,
				{ type: formatType(type).toLowerCase() },
			)}
		>
			{needsConfirmation ? (
				<>
					<p>{copy.scheduledEvents.editor.confirmIntro}</p>
					<ul>
						{needsConfirmation.changes.map((change, i) => (
							<li key={i}>{change}</li>
						))}
					</ul>
					<div className="d-flex gap-2">
						<button
							className="btn btn-secondary ms-auto"
							type="button"
							disabled={saving}
							onClick={() => {
								setNeedsConfirmation(undefined);
							}}
						>
							{copy.scheduledEvents.editor.back}
						</button>
						<button
							className="btn btn-danger"
							type="button"
							disabled={saving}
							onClick={async () => {
								await save(needsConfirmation.event, true);
							}}
						>
							{copy.scheduledEvents.editor.saveAnyway}
						</button>
					</div>
				</>
			) : null}

			{/* Keep the form mounted while confirming, so no state is lost when going back */}
			<div className={needsConfirmation ? "d-none" : undefined}>
				<div className="row">
					<div className="col-6 col-sm-3 mb-3">
						<label className="form-label" htmlFor="scheduled-event-season">
							{copy.terms.season.label}
						</label>
						<input
							id="scheduled-event-season"
							type="text"
							inputMode="numeric"
							className="form-control"
							value={season}
							onChange={(event) => {
								setSeason(event.target.value);
							}}
						/>
					</div>
					<div className="col-6 col-sm-3 mb-3">
						<label className="form-label" htmlFor="scheduled-event-phase">
							{copy.terms.phase.label}
						</label>
						<select
							id="scheduled-event-phase"
							className="form-select"
							value={phase}
							onChange={(event) => {
								setPhase(Number.parseInt(event.target.value) as Phase);
							}}
						>
							{phases.map((phase) => (
								<option key={phase} value={phase}>
									{formatPhase(phase)}
								</option>
							))}
						</select>
					</div>
				</div>
				{seasonPhaseError !== undefined ? (
					<div className="text-danger mb-3">{seasonPhaseError}</div>
				) : null}
				{error !== undefined ? (
					<div className="alert alert-danger">{error}</div>
				) : null}
				{replacedBy ? (
					<div className="text-warning mb-3">
						{fill(copy.scheduledEvents.editor.replacedBy, {
							season: replacedBy.season,
							phase: formatPhase(replacedBy.phase).toLowerCase(),
							what:
								type === "awards"
									? copy.scheduledEvents.editor.awardSettings
									: copy.scheduledEvents.editor.confsDivs,
						})}
					</div>
				) : null}

				{type === "awards" ? (
					<EditAwardSettings
						{...commonProps}
						awards={settingsBefore.awards}
						event={getEvent(editing, "awards")}
						numGamesPlayoffSeries={settingsBefore.numGamesPlayoffSeries}
						playoffsByConf={playoffsByConf}
					/>
				) : null}
				{type === "confsDivs" ? (
					<EditConfsDivs
						{...commonProps}
						event={getEvent(editing, "confsDivs")}
					/>
				) : null}
				{type === "contraction" ? (
					<EditContraction
						{...commonProps}
						event={getEvent(editing, "contraction")}
					/>
				) : null}
				{type === "expansionDraft" ? (
					<EditExpansionDraft
						{...commonProps}
						defaultStadiumCapacity={defaultStadiumCapacity}
						event={getEvent(editing, "expansionDraft")}
					/>
				) : null}
				{type === "gameAttributes" ? (
					<EditGameAttributes
						{...commonProps}
						event={getEvent(editing, "gameAttributes")}
						initialSettings={initialSettings}
						numActiveTeams={
							getTeamsAtEndOfScheduledEventPhase({
								current,
								events: scheduledEvents,
								target,
								teams,
							}).filter((t) => t.active).length
						}
					/>
				) : null}
				{type === "teamInfo" ? (
					<EditTeamInfo
						{...commonProps}
						defaultStadiumCapacity={defaultStadiumCapacity}
						event={getEvent(editing, "teamInfo")}
					/>
				) : null}
				{type === "retirePlayer" || type === "unretirePlayer" ? (
					<EditPlayer {...commonProps} event={getEvent(editing, type)} />
				) : null}
			</div>
		</Dialog>
	);
};

export default ScheduledEventEditor;

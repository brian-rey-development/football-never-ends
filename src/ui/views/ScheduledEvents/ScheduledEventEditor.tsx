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
import {
	Button,
	Dialog,
	FormField,
	FormGrid,
	NumberField,
	Notice,
	Select,
	Stack,
} from "@fne/ui";

// Far enough ahead that no league reaches it, so the field never refuses a real season
const MAX_SEASON = 9999;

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
			footer={
				needsConfirmation ? (
					<>
						<Button
							disabled={saving}
							onClick={() => {
								setNeedsConfirmation(undefined);
							}}
						>
							{copy.scheduledEvents.editor.back}
						</Button>
						<Button
							variant="danger"
							disabled={saving}
							onClick={async () => {
								await save(needsConfirmation.event, true);
							}}
						>
							{copy.scheduledEvents.editor.saveAnyway}
						</Button>
					</>
				) : undefined
			}
		>
			{needsConfirmation ? (
				<Stack>
					<p>{copy.scheduledEvents.editor.confirmIntro}</p>
					<ul>
						{needsConfirmation.changes.map((change, i) => (
							<li key={i}>{change}</li>
						))}
					</ul>
				</Stack>
			) : null}

			{/* Keep the form mounted while confirming, so no state is lost when going back */}
			<div hidden={needsConfirmation !== undefined}>
				<Stack>
					<FormGrid columns={2}>
						<FormField label={copy.terms.season.label}>
							<NumberField
								label={copy.terms.season.label}
								value={season}
								onChange={setSeason}
								min={current.season}
								max={MAX_SEASON}
								step={1}
							/>
						</FormField>
						<FormField label={copy.terms.phase.label}>
							<Select
								aria-label={copy.terms.phase.label}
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
							</Select>
						</FormField>
					</FormGrid>
					{seasonPhaseError !== undefined ? (
						<Notice tone="danger">{seasonPhaseError}</Notice>
					) : null}
					{error !== undefined ? <Notice tone="danger">{error}</Notice> : null}
					{replacedBy ? (
						<Notice tone="warning">
							{fill(copy.scheduledEvents.editor.replacedBy, {
								season: replacedBy.season,
								phase: formatPhase(replacedBy.phase).toLowerCase(),
								what:
									type === "awards"
										? copy.scheduledEvents.editor.awardSettings
										: copy.scheduledEvents.editor.confsDivs,
							})}
						</Notice>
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
				</Stack>
			</div>
		</Dialog>
	);
};

export default ScheduledEventEditor;

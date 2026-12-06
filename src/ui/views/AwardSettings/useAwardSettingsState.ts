import {
	useEffect,
	useEffectEvent,
	useId,
	useState,
	type SubmitEvent,
} from "react";
import type { View, WorkerApi } from "@fne/contract";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import { downloadAwards, readAwardsFile } from "./awardFile.ts";
import {
	awardsToEditingState,
	awardToEditingState,
	editingStatesToAwards,
	type EditingState,
} from "./editingState.ts";
import { showError, showErrors } from "./notifications.tsx";

type Props = View<"awardSettings">;

type Row = ReturnType<typeof awardsToEditingState>[number];

type Status = "loading" | "saving" | "idle";

type Importing = { awards: GameAttributesLeague["awards"]; show: boolean };

const awardsOf = (rows: Row[]) => {
	const result = editingStatesToAwards(rows.map((row) => row.editing));
	if (result.errorMessages) {
		showErrors(result.errorMessages);
		return;
	}
	return result.awards;
};

const uniqueShortName = (shortName: string, taken: Set<string>) => {
	let next = shortName;
	for (let i = 2; taken.has(next); i++) {
		next = `${shortName}${i}`;
	}
	return next;
};

const swapped = (rows: Row[], from: number, to: number) => {
	const a = rows[from];
	const b = rows[to];
	return a && b
		? rows.map((row, i) => (i === from ? b : i === to ? a : row))
		: rows;
};

export const awardAnchor = (index: number) => `award-${index}`;

// The awards being edited, which one the page should scroll to, and what a save, a reset or an import does to them
export const useAwardSettingsState = ({
	awardCandidates,
	baseNewAward,
	errorMessages,
	season,
}: Props) => {
	const [rows, setRows] = useState(() => awardsToEditingState(awardCandidates));
	const [status, setStatus] = useState<Status>("idle");
	const [importing, setImporting] = useState<Importing>({
		awards: [],
		show: false,
	});
	const [scrollTo, setScrollTo] = useState<string | undefined>();
	const { setDirty } = useBlocker();
	const formId = useId();

	useEffect(() => {
		if (scrollTo !== undefined) {
			document.getElementById(scrollTo)?.scrollIntoView({ behavior: "smooth" });
			setScrollTo(undefined);
		}
	}, [scrollTo]);

	const showInitialErrors = useEffectEvent(() => {
		if (errorMessages) {
			showErrors(errorMessages);
		}
	});
	useEffect(() => {
		// In theory new errorMessages could come later, but they'd probably be caught by getAwardCandidates below
		showInitialErrors();
	}, []);

	const edit = (change: (prev: Row[]) => Row[]) => {
		setDirty(true);
		setRows(change);
	};

	const loadCandidates = async (
		request: Parameters<WorkerApi["awardSettings"]["getAwardCandidates"]>[0],
	) => {
		const loaded = await toWorker(
			"awardSettings",
			"getAwardCandidates",
			request,
		);
		if (loaded.errorMessages) {
			showErrors(loaded.errorMessages);
		}
		return awardsToEditingState(loaded.awardCandidates);
	};

	const save = async (event: SubmitEvent) => {
		event.preventDefault();
		setStatus("saving");
		const awards = awardsOf(rows);
		if (awards) {
			await toWorker("main", "updateGameAttributes", { awards });
			// Do this rather than realtimeUpdate in case the number of awards has changed, like from changing the group setting
			setRows(await loadCandidates({ type: "season", season }));
			setDirty(false);
		}
		setStatus("idle");
	};

	const reset = async () => {
		setStatus("loading");
		try {
			setRows(await loadCandidates({ type: "default", season }));
			setDirty(true);
		} catch (error) {
			showError(error);
		} finally {
			setStatus("idle");
		}
	};

	const importFile = async (file: File) => {
		setStatus("loading");
		try {
			const read = await readAwardsFile(file);
			if ("awards" in read) {
				setImporting({ awards: read.awards, show: true });
			} else {
				showErrors(read.errorMessages);
			}
		} catch (error) {
			showError(error);
		} finally {
			setStatus("idle");
		}
	};

	const importAwards = async ({
		awards,
		deleteExisting,
	}: {
		awards: GameAttributesLeague["awards"];
		deleteExisting: boolean;
	}) => {
		try {
			const added = await loadCandidates({ type: "custom", season, awards });
			setRows((prev) => (deleteExisting ? added : [...prev, ...added]));
			setDirty(true);
			setImporting((prev) => ({ ...prev, show: false }));
		} catch (error) {
			showError(error);
		}
	};

	const add = () =>
		edit((prev) => {
			const award = helpers.deepCopy(baseNewAward);
			award.shortName = uniqueShortName(
				award.shortName,
				new Set(prev.map((row) => row.editing.shortName)),
			);
			return [
				...prev,
				{ awards: [award], editing: awardToEditingState(award) },
			];
		});

	return {
		rows,
		formId,
		status,
		importing,
		save,
		reset,
		add,
		importFile,
		importAwards,
		closeImport: () => setImporting((prev) => ({ ...prev, show: false })),
		clear: () => edit(() => []),
		exportAwards: () => {
			const awards = awardsOf(rows);
			if (awards) {
				downloadAwards(awards);
			}
		},
		setEditing: (index: number, editing: EditingState) =>
			edit((prev) =>
				prev.map((row, i) =>
					i === index ? { awards: row.awards, editing } : row,
				),
			),
		remove: (index: number) =>
			edit((prev) => prev.filter((_, i) => i !== index)),
		move: (index: number, direction: -1 | 1) => {
			setScrollTo(awardAnchor(index + direction));
			edit((prev) => swapped(prev, index, index + direction));
		},
	};
};

export type AwardSettingsState = ReturnType<typeof useAwardSettingsState>;

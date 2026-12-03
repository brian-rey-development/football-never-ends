import { copy } from "../copy.ts";
import { richInline } from "../util/richText.tsx";
import { toolPage } from "../components/ToolFrame.tsx";
import { useCallback, useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { PHASE } from "../../common/constants.ts";
import { DataTable } from "../components/DataTable/index.tsx";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import { toWorker } from "../util/toWorker.ts";
import { getCols } from "../util/getCols.ts";
import type { View } from "@fne/contract";
import { shuffle } from "../../common/random.ts";
import type { DataTableRow } from "../components/DataTable/index.tsx";
import { useLocal } from "../util/local.ts";
import { assertDefined } from "../../common/utils.ts";

const FantasyDraft = ({ teams }: View<"fantasyDraft">) => {
	const [sortedTids, setSortedTids] = useState(() => teams.map((t) => t.tid));
	const [starting, setStarting] = useState(false);
	const randomize = useCallback(() => {
		const newSortedTids = [...sortedTids];
		shuffle(newSortedTids);
		setSortedTids(newSortedTids);
	}, [sortedTids]);
	const startDraft = useCallback(() => {
		setStarting(true);
		toWorker("main", "startFantasyDraft", sortedTids);
	}, [sortedTids]);
	useTitleBar({
		hideBar: true,
		title: copy.fantasyDraft.title,
	});

	const { phase, userTids } = useLocal(["phase", "userTids"]);

	if (phase === PHASE.DRAFT) {
		return (
			<>
				<h2>{copy.fantasyDraft.errorHeading}</h2>
				<p>{copy.fantasyDraft.draftInProgress}</p>
			</>
		);
	}

	// Use the result of drag and drop to sort players, before the "official" order comes back as props
	const teamsSorted = sortedTids.map((tid) => {
		const found = teams.find((t) => t.tid === tid);
		assertDefined(found);
		return found;
	});

	const cols = getCols(["#", "Team"]);

	const rows: DataTableRow[] = teamsSorted.map((t, i) => {
		return {
			key: t.tid,
			data: [
				i + 1,
				{
					value: (
						<a href={helpers.leagueUrl(["roster", `${t.abbrev}_${t.tid}`])}>
							{t.region} {t.name}
						</a>
					),
					searchValue: `${t.region} ${t.name}`,
					sortValue: `${t.region} ${t.name}`,
				},
			],
		};
	});

	return (
		<>
			<p>{copy.fantasyDraft.intro}</p>

			<p>{copy.fantasyDraft.fairness}</p>

			<button
				className="btn btn-light-bordered mb-3"
				disabled={starting}
				onClick={randomize}
			>
				{copy.fantasyDraft.randomize}
			</button>

			<DataTable
				cols={cols}
				defaultSort={"disableSort"}
				name="FantasyDraft"
				rows={rows}
				hideAllControls
				hideMenuToo
				nonfluid
				sortableRows={{
					highlightHandle: ({ row }) => userTids.includes(row.key as number),
					onChange: ({ oldIndex, newIndex }) => {
						const newSortedTids = arrayMove(sortedTids, oldIndex, newIndex);
						setSortedTids(newSortedTids);
					},
					onSwap: (index1, index2) => {
						const newSortedTids = [...sortedTids];
						newSortedTids[index1] = sortedTids[index2]!;
						newSortedTids[index2] = sortedTids[index1]!;
						setSortedTids(newSortedTids);
					},
				}}
			/>

			<div className="mb-3">
				<button
					className="btn btn-large btn-success"
					disabled={starting}
					onClick={startDraft}
				>
					{copy.fantasyDraft.start}
				</button>
			</div>

			<span className="text-danger">
				{richInline(copy.fantasyDraft.warning)}
			</span>
		</>
	);
};

export default toolPage(FantasyDraft, {
	context: "Tools",
	title: copy.fantasyDraft.title,
	details: [copy.fantasyDraft.detail],
});

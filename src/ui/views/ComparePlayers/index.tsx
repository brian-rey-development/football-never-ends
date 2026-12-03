import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { PLAYER } from "../../../common/constants.ts";
import { Table, EntityHeader, Page, Panel, Tip, type Column } from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import PlayersForm from "./PlayersForm.tsx";
import { goToComparison } from "./url.ts";
import {
	awardRows,
	bestIndexes,
	bioRows,
	entryLabel,
	ratingRows,
	statRows,
	type CompareRow,
	type CompareView,
	type Entry,
} from "./model.ts";

const PlayerHead = ({ entry }: { entry: Entry }) => (
	<PlayerCell
		pid={entry.p.pid}
		name={fullName(entry.p)}
		sub={[entryLabel(entry)]}
	/>
);

const ValueCell = ({ row, i }: { row: CompareRow; i: number }) => {
	const text = row.cells[i]?.text ?? "";
	return bestIndexes(row).has(i) ? <strong>{text}</strong> : text;
};

const columns = (players: Entry[]): Column<CompareRow>[] => [
	{
		key: "label",
		label: "",
		align: "left",
		cell: (row) => (row.tip ? <Tip tip={row.tip}>{row.label}</Tip> : row.label),
	},
	...players.map((entry, i): Column<CompareRow> => ({
		key: `player-${i}`,
		label: <PlayerHead entry={entry} />,
		cell: (row) => <ValueCell row={row} i={i} />,
	})),
];

// Ratings of a retired player are history, so a challenge without ratings still shows them
const useRows = (view: CompareView) => {
	const { challengeNoRatings, season } = useLocal([
		"challengeNoRatings",
		"season",
	]);
	const hideRatings =
		challengeNoRatings &&
		!view.players.every(({ p }) => p.tid === PLAYER.RETIRED);
	return [
		...bioRows(view, season),
		...(hideRatings ? [] : ratingRows(view)),
		...statRows(view),
		...awardRows(view),
	];
};

// Side by side on every rating, stat and award, with the scouts' ranges for anyone outside your team
const ComparePlayers = (view: CompareView) => {
	useTitleBar({
		title: copy.comparePlayers.pageTitle,
		hideBar: true,
	});
	const rows = useRows(view);
	return (
		<Page>
			<EntityHeader title={copy.comparePlayers.title} />
			<Panel title={copy.terms.players.label}>
				<div className="ds-settings">
					<PlayersForm
						initialAvailablePlayers={view.initialAvailablePlayers}
						players={view.players}
						onSubmit={(infos) => void goToComparison(infos)}
					/>
				</div>
			</Panel>
			{view.players.length > 0 ? (
				<Panel
					title={copy.comparePlayers.comparison}
					meta={copy.comparePlayers.comparisonMeta}
					flush
				>
					<Table
						columns={columns(view.players)}
						rows={rows}
						rowKey={(row) => row.key}
						groupOf={(row) => ({ key: row.group, label: row.group })}
						dense
					/>
				</Panel>
			) : null}
		</Page>
	);
};

export default ComparePlayers;

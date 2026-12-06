import type { ReactNode } from "react";
import { Tip } from "./Tip.tsx";

// A term with a tooltip, such as copy.terms.rosterNeeds, spreads straight into a pair
export type DetailPair = { label: string; value: ReactNode; tip?: string };

// One line of pairs, or several lines when the first of each must start a new row
export type PairRows = DetailPair[] | DetailPair[][];

const isRows = (rows: PairRows): rows is DetailPair[][] =>
	rows.length > 0 && Array.isArray(rows[0]);

const linesOf = (rows: PairRows): DetailPair[][] =>
	isRows(rows) ? rows : [rows as DetailPair[]];

// Facts that need a name, such as College or Drafted, as label and value pairs in rows, spaced apart instead of joined by dots
export const Pairs = ({ rows }: { rows: PairRows }) => (
	<dl className="ds-pairs">
		{linesOf(rows).map((row, i) => (
			<div key={i} className="ds-pairs-row">
				{row.map((pair) => (
					<div key={pair.label} className="ds-pair">
						<dt>
							{pair.tip ? <Tip tip={pair.tip}>{pair.label}</Tip> : pair.label}
						</dt>
						<dd>{pair.value}</dd>
					</div>
				))}
			</div>
		))}
	</dl>
);

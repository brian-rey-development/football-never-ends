export type StatLinePart = { value: string; unit: string };

// Value and unit pairs in columns that start at a common width, so the figures of different rows line up and a long value never runs into its neighbour
export const StatLine = ({ line }: { line: readonly StatLinePart[] }) => (
	<span className="ds-statline">
		{line.map((part) => (
			<span key={part.unit} className="ds-statline-item">
				<b>{part.value}</b>
				<span>{part.unit}</span>
			</span>
		))}
	</span>
);

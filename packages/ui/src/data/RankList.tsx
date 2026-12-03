import clsx from "clsx";
import type { ReactNode } from "react";

export type RankRow = {
	key: string;
	media?: ReactNode;
	name: ReactNode;
	meta?: ReactNode;
	detail?: ReactNode;
	value: ReactNode;
	aside?: ReactNode;
	subject?: boolean;
};

// A ranked list of people or teams. The leader reads first and largest, the chasers carry what separates them from it
export const RankList = ({
	rows,
	label,
}: {
	rows: RankRow[];
	label: string;
}) => (
	<ol className="ds-ranklist" aria-label={label}>
		{rows.map((row, i) => (
			<li
				key={row.key}
				className={clsx(
					"ds-ranklist-row",
					i === 0 && "ds-ranklist-leader",
					row.subject && "ds-ranklist-subject",
				)}
			>
				<span className="ds-ranklist-rank">{i + 1}</span>
				<span className="ds-ranklist-media">{row.media}</span>
				<span className="ds-ranklist-main">
					<span className="ds-ranklist-name">
						{row.name}
						{row.meta ? (
							<span className="ds-ranklist-meta">{row.meta}</span>
						) : null}
					</span>
					{row.detail ? (
						<span className="ds-ranklist-detail">{row.detail}</span>
					) : null}
				</span>
				<span className="ds-ranklist-value">
					{row.value}
					{row.aside ? (
						<span className="ds-ranklist-aside">{row.aside}</span>
					) : null}
				</span>
			</li>
		))}
	</ol>
);

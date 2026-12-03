import clsx from "clsx";
import type { ReactNode } from "react";
import { percentOf, ticks, type Domain } from "./scale.ts";
import { Ticks } from "../data/Bars.tsx";
import { dotDomain, sortByValue, type DotSort } from "./dotPlotMath.ts";

export type DotRow = {
	key: string;
	label: ReactNode;
	value: number;
	subject?: boolean;
	muted?: boolean;
};

export type DotReference = { value: number; label: string };

type Head = { label: ReactNode; dot: ReactNode; value: ReactNode };

type Props = {
	rows: readonly DotRow[];
	domain?: Domain;
	includeZero?: boolean;
	format: (v: number) => string;
	head: Head;
	reference?: DotReference;
	sort?: DotSort;
	label: string;
};

const TICK_COUNT = 4;
const HALF = 50;

const dotClass = (row: DotRow) =>
	clsx(
		"ds-dotplot-dot",
		row.subject && "ds-dotplot-dot-subject",
		row.muted && !row.subject && "ds-dotplot-dot-muted",
	);

const HeadRow = ({
	head,
	reference,
	domain,
}: {
	head: Head;
	reference: DotReference | undefined;
	domain: Domain;
}) => {
	const at = reference ? percentOf(reference.value, domain) : 0;
	return (
		<div className="ds-dotplot-row ds-dotplot-head">
			<span>{head.label}</span>
			<span className="ds-dotplot-track">
				<span className="ds-dotplot-head-cell">{head.dot}</span>
				{reference ? (
					<span className="ds-dotplot-head-plot">
						<span
							className={clsx(
								"ds-dotplot-ref-label",
								at > HALF && "ds-dotplot-ref-label-end",
							)}
							style={{ left: `${at}%` }}
						>
							{reference.label}
						</span>
					</span>
				) : null}
			</span>
			<span className="ds-dotplot-value">{head.value}</span>
		</div>
	);
};

const TickRow = ({
	domain,
	format,
}: {
	domain: Domain;
	format: (v: number) => string;
}) => (
	<div className="ds-dotplot-row" aria-hidden="true">
		<span />
		<span className="ds-dotplot-track">
			<Ticks
				values={ticks(domain, TICK_COUNT)}
				domain={domain}
				format={format}
			/>
		</span>
		<span />
	</div>
);

// Individual values compared on one shared axis: comparable contracts, players on one stat, a ticket price against the league. Each row's figure is printed, and the subject dot is the accent
export const DotPlot = ({
	rows,
	domain,
	includeZero,
	format,
	head,
	reference,
	sort = "desc",
	label,
}: Props) => {
	const dom =
		domain ??
		dotDomain(
			[...rows.map((r) => r.value), ...(reference ? [reference.value] : [])],
			includeZero,
		);
	return (
		<div className="ds-dotplot" role="list" aria-label={label}>
			<HeadRow head={head} reference={reference} domain={dom} />
			{sortByValue(rows, sort).map((row) => (
				<div
					key={row.key}
					role="listitem"
					className={clsx(
						"ds-dotplot-row",
						row.subject && "ds-dotplot-subject",
					)}
				>
					<span className="ds-dotplot-label">{row.label}</span>
					<span className="ds-dotplot-track" aria-hidden="true">
						<span className="ds-dotplot-plot">
							{reference ? (
								<i
									className="ds-dotplot-ref"
									style={{ left: `${percentOf(reference.value, dom)}%` }}
								/>
							) : null}
							<i
								className={dotClass(row)}
								style={{ left: `${percentOf(row.value, dom)}%` }}
							/>
						</span>
					</span>
					<span className="ds-dotplot-value">{format(row.value)}</span>
				</div>
			))}
			<TickRow domain={dom} format={format} />
		</div>
	);
};

import type { CSSProperties } from "react";
import clsx from "clsx";

// An ordinal scale of steps, lowest on the left: the band covers the range a scout can't narrow and the dot sits on the most likely step. Steps count from 1, and the ends name the scale since its steps carry no numbers
export const TierTrack = ({
	steps,
	likely,
	range,
	ends,
	label,
}: {
	steps: number;
	likely: number;
	range: readonly [number, number];
	ends?: readonly [string, string];
	label: string;
}) => {
	const [low, high] = range;
	return (
		<span className="ds-tiers" role="img" aria-label={label}>
			<span
				className="ds-tiers-track"
				style={{ "--ds-steps": steps } as CSSProperties}
			>
				{Array.from({ length: steps }, (_, i) => (
					<i
						key={i}
						className={clsx(i + 1 >= low && i + 1 <= high && "ds-tier-in")}
					/>
				))}
				<b style={{ left: `${((likely - 0.5) / steps) * 100}%` }} />
			</span>
			{ends ? (
				<span className="ds-tiers-ends" aria-hidden="true">
					<span>{ends[0]}</span>
					<span>{ends[1]}</span>
				</span>
			) : null}
		</span>
	);
};

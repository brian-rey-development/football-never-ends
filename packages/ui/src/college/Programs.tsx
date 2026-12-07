import type { ReactNode } from "react";
import { Icon } from "../text/Icon.tsx";

// Stars on one line packed tight, filled up to the count, which the label says in words
export const StarRating = ({
	count,
	max,
	label,
}: {
	count: number;
	max: number;
	label: string;
}) => (
	<span className="cp-stars" role="img" aria-label={label}>
		{Array.from({ length: max }, (_, i) => (
			<Icon key={i} name={i < count ? "starFilled" : "star"} />
		))}
	</span>
);

// A sub line under a program's name in a table cell, which starts where the name does, past its mark
export const UnderMark = ({ children }: { children: ReactNode }) => (
	<span className="ds-sub cp-under-mark">{children}</span>
);

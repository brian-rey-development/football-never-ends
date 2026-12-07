import type { ReactNode } from "react";
import { Button, Cluster, Stack } from "@fne/ui";
import { copy } from "../../copy.ts";

// The controls of a graph page: one row per axis, then the swap and any extra filter. The page itself is an analytics layout, with the one chart above the table of the rows it plots
export const GraphControls = ({
	axes,
	extra,
	onSwap,
}: {
	axes: ReactNode;
	extra?: ReactNode;
	onSwap: () => void;
}) => (
	<Stack gap="sm">
		{axes}
		<Cluster>
			<Button onClick={onSwap}>{copy.terms.swapAxes.label}</Button>
			{extra}
		</Cluster>
	</Stack>
);

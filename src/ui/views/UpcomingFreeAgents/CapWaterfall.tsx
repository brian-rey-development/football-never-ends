import { Panel } from "@fne/ui";
import { Waterfall } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import type { CapPath } from "./capPath.ts";
import { money } from "../../components/domain/money.ts";

const HEIGHT = 240;

// Cap space as it stands, what comes off the payroll when contracts end, and what re-signing the willing players costs
export const CapWaterfall = ({
	path,
	season,
}: {
	path: CapPath;
	season: number;
}) => {
	const text = copy.upcomingFreeAgents.waterfall;
	return (
		<Panel title={fill(text.title, { season })}>
			<Waterfall
				label={text.label}
				start={{ label: text.start, value: path.space }}
				steps={[
					{ key: "expiring", label: text.expiring, delta: path.expiring },
					{ key: "asks", label: text.asks, delta: -path.asks },
				]}
				end={{ label: text.end }}
				format={money}
				yTitle={text.yTitle}
				height={HEIGHT}
			/>
		</Panel>
	);
};

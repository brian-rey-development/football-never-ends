import { Panel } from "@fne/ui";
import { Waterfall } from "@fne/ui";
import { copy } from "../../../copy.ts";
import { money } from "../../../components/domain/money.ts";

const HEIGHT = 260;
const T = copy.designWaterfall;

export const WaterfallDemo = () => (
	<>
		<Panel title={T.capSpace.title} meta={T.capSpace.meta} span={6}>
			<Waterfall
				label={T.capSpace.label}
				start={{ label: T.capSpace.start, value: 18200 }}
				steps={[
					{ key: "expiring", label: T.expiring, delta: 31500 },
					{ key: "resign", label: T.resign, delta: -28000 },
					{ key: "rookies", label: T.rookies, delta: -9100 },
				]}
				end={{ label: T.projected }}
				reference={{ value: 10000, label: T.capSpace.target }}
				format={money}
				yTitle={copy.terms.capSpace.label}
				height={HEIGHT}
			/>
		</Panel>
		<Panel title={T.payroll.title} meta={T.payroll.meta} span={6}>
			<Waterfall
				label={T.payroll.label}
				start={{ label: T.payroll.start, value: 236800 }}
				steps={[
					{ key: "expiring", label: T.expiring, delta: -31500 },
					{ key: "resign", label: T.resign, delta: 28000 },
					{ key: "rookies", label: T.rookies, delta: 9100 },
					{ key: "veterans", label: T.payroll.freeAgents, delta: 14200 },
				]}
				end={{ label: T.projected }}
				reference={{
					value: 255000,
					label: T.payroll.salaryCap,
				}}
				goodWhen="down"
				format={money}
				yTitle={T.payroll.yTitle}
				height={HEIGHT}
			/>
		</Panel>
	</>
);

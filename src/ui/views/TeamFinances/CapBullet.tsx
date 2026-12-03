import { SectionHeading, Stack } from "@fne/ui";
import { Bullet } from "@fne/ui";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { capDomain, capMarkers, payrollTone } from "./capLines.ts";
import { moneyMillions } from "../../components/domain/money.ts";

// Payroll in millions on one track with the floor, cap and tax lines named under it, so the cap status reads without comparing four figures
export const CapBullet = ({ payroll }: { payroll: number }) => {
	const lines = useLocal([
		"salaryCap",
		"salaryCapType",
		"minPayroll",
		"luxuryPayroll",
		"luxuryTax",
	]);
	const markers = capMarkers(lines);
	return (
		<Stack gap="sm">
			<SectionHeading>{copy.teamFinances.capLine.title}</SectionHeading>
			<Bullet
				value={payroll}
				domain={capDomain([payroll], markers)}
				bands={markers.map((m) => m.value)}
				markers={markers}
				showMarkerLabels
				tone={payrollTone(payroll, lines)}
				label={copy.teamFinances.capLine.payroll}
				format={moneyMillions}
			/>
		</Stack>
	);
};

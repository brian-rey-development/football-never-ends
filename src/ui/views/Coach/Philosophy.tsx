import type { View } from "@fne/contract";
import { Pairs, Panel, Split } from "@fne/ui";
import { copy } from "../../copy.ts";
import { Formation } from "./Formation.tsx";

type Props = Pick<View<"coach">, "coach">;

export const Philosophy = ({ coach }: Props) => (
	<Panel title={copy.coach.philosophy.title} span={6}>
		<Split>
			<Pairs
				rows={[
					[
						{
							label: copy.coach.philosophy.offense,
							value: copy.staffTerms.offense[coach.scheme.offense],
						},
					],
					[
						{
							label: copy.coach.philosophy.defense,
							value: copy.staffTerms.defense[coach.scheme.defense],
						},
					],
				]}
			/>
			<Formation scheme={coach.scheme} />
		</Split>
	</Panel>
);

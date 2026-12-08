import type { View } from "@fne/contract";
import { Pairs, Panel, Stack, type DetailPair } from "@fne/ui";
import { copy } from "../../copy.ts";
import { tendencyPairs } from "../../components/tendencyPairs.ts";
import { Formation } from "./Formation.tsx";

type Props = Pick<View<"coach">, "coach" | "tendencies">;

const schemePairs = ({
	offense,
	defense,
}: Props["coach"]["scheme"]): DetailPair[] => [
	...(offense
		? [
				{
					label: copy.coach.philosophy.offense,
					value: copy.staffTerms.offense[offense],
				},
			]
		: []),
	...(defense
		? [
				{
					label: copy.coach.philosophy.defense,
					value: copy.staffTerms.defense[defense],
				},
			]
		: []),
];

export const Philosophy = ({ coach, tendencies }: Props) => (
	<Panel title={copy.coach.philosophy.title}>
		<Stack>
			<Pairs
				rows={[schemePairs(coach.scheme), tendencyPairs(tendencies)].filter(
					(row) => row.length > 0,
				)}
			/>
			<Formation scheme={coach.scheme} />
		</Stack>
	</Panel>
);

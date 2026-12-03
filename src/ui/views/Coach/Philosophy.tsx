import type { View } from "@fne/contract";
import { Panel } from "@fne/ui";
import { copy } from "../../copy.ts";
import { Formation } from "./Formation.tsx";

type Props = Pick<View<"coach">, "coach">;

const Scheme = ({ label, name }: { label: string; name: string }) => (
	<div className="cp-scheme">
		<h3 className="st-eyebrow">{label}</h3>
		<p className="cp-scheme-name">{name}</p>
	</div>
);

export const Philosophy = ({ coach }: Props) => (
	<Panel title={copy.coach.philosophy.title} span={6}>
		<div className="cp-philosophy">
			<div>
				<Scheme
					label={copy.coach.philosophy.offense}
					name={copy.staffTerms.offense[coach.scheme.offense]}
				/>
				<Scheme
					label={copy.coach.philosophy.defense}
					name={copy.staffTerms.defense[coach.scheme.defense]}
				/>
			</div>
			<Formation scheme={coach.scheme} />
		</div>
	</Panel>
);

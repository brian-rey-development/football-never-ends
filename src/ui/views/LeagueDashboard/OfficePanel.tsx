import type { View } from "@fne/contract";
import type { Matter, MatterIcon } from "../../../common/officeTypes.ts";
import { EmptyState, Icon, Panel, TextLink, type IconName } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { copy } from "../../copy.ts";
import { matterText } from "../Office/matterText.ts";
import { OwnerGoals, type Goals } from "./OwnerGoals.tsx";

type Desk = NonNullable<View<"leagueDashboard">["officeDesk"]>;

const MAX_ITEMS = 4;

const ICON: Record<MatterIcon, IconName> = {
	roster: "helmet",
	cap: "finances",
	depth: "playbook",
	contracts: "schedule",
	talks: "negotiation",
	draft: "draft",
	scouting: "scouting",
	needs: "freeAgency",
	mail: "reports",
};

const byUrgency = (a: Matter, b: Matter) => Number(b.urgent) - Number(a.urgent);

const AttentionIcon = ({ matter }: { matter: Matter }) => (
	<span
		className={
			matter.urgent ? "ds-attend-icon ds-alert-text" : "ds-attend-icon"
		}
	>
		<Icon
			name={ICON[matter.icon]}
			label={matter.urgent ? copy.office.matters.urgent : undefined}
		/>
	</span>
);

const AttentionAction = ({
	matter,
	action,
}: {
	matter: Matter;
	action: string;
}) => (
	<TextLink className="ds-attend-go" href={helpers.leagueUrl(matter.link)}>
		{action}
		<Icon name="arrowRight" />
	</TextLink>
);

// The matter and the way to settle it on one line, the fact behind it under them
const AttentionItem = ({ matter }: { matter: Matter }) => {
	const { title, detail, action } = matterText(matter);
	return (
		<li className="ds-attend">
			<AttentionIcon matter={matter} />
			<div className="ds-attend-body">
				<div className="ds-attend-head">
					<strong>{title}</strong>
					<AttentionAction matter={matter} action={action} />
				</div>
				<span className="ds-attend-detail">{detail}</span>
			</div>
		</li>
	);
};

const AttentionList = ({ matters }: { matters: Matter[] }) =>
	matters.length === 0 ? (
		<EmptyState>{copy.office.matters.empty}</EmptyState>
	) : (
		<ul className="ds-attend-list">
			{matters.map((matter) => (
				<AttentionItem key={matter.key} matter={matter} />
			))}
		</ul>
	);

const OfficeLink = () => (
	<TextLink href={helpers.leagueUrl(["office"])}>
		{copy.office.panel.open}
	</TextLink>
);

// What league state asks of the GM, under the same name the office page gives it, each item naming the screen that settles it
export const OfficePanel = ({
	desk,
	goals,
}: {
	desk: Desk;
	goals: Goals | undefined;
}) => (
	<Panel title={copy.office.matters.title} actions={<OfficeLink />}>
		<AttentionList
			matters={desk.matters.toSorted(byUrgency).slice(0, MAX_ITEMS)}
		/>
		{goals ? <OwnerGoals goals={goals} /> : null}
	</Panel>
);

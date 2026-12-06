import type { View } from "@fne/contract";
import type { Matter, MatterIcon } from "../../../common/officeTypes.ts";
import {
	EmptyState,
	Icon,
	Panel,
	Table,
	Text,
	TextLink,
	type Column,
	type IconName,
} from "@fne/ui";
import { PersonLabel } from "../../components/PersonLabel.tsx";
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
	<Text tone={matter.urgent ? "alert" : undefined}>
		<Icon
			name={ICON[matter.icon]}
			label={matter.urgent ? copy.office.matters.urgent : undefined}
		/>
	</Text>
);

const COLUMNS: Column<Matter>[] = [
	{
		key: "matter",
		label: copy.office.matters.columns.matter,
		align: "left",
		fill: true,
		cell: (matter) => (
			<PersonLabel face={<AttentionIcon matter={matter} />}>
				<strong>{matterText(matter).title}</strong>
				<Text tone="sub">{matterText(matter).detail}</Text>
			</PersonLabel>
		),
	},
	{
		key: "next",
		label: copy.office.matters.columns.next,
		align: "left",
		cell: (matter) => (
			<TextLink href={helpers.leagueUrl(matter.link)}>
				{matterText(matter).action}
				<Icon name="arrowRight" />
			</TextLink>
		),
	},
];

const AttentionList = ({ matters }: { matters: Matter[] }) =>
	matters.length === 0 ? (
		<EmptyState>{copy.office.matters.empty}</EmptyState>
	) : (
		<Table
			dense
			columns={COLUMNS}
			rows={matters}
			rowKey={(matter) => matter.key}
		/>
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

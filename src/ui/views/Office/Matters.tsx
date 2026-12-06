import type { Matter, MatterIcon } from "../../../common/officeTypes.ts";
import {
	ActionLink,
	ActionRow,
	ActionRows,
	Cluster,
	EmptyState,
	Tag,
	Icon,
	SheetSection,
	type IconName,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { matterText } from "./matterText.ts";
import { pendingText, urgentCount } from "./model.ts";
import { copy, fill } from "../../copy.ts";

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

const MatterRow = ({ matter }: { matter: Matter }) => {
	const { title, detail, action } = matterText(matter);
	return (
		<ActionRow
			urgent={matter.urgent}
			icon={
				<Icon
					name={matter.urgent ? "alert" : ICON[matter.icon]}
					label={matter.urgent ? copy.office.matters.urgent : undefined}
				/>
			}
			title={title}
			detail={detail}
			action={
				<ActionLink
					href={helpers.leagueUrl(matter.link)}
					urgent={matter.urgent}
				>
					{action}
				</ActionLink>
			}
		/>
	);
};

const PendingMeta = ({ matters }: { matters: Matter[] }) => {
	const urgent = urgentCount(matters);
	return (
		<Cluster gap="xs">
			{urgent > 0 ? (
				<Tag tone="alert">
					{fill(copy.office.matters.urgentCount, { n: urgent })}
				</Tag>
			) : null}
			{pendingText(matters)}
		</Cluster>
	);
};

// What league state asks of the GM right now, urgent first, each one a link to the screen that settles it
export const Matters = ({ matters }: { matters: Matter[] }) => (
	<SheetSection
		title={copy.office.matters.title}
		meta={<PendingMeta matters={matters} />}
	>
		{matters.length === 0 ? (
			<EmptyState>{copy.office.matters.empty}</EmptyState>
		) : (
			<ActionRows>
				{matters.map((matter) => (
					<MatterRow key={matter.key} matter={matter} />
				))}
			</ActionRows>
		)}
	</SheetSection>
);

import type { Matter, MatterIcon } from "../../../common/officeTypes.ts";
import {
	ButtonLink,
	Cluster,
	EmptyState,
	Tag,
	Icon,
	SheetSection,
	type IconName,
	Text,
	TextLink,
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

const MatterAction = ({ matter, action }: { matter: Matter; action: string }) =>
	matter.urgent ? (
		<ButtonLink
			variant="primary"
			className="ds-matter-go"
			href={helpers.leagueUrl(matter.link)}
		>
			{action}
			<Icon name="chevronRight" />
		</ButtonLink>
	) : (
		<TextLink className="ds-matter-go" href={helpers.leagueUrl(matter.link)}>
			{action}
			<Icon name="chevronRight" />
		</TextLink>
	);

const MatterRow = ({ matter }: { matter: Matter }) => {
	const { title, detail, action } = matterText(matter);
	return (
		<li className={matter.urgent ? "ds-matter ds-matter-urgent" : "ds-matter"}>
			<span className="ds-matter-icon">
				<Icon
					name={matter.urgent ? "alert" : ICON[matter.icon]}
					label={matter.urgent ? copy.office.matters.urgent : undefined}
				/>
			</span>
			<span className="ds-matter-text">
				<strong>{title}</strong>
				<Text tone="sub">{detail}</Text>
			</span>
			<MatterAction matter={matter} action={action} />
		</li>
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
			<ul className="ds-matters">
				{matters.map((matter) => (
					<MatterRow key={matter.key} matter={matter} />
				))}
			</ul>
		)}
	</SheetSection>
);

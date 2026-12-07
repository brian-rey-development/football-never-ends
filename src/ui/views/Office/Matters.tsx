import type { Matter } from "../../../common/officeTypes.ts";
import {
	EmptyState,
	Panel,
	Table,
	Tag,
	Text,
	TextLink,
	type Column,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { matterText } from "./matterText.ts";
import { pendingText } from "./model.ts";
import { copy } from "../../copy.ts";

const COLUMNS: Column<Matter>[] = [
	{
		key: "matter",
		label: copy.office.matters.columns.matter,
		align: "left",
		fill: true,
		wrap: true,
		cell: (matter) => {
			const { title, detail } = matterText(matter);
			return (
				<>
					<strong>{title}</strong>
					{matter.urgent ? (
						<>
							{" "}
							<Tag tone="alert">{copy.office.matters.urgent}</Tag>
						</>
					) : null}
					<Text tone="sub">{detail}</Text>
				</>
			);
		},
	},
	{
		key: "next",
		label: copy.office.matters.columns.next,
		align: "right",
		cell: (matter) => (
			<TextLink href={helpers.leagueUrl(matter.link)}>
				{matterText(matter).action}
			</TextLink>
		),
	},
];

// What league state asks of the GM right now, urgent first, each one a link to the screen that settles it
export const Matters = ({ matters }: { matters: Matter[] }) => (
	<Panel
		title={copy.office.matters.title}
		sub={pendingText(matters)}
		flush={matters.length > 0}
	>
		{matters.length === 0 ? (
			<EmptyState>{copy.office.matters.empty}</EmptyState>
		) : (
			<Table columns={COLUMNS} rows={matters} rowKey={(m) => m.key} />
		)}
	</Panel>
);

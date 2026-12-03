import useTitleBar from "../../hooks/useTitleBar.tsx";
import type { View } from "@fne/contract";
import {
	Table,
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	Text,
	usePages,
	type Column,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";

const PAGE_SIZE = 25;

type Message = View<"inbox">["messages"][number];

const messageUrl = (m: Message) => helpers.leagueUrl(["message", m.mid]);

const SubjectCell = ({ m }: { m: Message }) => (
	<>
		<a href={messageUrl(m)}>
			{m.read ? (
				m.subject || copy.inbox.message
			) : (
				<strong>{m.subject || copy.inbox.message}</strong>
			)}
		</a>
		<Text tone="sub" className="ds-clamp-1">
			{m.text}
		</Text>
	</>
);

const columns: Column<Message>[] = [
	{ key: "year", ...copy.terms.season, align: "left", cell: (m) => m.year },
	{ key: "from", label: copy.inbox.from, align: "left", cell: (m) => m.from },
	{
		key: "subject",
		label: copy.inbox.message,
		align: "left",
		wrap: true,
		cell: (m) => <SubjectCell m={m} />,
	},
];

// The owner's yearly reviews, newest first, with unread ones in bold
const Inbox = ({ anyUnread, messages }: View<"inbox">) => {
	useTitleBar({
		title: copy.inbox.pageTitle,
		hideBar: true,
	});
	const { shown, pager } = usePages(messages, PAGE_SIZE);
	return (
		<Page>
			<EntityHeader
				title={copy.inbox.pageTitle}
				details={anyUnread ? [copy.inbox.unread] : undefined}
			/>
			<Panel title={copy.inbox.messages} flush={messages.length > 0}>
				{messages.length === 0 ? (
					<EmptyState>{copy.inbox.empty}</EmptyState>
				) : (
					<Table columns={columns} rows={shown} rowKey={(m) => m.mid} />
				)}
				{pager}
			</Panel>
		</Page>
	);
};

export default Inbox;

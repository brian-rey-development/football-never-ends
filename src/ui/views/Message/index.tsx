import useTitleBar from "../../hooks/useTitleBar.tsx";
import type { View } from "@fne/contract";
import { EmptyState, EntityHeader, Page, Panel } from "@fne/ui";
import { copy } from "../../copy.ts";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import OwnerMoodsChart from "./OwnerMoodsChart.tsx";

// The chart needs a few seasons of history before it says anything
const MIN_MOOD_SEASONS = 3;

const Message = ({ message }: View<"message">) => {
	useTitleBar({
		title: message?.subject ?? "Message",
		hideBar: true,
	});
	if (!message) {
		return (
			<Page>
				<EntityHeader title={copy.message.pageTitle} />
				<Panel>
					<EmptyState>{copy.message.missing}</EmptyState>
				</Panel>
			</Page>
		);
	}
	const moods = message.ownerMoods;
	return (
		<Page>
			<EntityHeader
				title={message.subject || copy.message.pageTitle}
				facts={[
					{ label: copy.message.from, value: message.from },
					{ label: copy.message.season, value: message.year },
				]}
			/>
			<Panel>
				<div className="ds-prose">
					<SafeHtml dirty={message.text} />
				</div>
			</Panel>
			{moods && moods.length >= MIN_MOOD_SEASONS ? (
				<Panel
					title={copy.message.ownerMood.title}
					meta={copy.message.ownerMood.meta}
				>
					<OwnerMoodsChart ownerMoods={moods} />
				</Panel>
			) : null}
		</Page>
	);
};

export default Message;

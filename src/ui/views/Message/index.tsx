import type { View } from "@fne/contract";
import { EmptyState, Panel, ProfileLayout, Prose } from "@fne/ui";
import { copy } from "../../copy.ts";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import OwnerMoodsChart from "./OwnerMoodsChart.tsx";

// The chart needs a few seasons of history before it says anything
const MIN_MOOD_SEASONS = 3;

type Message = NonNullable<View<"message">["message"]>;

const Body = ({ message }: { message: Message }) => {
	const moods = message.ownerMoods;
	return (
		<>
			<Panel>
				<Prose>
					<SafeHtml dirty={message.text} />
				</Prose>
			</Panel>
			{moods && moods.length >= MIN_MOOD_SEASONS ? (
				<Panel
					title={copy.message.ownerMood.title}
					meta={copy.message.ownerMood.meta}
				>
					<OwnerMoodsChart ownerMoods={moods} />
				</Panel>
			) : null}
		</>
	);
};

const Missing = () => (
	<Panel>
		<EmptyState>{copy.message.missing}</EmptyState>
	</Panel>
);

const factsOf = (message: Message) => [
	{ label: copy.message.from, value: message.from },
	{ label: copy.message.season, value: message.year },
];

// One letter from the owner or the league, with the owner's mood over the seasons beneath it when there is history to show
const MessageView = ({ message }: View<"message">) => (
	<ProfileLayout
		identity={{
			name: message?.subject || copy.message.pageTitle,
			facts: message ? factsOf(message) : undefined,
		}}
		main={message ? <Body message={message} /> : <Missing />}
	/>
);

export default MessageView;

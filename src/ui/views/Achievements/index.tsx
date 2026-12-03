import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { useEffect } from "react";
import type { View } from "@fne/contract";
import {
	Table,
	EntityHeader,
	Page,
	Panel,
	StatGrid,
	type Column,
	Text,
} from "@fne/ui";
import {
	DIFFICULTIES,
	achievementId,
	completionItems,
	levelCount,
	isEarned,
	type Achievement,
} from "./model.ts";

const RULES = [
	copy.achievements.rules.earned,
	copy.achievements.rules.lowestLevel,
];

const NameCell = ({ a }: { a: Achievement }) => (
	<Text tone={isEarned(a) ? undefined : "muted"} id={achievementId(a.slug)}>
		<strong>{a.name}</strong>
		<Text tone="sub">{a.desc}</Text>
	</Text>
);

const columns: Column<Achievement>[] = [
	{
		key: "name",
		label: copy.achievements.column,
		align: "left",
		wrap: true,
		cell: (a) => <NameCell a={a} />,
	},
	...DIFFICULTIES.map((difficulty): Column<Achievement> => ({
		key: difficulty,
		label: copy.achievements.difficulties[difficulty].label,
		tip: fill(copy.achievements.timesEarned, {
			difficulty: copy.achievements.difficulties[difficulty].name,
		}),
		cell: (a) => levelCount(a, difficulty),
	})),
];

// A link from a notification lands on one achievement, so the page scrolls to it and marks its row
const useLinkedSlug = () => {
	const slug = location.hash.slice(1);
	useEffect(() => {
		if (slug !== "") {
			requestAnimationFrame(() => {
				document
					.getElementById(achievementId(slug))
					?.scrollIntoView({ block: "center" });
			});
		}
	}, [slug]);
	return slug;
};

const Achievements = ({ achievements }: View<"achievements">) => {
	useTitleBar({
		title: copy.achievements.title,
		hideBar: true,
	});
	const linked = useLinkedSlug();
	return (
		<Page>
			<EntityHeader
				title={copy.achievements.title}
				details={RULES}
				summary={<StatGrid items={completionItems(achievements)} size="sm" />}
			/>
			<Panel title={copy.achievements.panelTitle} flush>
				<Table
					columns={columns}
					rows={achievements}
					rowKey={(a) => a.slug}
					groupOf={(a) => ({ key: a.category, label: a.category })}
					isSubject={(a) => a.slug === linked}
				/>
			</Panel>
		</Page>
	);
};

export default Achievements;

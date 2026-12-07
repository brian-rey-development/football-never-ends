import {
	Button,
	KeyValues,
	Panel,
	PercentileBars,
	ProfileLayout,
	TeamMark,
	Tabs,
} from "@fne/ui";
import { useState } from "react";
import { copy, fill } from "../../../copy.ts";
import { PACKERS } from "./data.ts";

const TEXT = copy.designArchetypes.profile;

const PERCENTILES = [
	{
		key: "epa",
		label: TEXT.pctl.epa,
		percentile: 91,
		value: "0.21",
		median: "0.04",
	},
	{
		key: "cpoe",
		label: TEXT.pctl.cpoe,
		percentile: 78,
		value: "+3.4",
		median: "+0.2",
	},
	{
		key: "adot",
		label: TEXT.pctl.adot,
		percentile: 52,
		value: "8.1",
		median: "8.0",
	},
	{
		key: "sack",
		label: TEXT.pctl.sack,
		percentile: 24,
		value: "8.6%",
		median: "6.9%",
	},
	{
		key: "pressure",
		label: TEXT.pctl.pressure,
		percentile: 11,
		value: "61%",
		median: "68%",
	},
];

const Contract = () => (
	<Panel title={TEXT.contract}>
		<KeyValues
			items={[
				{ label: TEXT.capHit, value: fill(TEXT.money, { m: "38.4" }) },
				{ label: TEXT.years, value: fill(TEXT.through, { season: 2029 }) },
				{ label: TEXT.deadMoney, value: fill(TEXT.money, { m: "12.0" }) },
			]}
		/>
	</Panel>
);

const Percentiles = () => (
	<Panel title={TEXT.percentiles} sub={TEXT.percentilesSub}>
		<PercentileBars
			label={TEXT.percentiles}
			ranked
			heads={{
				percentile: { label: TEXT.pctlHead, tip: TEXT.pctlTip },
				value: TEXT.value,
				median: { label: TEXT.median, tip: TEXT.medianTip },
				scale: [TEXT.poor, TEXT.average, TEXT.great],
			}}
			groups={[{ rows: PERCENTILES }]}
		/>
	</Panel>
);

const TABS = [
	{ id: "overview", label: TEXT.tabs.overview },
	{ id: "stats", label: TEXT.tabs.stats },
	{ id: "ratings", label: TEXT.tabs.ratings },
	{ id: "contract", label: TEXT.tabs.contract },
] as const;

// Entity profile: identity on the team's accent only, then who and what on the left beside how well on the right
export const ProfileExample = () => {
	const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("overview");
	return (
		<ProfileLayout
			identity={{
				media: <TeamMark team={PACKERS} size="xl" />,
				context: TEXT.context,
				name: "Jordan Williams",
				facts: [
					{ label: TEXT.position, value: "QB" },
					{ label: TEXT.age, value: 28 },
					{ label: TEXT.college, value: "Stanford" },
					{
						label: TEXT.drafted,
						value: fill(TEXT.draftedValue, { season: 2020, pick: "1.07" }),
					},
				],
				actions: <Button>{TEXT.extend}</Button>,
				tabs: (
					<Tabs
						label={TEXT.tabsLabel}
						items={[...TABS]}
						value={tab}
						onChange={setTab}
					/>
				),
			}}
			side={<Contract />}
			main={<Percentiles />}
		/>
	);
};

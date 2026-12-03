import { useState } from "react";
import type { FootballProfile } from "@fne/football";
import {
	EmptyState,
	Grid,
	GridColumn,
	Page as PageShell,
	Panel,
	Tabs,
	type Option,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import type { View } from "@fne/contract";
import { RosterFit } from "../Player/Fit.tsx";
import { Development, DevelopmentTable } from "../Player/History.tsx";
import { useConfidenceBeside } from "../Player/Profile.tsx";
import { ReportsBlock } from "../Player/Reports.tsx";
import {
	Confidence,
	fullReport,
	hasRatingShape,
	RatingShape,
	ScoutingProfile,
} from "../Player/Scouting.tsx";
import { Career } from "./Career.tsx";
import { Header, type Page } from "./Header.tsx";
import { CollegeCharts, CollegeSeason } from "./Performance.tsx";

type Tab = "overview" | "scouting" | "career" | "development";

const tabs = copy.player.tabs;

const TABS: Option<Tab>[] = [
	{ id: "overview", label: tabs.overview },
	{ id: "scouting", label: tabs.scouting },
	{ id: "career", label: copy.collegePlayer.tabs.career },
	{ id: "development", label: tabs.development },
];

const ATTRIBUTE_GRADES = copy.player.scouting.attributeGrades;

const DEV_HEIGHT = 240;
const DEV_HEIGHT_LARGE = 260;
const WIDE = 12;
const DEV_BESIDE = 7;
const CONFIDENCE_BESIDE = 5;

type Scouted = { page: Page; profile: FootballProfile };

// The same arrangement as a pro player's overview, where confidence goes beside the grades or under them by which leaves the columns closer in height
const Overview = ({ page, profile }: Scouted) => {
	const { gridRef, beside } = useConfidenceBeside();
	return (
		<Grid ref={gridRef}>
			<ScoutingProfile
				title={ATTRIBUTE_GRADES}
				groups={profile.ratingGroups}
				span={7}
			/>
			<GridColumn span={5}>
				{profile.fit ? <RosterFit profile={profile} fit={profile.fit} /> : null}
				{beside ? <Confidence profile={profile} /> : null}
			</GridColumn>
			<CollegeSeason page={page} />
			<Career page={page} />
			<Development
				profile={profile}
				height={DEV_HEIGHT}
				span={beside ? WIDE : DEV_BESIDE}
			/>
			{beside ? null : (
				<Confidence profile={profile} span={CONFIDENCE_BESIDE} />
			)}
		</Grid>
	);
};

const Scouting = ({ page, profile }: Scouted) => (
	<Grid>
		<ScoutingProfile
			title={ATTRIBUTE_GRADES}
			groups={fullReport(profile)}
			span={7}
		/>
		<GridColumn span={5}>
			{hasRatingShape(profile) ? <RatingShape profile={profile} /> : null}
			<Confidence profile={profile} />
			{page.scoutingReport ? (
				<ReportsBlock summary={page.scoutingReport} />
			) : null}
		</GridColumn>
	</Grid>
);

const DevelopmentTab = ({ profile }: { profile: FootballProfile }) => (
	<Grid>
		<Development profile={profile} height={DEV_HEIGHT_LARGE} span={8} />
		<DevelopmentTable rows={profile.development} />
	</Grid>
);

const TabBody = ({ tab, ...scouted }: Scouted & { tab: Tab }) => {
	if (tab === "scouting") {
		return <Scouting {...scouted} />;
	}
	if (tab === "development") {
		return <DevelopmentTab profile={scouted.profile} />;
	}
	if (tab === "career") {
		return (
			<Grid>
				<CollegeSeason page={scouted.page} />
				<CollegeCharts page={scouted.page} />
				<Career page={scouted.page} />
			</Grid>
		);
	}
	return <Overview {...scouted} />;
};

const ScoutedPlayer = ({ page, profile }: Scouted) => {
	const [tab, setTab] = useState<Tab>("overview");
	return (
		<>
			<Header
				page={page}
				tabs={
					<Tabs label={tabs.label} items={TABS} value={tab} onChange={setTab} />
				}
			/>
			<TabBody tab={tab} page={page} profile={profile} />
		</>
	);
};

// A player who cannot be drafted yet shows only what the public knows of him
const PublicPlayer = ({ page }: { page: Page }) => (
	<>
		<Header page={page} />
		<Grid>
			<Panel title={tabs.scouting} span={12}>
				<EmptyState>
					{fill(copy.collegePlayer.publicNote, { year: page.draftYear })}
				</EmptyState>
			</Panel>
			<CollegeSeason page={page} />
			<CollegeCharts page={page} />
			<Career page={page} />
		</Grid>
	</>
);

const accentOf = (page: Page) =>
	page.program.jersey ? teamAccentVars(page.program.jersey) : undefined;

const CollegePlayer = ({ page }: View<"collegePlayer">) => {
	useTitleBar({ title: page.name, hideBar: true });
	return (
		<PageShell accent={accentOf(page)} key={page.pid}>
			{page.profile ? (
				<ScoutedPlayer page={page} profile={page.profile} />
			) : (
				<PublicPlayer page={page} />
			)}
		</PageShell>
	);
};

export default CollegePlayer;

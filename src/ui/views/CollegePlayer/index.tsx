import type { ReactNode } from "react";
import type { FootballProfile } from "@fne/football";
import {
	EmptyState,
	Panel,
	ProfileLayout,
	Tabs,
	useViewState,
	type Option,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";
import { RosterFit } from "../Player/Fit.tsx";
import { Development, DevelopmentTable } from "../Player/History.tsx";
import { ReportsBlock } from "../Player/Reports.tsx";
import {
	Confidence,
	fullReport,
	hasRatingShape,
	RatingShape,
	ScoutingProfile,
} from "../Player/Scouting.tsx";
import { Career } from "./Career.tsx";
import { identityOf, type Page } from "./Header.tsx";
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

const WIDE = 12;
const DEV_HEIGHT = 240;
const DEV_HEIGHT_LARGE = 260;

type Scouted = { page: Page; profile: FootballProfile };

// The grades and the season lead the overview, the confidence in them sits beside and the fit table takes the wide column
const overview = ({ page, profile }: Scouted) => ({
	side: <Confidence profile={profile} />,
	main: (
		<>
			<ScoutingProfile
				title={ATTRIBUTE_GRADES}
				groups={profile.ratingGroups}
				span={WIDE}
			/>
			{profile.fit ? <RosterFit profile={profile} fit={profile.fit} /> : null}
			<CollegeSeason page={page} />
			<Career page={page} />
			<Development profile={profile} height={DEV_HEIGHT} span={WIDE} />
		</>
	),
});

const scouting = ({ page, profile }: Scouted) => ({
	side: (
		<>
			{hasRatingShape(profile) ? <RatingShape profile={profile} /> : null}
			<Confidence profile={profile} />
			{page.scoutingReport ? (
				<ReportsBlock summary={page.scoutingReport} />
			) : null}
		</>
	),
	main: (
		<ScoutingProfile
			title={ATTRIBUTE_GRADES}
			groups={fullReport(profile)}
			span={WIDE}
		/>
	),
});

const career = ({ page }: Scouted) => ({
	main: (
		<>
			<CollegeSeason page={page} />
			<CollegeCharts page={page} />
			<Career page={page} />
		</>
	),
});

const development = ({ profile }: Scouted) => ({
	main: (
		<>
			<Development profile={profile} height={DEV_HEIGHT_LARGE} span={WIDE} />
			<DevelopmentTable rows={profile.development} />
		</>
	),
});

const PARTS: Record<Tab, (scouted: Scouted) => PartsOf> = {
	overview,
	scouting,
	career,
	development,
};

type PartsOf = { side?: ReactNode; main: ReactNode };

// A player who cannot be drafted yet shows only what the public knows of him
const publicParts = (page: Page): PartsOf => ({
	main: (
		<>
			<Panel title={tabs.scouting}>
				<EmptyState>
					{fill(copy.collegePlayer.publicNote, { year: page.draftYear })}
				</EmptyState>
			</Panel>
			<CollegeSeason page={page} />
			<CollegeCharts page={page} />
			<Career page={page} />
		</>
	),
});

const accentOf = (page: Page) =>
	page.program.jersey ? teamAccentVars(page.program.jersey) : undefined;

const CollegePlayer = ({ page }: View<"collegePlayer">) => {
	const [tab, setTab] = useViewState<Tab>("tab", "overview");
	const { profile } = page;
	return (
		<ProfileLayout
			key={page.pid}
			accent={accentOf(page)}
			identity={identityOf(
				page,
				profile ? (
					<Tabs label={tabs.label} items={TABS} value={tab} onChange={setTab} />
				) : undefined,
			)}
			{...(profile ? PARTS[tab]({ page, profile }) : publicParts(page))}
		/>
	);
};

export default CollegePlayer;

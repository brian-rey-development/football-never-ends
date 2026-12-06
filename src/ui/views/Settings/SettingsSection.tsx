import type { ReactNode } from "react";
import { Disclosure, SettingList, SheetSection } from "@fne/ui";
import { copy } from "../../copy.ts";
import categories from "./categories.tsx";
import { SettingRow } from "./SettingRow.tsx";
import { sectionMeta, type Section } from "./model.ts";
import type { Category } from "./types.ts";
import type { SettingsPageModel } from "./useSettingsPage.ts";

const CATEGORY_INFO = new Map(
	categories.map((category) => [category.name, category]),
);

const SectionHelp = ({ category }: { category: Category }) => {
	const help = CATEGORY_INFO.get(category)?.helpText;
	return help ? (
		<Disclosure closedLabel={copy.settings.help} openLabel={copy.settings.help}>
			{help}
		</Disclosure>
	) : null;
};

// One category of settings as a section of the sheet, with its own help text folded away until asked for
export const CategorySection = ({
	category,
	count,
	playoffTeams,
	children,
}: {
	category: Category;
	count: number;
	playoffTeams: number | undefined;
	children: ReactNode;
}) => {
	const teams = CATEGORY_INFO.get(category)?.appendNumTeams
		? playoffTeams
		: undefined;
	return (
		<SheetSection
			title={copy.settings.sections[category]}
			meta={sectionMeta(count, teams)}
		>
			<SectionHelp category={category} />
			<SettingList>{children}</SettingList>
		</SheetSection>
	);
};

export const SettingsSection = ({
	section,
	page,
}: {
	section: Section;
	page: SettingsPageModel;
}) => (
	<CategorySection
		category={section.category}
		count={section.settings.length}
		playoffTeams={page.playoffTeams}
	>
		{section.settings.map((setting) => (
			<SettingRow key={setting.key} setting={setting} page={page} />
		))}
	</CategorySection>
);

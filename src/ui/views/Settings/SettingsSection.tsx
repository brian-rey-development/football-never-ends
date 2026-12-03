import { SheetSection } from "@fne/ui";
import { copy } from "../../copy.ts";
import categories from "./categories.tsx";
import { Disclosure } from "./Disclosure.tsx";
import { SettingRow } from "./SettingRow.tsx";
import { sectionMeta, type Section } from "./model.ts";
import type { SettingsPageModel } from "./useSettingsPage.ts";

const CATEGORY_INFO = new Map(
	categories.map((category) => [category.name, category]),
);

type SectionProps = { section: Section; page: SettingsPageModel };

const SectionHelp = ({ category }: { category: Section["category"] }) => {
	const help = CATEGORY_INFO.get(category)?.helpText;
	return help ? (
		<Disclosure closedLabel={copy.settings.help} openLabel={copy.settings.help}>
			{help}
		</Disclosure>
	) : null;
};

const SectionList = ({ section, page }: SectionProps) => (
	<ul className="ds-settings-list">
		{section.settings.map((setting) => (
			<SettingRow key={setting.key} setting={setting} page={page} />
		))}
	</ul>
);

// One category of settings as a section of the sheet, with its own help text folded away until asked for
export const SettingsSection = ({ section, page }: SectionProps) => {
	const info = CATEGORY_INFO.get(section.category);
	const teams = info?.appendNumTeams ? page.playoffTeams : undefined;
	return (
		<SheetSection
			title={copy.settings.sections[section.category]}
			meta={sectionMeta(section.settings.length, teams)}
		>
			<SectionHelp category={section.category} />
			<SectionList section={section} page={page} />
		</SheetSection>
	);
};

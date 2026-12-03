import { isValidElement, type ReactNode } from "react";

type Searchable = {
	category: string;
	name: string;
	description?: ReactNode;
	descriptionLong?: ReactNode;
};

// Setting descriptions are static JSX, so their text can be found by walking children. This does not render components, so text generated inside a component is not found.
const getDescriptionText = (node: ReactNode): string => {
	if (typeof node === "string" || typeof node === "number") {
		return String(node);
	}

	if (Array.isArray(node)) {
		return node.map(getDescriptionText).join("");
	}

	if (isValidElement<{ children?: ReactNode }>(node)) {
		return getDescriptionText(node.props.children);
	}

	return "";
};

export const hasSearchText = (filterText: string) => /\S/.test(filterText);

const searchWords = (filterText: string) =>
	filterText
		.split(" ")
		.map((word) => word.trim().toLowerCase())
		.filter((word) => word !== "");

const searchableText = (setting: Searchable) =>
	[
		setting.category,
		setting.name,
		getDescriptionText(setting.description),
		getDescriptionText(setting.descriptionLong),
	].map((text) => text.toLowerCase());

// Keeps the settings where every word of the filter appears in the category, name or description. All-whitespace text filters nothing
export const filterSettingsByText = <T extends Searchable>(
	list: T[],
	filterText: string,
): T[] => {
	if (!hasSearchText(filterText)) {
		return list;
	}

	const words = searchWords(filterText);
	return list.filter((setting) => {
		const texts = searchableText(setting);
		return words.every((word) => texts.some((text) => text.includes(word)));
	});
};

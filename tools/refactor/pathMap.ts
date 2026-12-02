import path from "node:path";

export type PathPair = { from: string; to: string };

export const isInside = (child: string, parent: string): boolean =>
	child === parent || child.startsWith(`${parent}/`);

export const mapPath = (pairs: PathPair[], file: string): string => {
	for (const { from, to } of pairs) {
		if (file === from) {
			return to;
		}
		if (file.startsWith(`${from}/`)) {
			return to + file.slice(from.length);
		}
	}
	return file;
};

export const relativeSpecifier = (fromDir: string, target: string): string => {
	const relative = path.posix.relative(fromDir, target);
	if (relative === "") {
		return ".";
	}
	return relative.startsWith("../") || relative === ".."
		? relative
		: `./${relative}`;
};

export const stripExtension = (file: string): string =>
	file.replace(/\.[^./]+$/, "");

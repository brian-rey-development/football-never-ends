const META_SEPARATOR = " · ";

export const metaLine = (parts: readonly (string | number)[]) =>
	parts.join(META_SEPARATOR);

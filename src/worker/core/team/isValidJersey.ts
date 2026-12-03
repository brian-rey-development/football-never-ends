import { svgsIndex } from "facesjs";

const isValidJersey = (jersey: unknown): jersey is string => {
	if (typeof jersey !== "string") {
		return false;
	}

	// Make sure string is a valid jersey, regardless of sport
	if (!(svgsIndex.jersey as readonly string[]).includes(jersey)) {
		return false;
	}

	// Make sure sport matches
	return jersey.startsWith("football");
};

export default isValidJersey;

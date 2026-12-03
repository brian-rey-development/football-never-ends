import type { CollegeCareer } from "@fne/college";

const SENIOR_YEAR = 4;
const CLASS_NAMES = ["Freshman", "Sophomore", "Junior", "Senior"];
const REDSHIRT_PREFIX = "RS ";

// His redshirt year is a freshman year like any other. The tag, and the year the redshirt does not count, begin with the season after it.
export const classLabel = (classYear: number, redshirt: boolean) => {
	const afterRedshirt = redshirt && classYear > 1;
	const year = Math.min(
		SENIOR_YEAR,
		Math.max(1, classYear - Number(afterRedshirt)),
	);
	return `${afterRedshirt ? REDSHIRT_PREFIX : ""}${CLASS_NAMES[year - 1]}`;
};

type Career = Pick<CollegeCareer, "intakeSeason" | "redshirted" | "left">;

// A player who left college keeps the class of his last season, however long the draft keeps him waiting
export const classLabelAt = (career: Career | undefined, season: number) => {
	if (!career) {
		return classLabel(1, false);
	}
	const last = career.left ? Math.min(season, career.left.season) : season;
	return classLabel(last - career.intakeSeason + 1, career.redshirted);
};

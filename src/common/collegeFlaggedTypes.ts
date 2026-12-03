// A college player on the watch list or the notes page. No rating, because a list has no room to say how little is known of one.
export type FlaggedCollegePlayer = {
	pid: number;
	firstName: string;
	lastName: string;
	pos: string;
	age: number;
	classLabel: string;
	program: { abbrev: string; name: string };
	watch: number;
	note?: string;
};

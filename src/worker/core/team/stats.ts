import { teamStats as statsFootball } from "@fne/football";

type TeamStatKeys = {
	derived: readonly string[];
	raw: readonly string[];
	byPos?: readonly string[];
};

const stats: TeamStatKeys = statsFootball;
export default stats;

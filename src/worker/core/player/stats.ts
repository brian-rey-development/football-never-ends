import { playerStats as statsFootball } from "@fne/football";

const stats: {
	derived: readonly string[];
	max: readonly string[];
	raw: readonly string[];
	byPos?: readonly string[];
} = statsFootball;
export default stats;

export const SKIP_PLAYER_STATS = new Set(["minAvailable"]);

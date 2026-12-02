import type { TeamNum } from "../../playByPlay.ts";

const SHOOTING_ORDER = [1, 0] as const;

type ShootoutRun = {
	rounds: number;
	getSPts: () => [number, number];
	onTie: () => void;
	shoot: (t: TeamNum) => void;
};

const otherTeam = (t: TeamNum): TeamNum => (t === 0 ? 1 : 0);

// Whether a team has already won or can no longer win, even without the shots left
const isDecided = (
	{ rounds, getSPts }: ShootoutRun,
	round: number,
	t: TeamNum,
) => {
	const sPts = getSPts();
	const minPts = sPts[t];
	const maxPts = minPts + rounds - round - 1;
	const minPtsOther = sPts[otherTeam(t)];
	const maxPtsOther =
		minPtsOther + rounds - round - (t === SHOOTING_ORDER[1] ? 1 : 0);
	return minPts > maxPtsOther || maxPts < minPtsOther;
};

const isTied = (getSPts: () => [number, number]) =>
	getSPts()[0] === getSPts()[1];

const shootRounds = (run: ShootoutRun) => {
	for (let round = 0; round < run.rounds; round++) {
		for (const t of SHOOTING_ORDER) {
			run.shoot(t);
			if (isDecided(run, round, t)) {
				return;
			}
		}
	}
};

// The away team shoots first and the teams alternate. Still tied after the rounds, they alternate until one misses where the other makes it.
export const runShootout = (run: ShootoutRun) => {
	shootRounds(run);
	if (!isTied(run.getSPts)) {
		return;
	}
	run.onTie();
	while (isTied(run.getSPts)) {
		for (const t of SHOOTING_ORDER) {
			run.shoot(t);
		}
	}
};

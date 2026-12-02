export const FIELD_YARDS = 99;

// Lower bound of each yards-to-go bucket of the expected points table
export const TO_GO_BOUNDS = [1, 2, 3, 4, 6, 8, 11, 16] as const;

// Lower bound of each air yards bucket, the first one holds passes behind the line
export const AIR_YARDS_BOUNDS = [
	Number.NEGATIVE_INFINITY,
	0,
	5,
	10,
	15,
	20,
] as const;

export const bucketOf = (bounds: readonly number[], value: number): number =>
	bounds.filter((bound) => value >= bound).length - 1;

// The expected points tables for the last two minutes of a half, one per band of half seconds left. A band holds the plays at or under its upper bound and over the one before, and its table stands at the band's representative time, with the clock-free surface taking over at the fade time
export const END_OF_HALF_UPPER_SECONDS = [15, 30, 60, 120] as const;
export const END_OF_HALF_KNOT_SECONDS = [8, 23, 45, 90] as const;
export const END_OF_HALF_FADE_SECONDS = 180;

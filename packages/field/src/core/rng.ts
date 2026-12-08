import type { Rng } from "../types.ts";

export class RNG implements Rng {
	f: () => number;

	constructor(seed: number) {
		let a = seed >>> 0;
		this.f = function (): number {
			a |= 0;
			a = (a + 0x6d2b79f5) | 0;
			let t = Math.imul(a ^ (a >>> 15), 1 | a);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}

	range(a: number, b: number): number {
		return a + (b - a) * this.f();
	}
	chance(p: number): boolean {
		return this.f() < p;
	}
	pick<T>(arr: T[]): T {
		return arr[Math.floor(this.f() * arr.length)]!;
	}
	gauss(): number {
		let u = 0,
			v = 0;
		while (u === 0) {
			u = this.f();
		}
		v = this.f();
		return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
	}
}

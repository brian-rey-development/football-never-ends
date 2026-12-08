import type { Entity } from "../../types.ts";
import { hyp } from "../../core/math.ts";

export function assignProt(
	bl: Entity[],
	rushers: Entity[],
	qb: Entity,
	d: number,
): void {
	const lat = (e: Entity): number => e.pre!.z * d,
		ol = bl.filter((e) => e.slot >= 6).sort((a, b) => lat(a) - lat(b)),
		ex = bl.filter((e) => e.slot < 6),
		rs = rushers.slice().sort((a, b) => lat(a) - lat(b));
	const big = ol.length >= rs.length,
		A = big ? rs : ol,
		B = big ? ol : rs,
		a = A.length,
		b = B.length,
		C: number[][] = [];
	for (let i = 0; i <= a; i++) {
		C.push(new Array<number>(b + 1).fill(1e9));
	}
	for (let j = 0; j <= b; j++) {
		C[0]![j] = 0;
	}
	for (let i = 1; i <= a; i++) {
		for (let j = i; j <= b; j++) {
			C[i]![j] = Math.min(
				C[i]![j - 1]!,
				C[i - 1]![j - 1]! + Math.abs(lat(A[i - 1]!) - lat(B[j - 1]!)),
			);
		}
	}
	const cov = new Set<Entity>(),
		usedB = new Set<Entity>();
	let i = a,
		j = b;
	while (i > 0) {
		if (j > i && C[i]![j]! === C[i]![j - 1]!) {
			j--;
		} else {
			const blk = big ? B[j - 1]! : A[i - 1]!,
				r = big ? A[i - 1]! : B[j - 1]!;
			blk.ai = { type: "passblock", target: r, protect: qb };
			cov.add(r);
			usedB.add(blk);
			i--;
			j--;
		}
	}
	const rest = ex.concat(ol.filter((e) => !usedB.has(e)));
	for (const r of rs) {
		if (!cov.has(r)) {
			let best: Entity | null = null,
				bd = 1e9;
			for (const e of rest) {
				if (!usedB.has(e)) {
					const dd = hyp(e.pre!.x - r.pre!.x, e.pre!.z - r.pre!.z);
					if (dd < bd) {
						bd = dd;
						best = e;
					}
				}
			}
			if (best) {
				best.ai = { type: "passblock", target: r, protect: qb };
				usedB.add(best);
				cov.add(r);
			} else if (r.ai) {
				r.ai.free = true;
			}
		}
	}
	for (const e of rest) {
		if (!usedB.has(e)) {
			let best: Entity | null = null,
				bd = 1e9;
			for (const r of rs) {
				const dd = hyp(e.pre!.x - r.pre!.x, e.pre!.z - r.pre!.z);
				if (dd < bd) {
					bd = dd;
					best = r;
				}
			}
			e.ai = { type: "passblock", target: best, protect: qb };
		}
	}
}

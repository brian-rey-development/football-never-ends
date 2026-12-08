import * as THREE from "three";

type Vec3Tuple = [number, number, number];

export interface MergeItem {
	g: THREE.BufferGeometry;
	c: THREE.ColorRepresentation;
	p?: Vec3Tuple;
	r?: Vec3Tuple;
	s?: Vec3Tuple;
	cf?: (
		x: number,
		y: number,
		z: number,
		i: number,
	) => THREE.ColorRepresentation | null | undefined;
}

export function merge(list: readonly MergeItem[]): THREE.BufferGeometry {
	const pos: number[] = [],
		nor: number[] = [],
		col: number[] = [];
	const m = new THREE.Matrix4(),
		nm = new THREE.Matrix3(),
		c = new THREE.Color(),
		c2 = new THREE.Color();
	const v = new THREE.Vector3(),
		q = new THREE.Quaternion();
	for (const it of list) {
		const g = it.g.index ? it.g.toNonIndexed() : it.g;
		m.compose(
			new THREE.Vector3().fromArray(it.p || [0, 0, 0]),
			q.setFromEuler(new THREE.Euler().fromArray(it.r || [0, 0, 0])),
			new THREE.Vector3().fromArray(it.s || [1, 1, 1]),
		);
		nm.getNormalMatrix(m);
		c.set(it.c);
		const P = g.attributes.position!,
			Nn = g.attributes.normal!;
		const st = it.cf ? 6 : 3;
		for (let i = 0; i < P.count; i += st) {
			let cc = c;
			if (it.cf) {
				let sx = 0,
					sy = 0,
					sz = 0;
				for (let k = i; k < i + 6; k++) {
					sx += P.getX(k);
					sy += P.getY(k);
					sz += P.getZ(k);
				}
				const o = it.cf(sx / 6, sy / 6, sz / 6, i / 6);
				if (o !== null && o !== undefined) {
					cc = c2.set(o);
				}
			}
			for (let k = i; k < i + st; k++) {
				v.fromBufferAttribute(P, k).applyMatrix4(m);
				pos.push(v.x, v.y, v.z);
				v.fromBufferAttribute(Nn, k).applyMatrix3(nm).normalize();
				nor.push(v.x, v.y, v.z);
				col.push(cc.r, cc.g, cc.b);
			}
		}
	}
	const out = new THREE.BufferGeometry();
	out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
	out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
	out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
	return out;
}

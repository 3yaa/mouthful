import { ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";

const seeded = (s: string) => {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++)
		h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return () => {
		h = (h + 0x6d2b79f5) | 0;
		let t = Math.imul(h ^ (h >>> 15), 1 | h);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

const SCRIBBLE_H = 20;
const STROKE = 1.4;

const scribbleOf = (seed: string, w: number) => {
	const rand = seeded(seed);
	const h = SCRIBBLE_H;
	const points: [number, number][] = [];
	const pass = (
		from: number,
		to: number,
		turns: number,
		depth: number,
		loop: number,
	) => {
		const turn = () => ({
			depth: depth * (0.7 + rand() * 0.5),
			loop: loop * (0.5 + rand()),
			step: 0.7 + rand() * 0.6,
			lift: (rand() - 0.5) * 2.6,
		});
		const specs = Array.from({ length: turns + 1 }, turn);
		const unit =
			(to - from) / specs.slice(1).reduce((n, t) => n + t.step, 0);
		let x0 = from;
		for (let k = 1; k <= turns; k++) {
			const [was, now] = [specs[k - 1], specs[k]];
			const a = (now.step * unit) / (2 * Math.PI);
			for (let i = 0; i < 18; i++) {
				const f = i / 18;
				const t = f * 2 * Math.PI;
				const e = f * f * (3 - 2 * f);
				const mix = (u: number, v: number) => u + (v - u) * e;
				const y =
					h / 2 +
					mix(was.lift, now.lift) -
					mix(was.depth, now.depth) * Math.cos(t);
				// leaning a little, as a hand does
				const x =
					x0 +
					a * t -
					mix(was.loop, now.loop) * Math.abs(a) * Math.sin(t) +
					(y - h / 2) * 0.3;
				points.push([x, y]);
			}
			x0 += now.step * unit;
		}
	};
	pass(
		3,
		w - 3,
		Math.max(5, Math.round(w / 14) + Math.floor(rand() * 2)),
		6.4,
		1.9,
	);
	pass(w - 8, 8, Math.max(3, Math.round(w / 23)), 3.6, 0.6);
	const at = (i: number) =>
		points[Math.max(0, Math.min(points.length - 1, i))];
	const curve: [number, number][] = [points[0]];
	for (let i = 0; i < points.length - 1; i++) {
		const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		curve.push(
			[p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
			[p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6],
			p2,
		);
	}
	const xs = curve.map(([x]) => x);
	const ys = curve.map(([, y]) => y);
	const fit = (v: number, lo: number, hi: number, size: number) =>
		(STROKE / 2 + ((v - lo) * (size - STROKE)) / (hi - lo || 1)).toFixed(1);
	const [x0, x1, y0, y1] = [
		Math.min(...xs),
		Math.max(...xs),
		Math.min(...ys),
		Math.max(...ys),
	];
	const pt = ([x, y]: [number, number]) =>
		`${fit(x, x0, x1, w)} ${fit(y, y0, y1, h)}`;
	let d = `M${pt(curve[0])}`;
	for (let i = 1; i < curve.length; i += 3)
		d += `C${pt(curve[i])} ${pt(curve[i + 1])} ${pt(curve[i + 2])}`;
	return d;
};

export function Scribble({
	seed,
	children,
}: {
	seed: string;
	children: ReactNode;
}) {
	const boxRef = useRef<HTMLSpanElement | null>(null);
	const [width, setWidth] = useState(0);
	useLayoutEffect(() => {
		const box = boxRef.current;
		if (!box) return;
		const measure = () => {
			const { width: w, height: h } = box.getBoundingClientRect();
			if (h) setWidth(Math.round((w * SCRIBBLE_H) / h));
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(box);
		return () => observer.disconnect();
	}, []);
	const path = useMemo(
		() => (width ? scribbleOf(seed, width) : null),
		[seed, width],
	);
	return (
		<span ref={boxRef} className="relative block max-w-full">
			{children}
			{path && (
				<svg
					viewBox={`0 0 ${width} ${SCRIBBLE_H}`}
					className="absolute inset-0 h-full w-full overflow-visible opacity-70"
					fill="none"
				>
					<path
						d={path}
						pathLength={1}
						className="scribble-in"
						style={{
							animationDuration: `${Math.min(1.9, Math.max(0.9, width / 120)).toFixed(2)}s`,
						}}
						stroke="#a1a1aa"
						strokeWidth={STROKE}
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				</svg>
			)}
		</span>
	);
}

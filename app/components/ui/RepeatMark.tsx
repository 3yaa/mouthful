"use client";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	animate,
	cancelFrame,
	frame,
	motion,
	useMotionValue,
	useReducedMotion,
} from "framer-motion";
import { Check, X } from "lucide-react";
import { useEscapeClose } from "@/hooks/useEscapeClose";
import { REPEATS_NAME } from "@/utils/repeats";

const MAX_REPEATS = 999;

const C = 30;
const ROOM = 20;
const SPAN = 2 * C + 2 * ROOM;
const TREMOR_FREQ = 0.1;
const TREMOR = 0.65;
const TAIL_FROM = 0.88;
const PASSES = [0.84, 0.16];
const PAINT_S = 0.55;
const STRANDS = 11;
const HOLD_MS = 450;
const HOVER_MS = 250;
const TURN_DEG = -360 / 5;
const FILLET = "0.45rem";

type Pt = [number, number];
type Sample = { x: number; y: number; w: number; u: number };

// mulberry32
function seeded(seed: number) {
	let a = seed >>> 0 || 1;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const rad = (deg: number) => (deg * Math.PI) / 180;
const smooth = (a: number, b: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};
const line = (list: Pt[]) =>
	list
		.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`)
		.join("");

// a hand never draws a true line
function tremor(seed: number) {
	const rand = seeded(seed * 7919 + 13);
	const perm = Array.from({ length: 256 }, (_, i) => i);
	for (let i = 255; i > 0; i--) {
		const j = Math.floor(rand() * (i + 1));
		[perm[i], perm[j]] = [perm[j], perm[i]];
	}
	const angles = perm.map(() => rand() * 2 * Math.PI);
	const gx = angles.map(Math.cos);
	const gy = angles.map(Math.sin);
	const dot = (ix: number, iy: number, dx: number, dy: number) => {
		const g = (perm[ix & 255] + iy) & 255;
		return gx[g] * dx + gy[g] * dy;
	};
	const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
	const noise = (x: number, y: number) => {
		const ix = Math.floor(x);
		const iy = Math.floor(y);
		const dx = x - ix;
		const dy = y - iy;
		const u = ease(dx);
		const top =
			dot(ix, iy, dx, dy) +
			u * (dot(ix + 1, iy, dx - 1, dy) - dot(ix, iy, dx, dy));
		const bottom =
			dot(ix, iy + 1, dx, dy - 1) +
			u *
				(dot(ix + 1, iy + 1, dx - 1, dy - 1) -
					dot(ix, iy + 1, dx, dy - 1));
		return top + ease(dy) * (bottom - top);
	};
	const fractal = (x: number, y: number) =>
		noise(x, y) + noise(2 * x, 2 * y) / 2;
	return (x: number, y: number): Pt => {
		const fx = x * TREMOR_FREQ;
		const fy = y * TREMOR_FREQ;
		return [
			x - TREMOR * fractal(fx, fy),
			y - TREMOR * fractal(fx + 37.1, fy + 17.3),
		];
	};
}

// one brush gesture round an open loop (u runs 0..1 along it)
function gesture(seed: number) {
	const rand = seeded(seed);
	const shake = tremor(seed);
	const r0 = 17.4 + rand() * 1.2;
	const grow = 0.4 + rand() * 1.2;
	const enter = -108 - rand() * 20;
	// short of a full turn -- the gap is what makes it a gesture and not a ring
	const sweep = 316 + rand() * 30;
	const peak = 3.6 + rand() * 0.8;
	const wave = rand() * 6;
	// a hand's circle is never round
	const lean = rand() * Math.PI;

	const samples: Sample[] = [];
	for (let i = 0; i <= 160; i++) {
		const u = i / 160;
		const deg = enter - sweep * u;
		const r = r0 + grow * u + 0.7 * Math.sin(2 * rad(deg) + lean);
		// lands with a blot, swells through the turn, lifts off dry -- and a slanted nib thins the cross-strokes
		const nib = 0.4 + 0.8 * Math.abs(Math.sin(rad(deg - 135)));
		const press =
			nib *
			(1.5 +
				(peak - 1.5) * smooth(0, 0.22, u) +
				1.2 * (1 - smooth(0, 0.05, u))) *
			(1 - 0.8 * smooth(0.5, 1, u)) *
			(1 + 0.08 * Math.sin(u * 17 + wave));
		samples.push({
			x: C + r * Math.cos(rad(deg)),
			y: C + r * Math.sin(rad(deg)),
			w: press,
			u,
		});
	}

	// normals off the neighbours
	const normals = samples.map((_, i) => {
		const a = samples[Math.max(0, i - 1)];
		const b = samples[Math.min(samples.length - 1, i + 1)];
		const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
		return [-(b.y - a.y) / len, (b.x - a.x) / len] as Pt;
	});

	// bristles: each its own offset and weight, the outer ones break up first as the brush runs dry
	const strands = Array.from({ length: STRANDS }, (_, s) => {
		const across = -0.5 + s / (STRANDS - 1) + (rand() - 0.5) * 0.06;
		const edge = Math.abs(across) > 0.36 ? 2.2 : 0.5;
		const ends = 0.78 + rand() * 0.22;
		const runs: { pass: number; pts: Pt[] }[] = [];
		let run: Pt[] = [];
		let pass = 0;
		let skip = 0;
		const flush = () => {
			if (run.length > 1) runs.push({ pass, pts: run });
			run = [];
		};
		samples.forEach((p, i) => {
			if (p.u > ends) return;
			const at = p.u > TAIL_FROM ? 1 : 0;
			if (at !== pass) {
				const last = run[run.length - 1];
				flush();
				pass = at;
				if (last) run.push(last);
			}
			const dry =
				p.u > 0.45 ? 0.03 + 0.4 * ((p.u - 0.45) / 0.55) ** 2 : 0;
			if (skip > 0) {
				skip--;
				return;
			}
			if (rand() < dry * edge * 0.5) {
				flush();
				skip = 1 + Math.floor(rand() * 3);
				return;
			}
			const off = across * p.w;
			run.push(
				shake(p.x + normals[i][0] * off, p.y + normals[i][1] * off),
			);
		});
		flush();
		return { runs, opacity: 0.8 + rand() * 0.2 };
	});

	const spine = samples.map((p) => shake(p.x, p.y));
	const tailAt = samples.findIndex((p) => p.u > TAIL_FROM);
	return {
		strands,
		// the line each paint pass follows
		passes: [spine.slice(0, tailAt + 1), spine.slice(tailAt)],
	};
}
type Stroke = ReturnType<typeof gesture>;

// the stroke as canvas paths, built on first paint -- Path2D only exists in the browser
type Art = {
	strands: { opacity: number; paths: Path2D[] }[];
	passes: { path: Path2D; length: number }[];
};
const ARTS = new WeakMap<Stroke, Art>();
function artOf(stroke: Stroke) {
	let art = ARTS.get(stroke);
	if (art) return art;
	art = {
		strands: stroke.strands.map((strand) => ({
			opacity: strand.opacity,
			paths: stroke.passes.map(
				(_, pass) =>
					new Path2D(
						strand.runs
							.filter((run) => run.pass === pass)
							.map((run) => line(run.pts))
							.join(""),
					),
			),
		})),
		passes: stroke.passes.map((pts) => ({
			path: new Path2D(line(pts)),
			length: pts.reduce(
				(sum, [x, y], i) =>
					i
						? sum + Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1])
						: 0,
				0,
			),
		})),
	};
	ARTS.set(stroke, art);
	return art;
}

// the canvas over the loop's box, ROOM past it on every side
const CANVAS_BOX = {
	left: `${(-100 * ROOM) / (2 * C)}%`,
	top: `${(-100 * ROOM) / (2 * C)}%`,
	width: `${(100 * SPAN) / (2 * C)}%`,
	height: `${(100 * SPAN) / (2 * C)}%`,
};

// willReadFrequently keeps a canvas in CPU memory, rasterised without the GPU
const cpu = (canvas: HTMLCanvasElement) =>
	canvas.getContext("2d", { willReadFrequently: true })!;

// casts only the shadow: the source sits off the canvas and the shadow is thrown back onto it
function shadowOf(
	ctx: CanvasRenderingContext2D,
	src: HTMLCanvasElement,
	dy: number,
	blur: number,
	alpha: number,
) {
	const away = src.width * 2;
	ctx.save();
	ctx.shadowColor = `rgba(0,0,0,${alpha})`;
	ctx.shadowBlur = blur;
	ctx.shadowOffsetX = away;
	ctx.shadowOffsetY = dy;
	ctx.drawImage(src, -away, 0);
	ctx.restore();
}

// one frame of the mark: each pass masked to how far it has painted, turned, then shadowed
function paintBrush(
	out: HTMLCanvasElement,
	[mix, pass]: HTMLCanvasElement[],
	art: Art,
	ink: string,
	turn: number,
	paint: number,
	// canvas pixels per CSS pixel
	px: number,
) {
	const size = out.width;
	for (const layer of [mix, pass])
		if (layer.width !== size) layer.width = layer.height = size;
	const o = cpu(out);
	o.clearRect(0, 0, size, size);
	if (paint <= 0) return;
	const m = cpu(mix);
	const p = cpu(pass);
	m.clearRect(0, 0, size, size);

	const k = size / SPAN;
	const mid = (ROOM + C) * k;
	const cos = Math.cos(rad(turn)) * k;
	const sin = Math.sin(rad(turn)) * k;
	let from = 0;
	art.passes.forEach((track, i) => {
		const done = Math.min(1, Math.max(0, (paint - from) / PASSES[i]));
		from += PASSES[i];
		if (done <= 0) return;
		p.setTransform(1, 0, 0, 1, 0, 0);
		p.clearRect(0, 0, size, size);
		p.setTransform(
			cos,
			sin,
			-sin,
			cos,
			mid - (cos - sin) * C,
			mid - (sin + cos) * C,
		);
		p.strokeStyle = ink;
		p.lineWidth = 1;
		p.lineCap = "round";
		p.lineJoin = "round";
		for (const strand of art.strands) {
			p.globalAlpha = strand.opacity;
			p.stroke(strand.paths[i]);
		}
		p.globalAlpha = 1;
		if (done < 1) {
			// a wide round-capped stroke along the pass, dashed to what's been painted so far
			p.globalCompositeOperation = "destination-in";
			p.lineWidth = 9;
			p.setLineDash([track.length * done, track.length]);
			p.stroke(track.path);
			p.setLineDash([]);
			p.globalCompositeOperation = "source-over";
		}
		m.drawImage(pass, 0, 0);
	});

	// drop-shadow(0 1px 2px) then drop-shadow(0 2px 10px), chained like the CSS filter list
	p.setTransform(1, 0, 0, 1, 0, 0);
	p.clearRect(0, 0, size, size);
	shadowOf(p, mix, 1 * px, 2 * px, 0.55);
	p.drawImage(mix, 0, 0);
	shadowOf(o, pass, 2 * px, 10 * px, 0.4);
	o.drawImage(pass, 0, 0);
}

const DIGITS = [
	"",
	"text-[length:calc(var(--mark-w)*0.3)]",
	"text-[length:calc(var(--mark-w)*0.25)] tracking-[-0.03em]",
	"text-[length:calc(var(--mark-w)*0.2)] tracking-[-0.04em]",
];

// the count -- before the first repeat, a single dab sits in the loop
function Face({ count }: { count: number }) {
	if (count === 0)
		return (
			<span className="block size-[calc(var(--mark-w)*0.07)] rounded-full bg-current shadow-[0_1px_2px_rgba(0,0,0,0.5)]" />
		);
	return (
		<span
			className={`block leading-none font-semibold tabular-nums [text-shadow:0_1px_2px_rgba(0,0,0,0.55),0_2px_14px_rgba(0,0,0,0.5)] ${
				DIGITS[String(count).length]
			}`}
		>
			{count}
		</span>
	);
}

// while it asks, Escape answers no before it reaches the card
function EscapeLayer({ onEscape }: { onEscape: () => void }) {
	useEscapeClose(onEscape);
	return null;
}

// while it asks, the X and the check each get an island of their own either side of the notch, in the frame's colour
const ISLAND =
	"absolute top-[calc(var(--notch-h)-var(--notch-r))] grid size-[calc(var(--mark-w)*0.6)] cursor-pointer -translate-y-1/2 place-items-center rounded-full bg-(--mark-frame) text-(--mark-ink)/80 shadow-[0_2px_6px_rgba(0,0,0,0.35)] outline-none transition-[color,background-color] duration-150 hover:bg-[color-mix(in_oklab,var(--mark-frame),white_7%)] focus-visible:bg-[color-mix(in_oklab,var(--mark-frame),white_7%)]";

interface RepeatMarkProps {
	count: number;
	mediaType: string;
	// every title gets its own stroke
	seed: number;
	ink: string;
	// touch has no hover -- the poster's tap shows it instead
	shown?: boolean;
	onChange: (next: number) => void;
	className?: string;
}

export function RepeatMark({
	count,
	mediaType,
	seed,
	ink,
	shown = false,
	onChange,
	className = "",
}: RepeatMarkProps) {
	const reduce = useReducedMotion();
	const stroke = useMemo(() => gesture(seed), [seed]);

	// shown from anywhere in the poster's top band, so the pointer isn't sitting on it when it appears
	const [hovered, setHovered] = useState(false);
	const [focused, setFocused] = useState(false);
	const visible = shown || hovered || focused;

	// one fewer asks first -- the X keeps the count, the check takes one off
	const [asking, setAsking] = useState(false);
	useEffect(() => {
		if (!visible) setAsking(false);
	}, [visible]);

	// painted on each time it appears
	const [paint, setPaint] = useState(0);
	useEffect(() => {
		if (visible) setPaint((n) => n + 1);
	}, [visible]);

	// the count rolls up for one more, down for one fewer
	const [step, setStep] = useState({ n: 0, dir: 1 });
	const prev = useRef(count);
	useEffect(() => {
		const from = prev.current;
		if (from === count) return;
		prev.current = count;
		setStep((s) => ({ n: s.n + 1, dir: count > from ? 1 : -1 }));
	}, [count]);

	const set = (next: number) => {
		const clamped = Math.max(0, Math.min(MAX_REPEATS, next));
		if (clamped !== count) onChange(clamped);
	};
	const ask = () => {
		if (count > 0) setAsking(true);
	};
	const answer = (yes: boolean) => {
		setAsking(false);
		if (yes) set(count - 1);
	};
	const hold = useRef<{
		timer?: number;
		touch: boolean;
		fired: boolean;
		// the mouse is in the band, waiting out HOVER_MS
		settling?: number;
	}>({ touch: false, fired: false });
	const release = () => window.clearTimeout(hold.current.timer);
	const settle = () => {
		window.clearTimeout(hold.current.settling);
		hold.current.settling = undefined;
	};
	useEffect(() => {
		const pending = hold.current;
		return () => {
			window.clearTimeout(pending.timer);
			window.clearTimeout(pending.settling);
		};
	}, []);
	// a click before the wait is up shows it now, like a first tap on touch, and never falls through to the poster
	const showEarly = (e: React.MouseEvent) => {
		if (hold.current.settling === undefined) return;
		e.preventDefault();
		e.stopPropagation();
		settle();
		setHovered(true);
	};

	// the brush is drawn on a CPU canvas: as SVG, the GPU compiled ~20 shaders for it on the first reveal and froze
	const canvas = useRef<HTMLCanvasElement>(null);
	const layers = useRef<HTMLCanvasElement[]>([]);
	// how far the paint-on has got (0..1) and how far the loop has turned (degrees)
	const painted = useMotionValue(0);
	const turn = useMotionValue(count * TURN_DEG);
	// canvas pixels per CSS pixel
	const scale = useRef(0);
	const inkColor = useRef({ ink: "", color: "" });
	const draw = useCallback(() => {
		const el = canvas.current;
		if (!el?.width) return;
		// the ink can be any CSS colour expression -- the canvas takes the resolved one
		if (inkColor.current.ink !== ink)
			inkColor.current = { ink, color: getComputedStyle(el).color };
		if (!layers.current.length)
			layers.current = [0, 1].map(() => document.createElement("canvas"));
		paintBrush(
			el,
			layers.current,
			artOf(stroke),
			inkColor.current.color,
			turn.get(),
			painted.get(),
			scale.current,
		);
	}, [ink, stroke, turn, painted]);
	useEffect(() => {
		const later = () => frame.render(draw);
		const offs = [painted.on("change", later), turn.on("change", later)];
		later();
		return () => {
			offs.forEach((off) => off());
			cancelFrame(draw);
		};
	}, [draw, painted, turn]);
	useEffect(() => {
		const el = canvas.current;
		if (!el) return;
		const fit = new ResizeObserver(([entry]) => {
			const css = entry.contentBoxSize[0].inlineSize;
			const guess = Math.round(css * window.devicePixelRatio);
			const exact = entry.devicePixelContentBoxSize?.[0].inlineSize;
			// exact is snapped to the screen's pixels, but DevTools' DPR emulation reports CSS pixels there
			const device =
				exact && Math.abs(exact - guess) <= 1 ? exact : guess;
			if (el.width !== device) el.width = el.height = device;
			scale.current = css ? device / css : 0;
			draw();
		});
		// Safari can't watch device pixels
		try {
			fit.observe(el, { box: "device-pixel-content-box" });
		} catch {
			fit.observe(el);
		}
		return () => fit.disconnect();
	}, [draw]);
	const drawNow = useRef(draw);
	useLayoutEffect(() => {
		drawNow.current = draw;
	}, [draw]);
	// painted on from nothing each time it appears -- cleared before the first frame, so the last one never flashes
	useLayoutEffect(() => {
		if (!visible) return;
		painted.set(reduce ? 1 : 0);
		drawNow.current();
		if (reduce) return;
		const run = animate(painted, 1, { duration: PAINT_S, ease: "linear" });
		return () => run.stop();
	}, [visible, reduce, painted]);
	// one more time through turns it on a step; one fewer turns it back
	useEffect(() => {
		const to = count * TURN_DEG;
		if (reduce) return turn.jump(to);
		if (turn.get() !== to)
			animate(turn, to, { type: "spring", stiffness: 170, damping: 15 });
	}, [count, reduce, turn]);
	useEffect(
		() => () => {
			painted.stop();
			turn.stop();
		},
		[painted, turn],
	);
	const fade = {
		initial: false,
		animate: { opacity: visible ? 1 : 0 },
		transition: { duration: visible ? 0.1 : 0.18 },
	} as const;

	return (
		// the whole top band is the control: a mouse shows it from anywhere in here, and once shown any click counts
		<div
			role="spinbutton"
			tabIndex={0}
			aria-label={REPEATS_NAME[mediaType] ?? "Repeats"}
			aria-valuenow={count}
			aria-valuemin={0}
			aria-valuemax={MAX_REPEATS}
			className={`group/zone absolute inset-x-0 top-0 z-10 h-[36%] rounded-[inherit] outline-none select-none touch-manipulation [-webkit-touch-callout:none] ${
				visible ? "cursor-pointer" : ""
			} ${className}`}
			style={{ "--mark-ink": ink } as React.CSSProperties}
			// keeps the poster's own tooltip off the band
			title=""
			onPointerEnter={(e) => {
				if (e.pointerType === "touch") return;
				settle();
				hold.current.settling = window.setTimeout(() => {
					hold.current.settling = undefined;
					setHovered(true);
				}, HOVER_MS);
			}}
			onPointerLeave={() => {
				settle();
				setHovered(false);
				release();
			}}
			onFocus={(e) =>
				setFocused(e.currentTarget.matches(":focus-visible"))
			}
			onBlur={() => setFocused(false)}
			onPointerDown={(e) => {
				hold.current.touch = e.pointerType === "touch";
				hold.current.fired = false;
				release();
				if (!visible || !hold.current.touch) return;
				hold.current.timer = window.setTimeout(() => {
					hold.current.fired = true;
					ask();
				}, HOLD_MS);
			}}
			onPointerUp={release}
			onPointerCancel={release}
			onClick={(e) => {
				// a hidden mark never counts -- a touch falls through to the poster, which shows it
				if (!visible) return showEarly(e);
				e.stopPropagation();
				// the held touch already asked
				if (hold.current.fired) return;
				// a click away from the X and check is a no
				if (asking) return setAsking(false);
				set(count + 1);
			}}
			onContextMenu={(e) => {
				if (!visible) return showEarly(e);
				e.preventDefault();
				e.stopPropagation();
				if (!hold.current.touch) ask();
			}}
			onKeyDown={(e) => {
				const by = {
					ArrowUp: 1,
					"+": 1,
					"=": 1,
					ArrowDown: -1,
					"-": -1,
				}[e.key];
				const yes =
					asking && e.key === "Enter" && e.target === e.currentTarget;
				if (!by && !yes) return;
				e.preventDefault();
				e.stopPropagation();
				setFocused(true);
				if (yes || !by) return answer(true);
				if (by < 0) return ask();
				setAsking(false);
				set(count + 1);
			}}
		>
			{/* NOTCH -- the frame dips in from the top edge to hold the mark, so it never floats on the art */}
			<motion.div
				initial={false}
				animate={{ y: visible ? "0%" : "-110%" }}
				transition={
					reduce
						? { duration: 0 }
						: visible
							? { type: "spring", stiffness: 520, damping: 40 }
							: { duration: 0.18, ease: "easeIn" }
				}
				className="pointer-events-none absolute top-0 left-1/2 -ml-(--notch-r) h-(--notch-h) w-[calc(var(--notch-r)*2)] [--notch-h:calc(var(--mark-w)*0.87)] [--notch-r:calc(var(--mark-w)*0.45)]"
			>
				<div className="absolute inset-0 rounded-b-(--notch-r) bg-(--mark-frame) shadow-[0_2px_6px_rgba(0,0,0,0.35)]" />
				<div
					className="absolute top-0 right-full size-(--fillet)"
					style={
						{
							"--fillet": FILLET,
							background: `radial-gradient(circle at 0 100%, transparent ${FILLET}, var(--mark-frame) calc(${FILLET} + 0.5px))`,
						} as React.CSSProperties
					}
				/>
				<div
					className="absolute top-0 left-full size-(--fillet)"
					style={
						{
							"--fillet": FILLET,
							background: `radial-gradient(circle at 100% 100%, transparent ${FILLET}, var(--mark-frame) calc(${FILLET} + 0.5px))`,
						} as React.CSSProperties
					}
				/>
				{/* centred on the notch's rounded end */}
				<div className="absolute top-[calc(var(--notch-h)-var(--notch-r)-var(--mark-w)/2)] left-1/2 -ml-[calc(var(--mark-w)/2)] aspect-square w-(--mark-w) text-(--mark-ink)">
					<motion.div
						{...fade}
						className={`absolute inset-0 transition-transform duration-150 ${
							asking ? "" : "group-active/zone:scale-[0.94]"
						}`}
					>
						{/* 0x0 until the first resize sizes it, so nothing draws into the default 300x150 bitmap */}
						<canvas
							ref={canvas}
							width={0}
							height={0}
							aria-hidden
							className="absolute"
							style={CANVAS_BOX}
						/>

						<motion.span
							key={`${step.n}-${paint}`}
							initial={
								reduce
									? false
									: step.n
										? {
												opacity: 0,
												y: `${step.dir * 16}%`,
											}
										: { opacity: 0, scale: 0.85 }
							}
							animate={{ opacity: 1, y: "0%", scale: 1 }}
							transition={
								step.n
									? {
											type: "spring",
											stiffness: 520,
											damping: 30,
										}
									: {
											duration: 0.22,
											delay: PAINT_S * 0.7,
										}
							}
							className="absolute inset-0 flex items-center justify-center"
						>
							<Face count={count} />
						</motion.span>
					</motion.div>

					{/* keyboard focus rings the loop, not the band */}
					<div className="absolute inset-[12%] rounded-full outline-offset-2 outline-(--mark-ink)/50 group-focus-visible/zone:outline-1" />
				</div>
				{/* ASK -- one fewer waits on these */}
				{(
					[
						[
							"keep",
							"right-full mr-[calc(var(--mark-w)*0.1)] hover:text-red-300 focus-visible:text-red-300",
							"45%",
						],
						[
							"fewer",
							"left-full ml-[calc(var(--mark-w)*0.1)] hover:text-emerald-300 focus-visible:text-emerald-300",
							"-45%",
						],
					] as const
				).map(([answerIs, place, tuck], i) => (
					<motion.button
						key={answerIs}
						type="button"
						aria-label={
							answerIs === "keep"
								? "Keep the count"
								: `One fewer, down to ${Math.max(0, count - 1)}`
						}
						tabIndex={asking ? 0 : -1}
						className={`${ISLAND} ${place} ${asking ? "pointer-events-auto" : "pointer-events-none"}`}
						// tucked behind the notch until it asks
						initial={false}
						animate={
							asking
								? { opacity: 1, scale: 1, x: "0%" }
								: { opacity: 0, scale: 0.6, x: tuck }
						}
						transition={
							reduce
								? { duration: 0 }
								: asking
									? {
											type: "spring",
											stiffness: 560,
											damping: 30,
											delay: i * 0.04,
										}
									: { duration: 0.14 }
						}
						onClick={(e) => {
							e.stopPropagation();
							answer(answerIs === "fewer");
						}}
					>
						{answerIs === "keep" ? (
							<X
								className="size-[calc(var(--mark-w)*0.3)]"
								strokeWidth={2.25}
							/>
						) : (
							<Check
								className="size-[calc(var(--mark-w)*0.3)]"
								strokeWidth={2.25}
							/>
						)}
					</motion.button>
				))}
			</motion.div>
			{asking && <EscapeLayer onEscape={() => setAsking(false)} />}
		</div>
	);
}

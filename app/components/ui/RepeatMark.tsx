"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, X } from "lucide-react";
import { useEscapeClose } from "@/hooks/useEscapeClose";

// what one more time through is called
const VERB: Record<string, string> = {
	movie: "Rewatches",
	show: "Rewatches",
	book: "Rereads",
	manga: "Rereads",
	game: "Replays",
};
const MAX_REPEATS = 999;

// the loop's centre in a 60-unit box
const C = 30;
// where the tail starts -- it crosses the loop's start, so it paints in its own pass
const TAIL_FROM = 0.88;
// share of the paint time each pass takes: loop, tail
const PASSES = [0.84, 0.16];
const PAINT_S = 0.55;
const STRANDS = 11;
// a touch held this long counts one fewer -- touch has no right click
const HOLD_MS = 450;
// the pointer has to settle in the band this long -- passing through it doesn't paint the mark
const HOVER_MS = 250;
// each time through turns the loop a fifth of the way round, so five make a full turn and its gap rests where the count says --
// counter-clockwise, the way the brush drew it and the way a replay arrow points
const TURN_DEG = -360 / 5;
// where the notch leaves the poster's top edge, it curves out instead of meeting it square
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

// one brush gesture round an open loop (u runs 0..1 along it)
function gesture(seed: number) {
	const rand = seeded(seed);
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
			run.push([p.x + normals[i][0] * off, p.y + normals[i][1] * off]);
		});
		flush();
		return { runs, opacity: 0.8 + rand() * 0.2 };
	});

	const spine = samples.map((p) => [p.x, p.y] as Pt);
	const tailAt = samples.findIndex((p) => p.u > TAIL_FROM);
	return {
		strands,
		// the line each paint pass follows
		passes: [line(spine.slice(0, tailAt + 1)), line(spine.slice(tailAt))],
	};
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
	const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
	const id = (name: string) => `mark-${uid}-${name}`;
	const ref = (name: string) => `url(#${id(name)})`;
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

	const bristles = (pass: number) =>
		stroke.strands.map((strand, s) => (
			<g key={s} opacity={strand.opacity}>
				{strand.runs
					.filter((run) => run.pass === pass)
					.map((run, i) => (
						<path key={i} d={line(run.pts)} />
					))}
			</g>
		));
	const paintPath = (d: string, delay: number, duration: number) => (
		<motion.path
			key={paint}
			d={d}
			fill="none"
			stroke="#fff"
			strokeWidth={9}
			strokeLinecap="round"
			// a zero-length round cap still paints a dot, so a pass stays hidden until its turn
			initial={reduce ? false : { pathLength: 0, opacity: 0 }}
			animate={{ pathLength: 1, opacity: 1 }}
			transition={{
				pathLength: { duration, delay, ease: "linear" },
				opacity: { duration: 0.01, delay },
			}}
		/>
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
			aria-label={VERB[mediaType] ?? "Repeats"}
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
						{/* one more time through turns it on a step; one fewer turns it back */}
						<motion.div
							initial={false}
							animate={{ rotate: count * TURN_DEG }}
							transition={
								reduce
									? { duration: 0 }
									: {
											type: "spring",
											stiffness: 170,
											damping: 15,
										}
							}
							className="absolute inset-0"
						>
							<svg
								viewBox="0 0 60 60"
								className="block size-full overflow-visible filter-[drop-shadow(0_1px_2px_rgba(0,0,0,0.55))_drop-shadow(0_2px_10px_rgba(0,0,0,0.4))]"
								aria-hidden
							>
								<defs>
									{/* a hand never draws a true line */}
									<filter
										id={id("hand")}
										x="-10%"
										y="-10%"
										width="120%"
										height="120%"
									>
										<feTurbulence
											type="fractalNoise"
											baseFrequency="0.1"
											numOctaves="2"
											seed={Math.abs(seed) % 97}
											result="drift"
										/>
										<feDisplacementMap
											in="SourceGraphic"
											in2="drift"
											scale="1.3"
											xChannelSelector="R"
											yChannelSelector="G"
										/>
									</filter>
									{stroke.passes.map((d, pass) => (
										<mask
											key={pass}
											id={id(`pass${pass}`)}
											maskUnits="userSpaceOnUse"
											x="-6"
											y="-6"
											width="72"
											height="72"
										>
											{paintPath(
												d,
												PAINT_S *
													PASSES.slice(
														0,
														pass,
													).reduce(
														(a, b) => a + b,
														0,
													),
												PAINT_S * PASSES[pass],
											)}
										</mask>
									))}
								</defs>
								<g
									filter={ref("hand")}
									stroke="currentColor"
									fill="none"
									strokeWidth={1}
									strokeLinecap="round"
									strokeLinejoin="round"
								>
									{stroke.passes.map((_, pass) => (
										<g key={pass} mask={ref(`pass${pass}`)}>
											{bristles(pass)}
										</g>
									))}
								</g>
							</svg>
						</motion.div>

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
						["keep", "right-full mr-[calc(var(--mark-w)*0.1)] hover:text-red-300 focus-visible:text-red-300", "45%"],
						["fewer", "left-full ml-[calc(var(--mark-w)*0.1)] hover:text-emerald-300 focus-visible:text-emerald-300", "-45%"],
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
									? { type: "spring", stiffness: 560, damping: 30, delay: i * 0.04 }
									: { duration: 0.14 }
						}
						onClick={(e) => {
							e.stopPropagation();
							answer(answerIs === "fewer");
						}}
					>
						{answerIs === "keep" ? (
							<X className="size-[calc(var(--mark-w)*0.3)]" strokeWidth={2.25} />
						) : (
							<Check className="size-[calc(var(--mark-w)*0.3)]" strokeWidth={2.25} />
						)}
					</motion.button>
				))}
			</motion.div>
			{asking && <EscapeLayer onEscape={() => setAsking(false)} />}
		</div>
	);
}

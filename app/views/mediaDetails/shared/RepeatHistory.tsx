import { ReactNode, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, Variants } from "framer-motion";
import { Portal } from "@/utils/portal";
import { isResizable } from "@/utils/image-loader";
import { ModalBackdrop, ModalPanel } from "@/app/components/ui/ModalMotion";
import { useEscapeClose } from "@/hooks/useEscapeClose";
import { BaseMediaProps } from "@/types/media";
import { formatDateMedium } from "@/utils/formattingUtils";
import { REPEATS_NAME, datedRepeatsOf, repeatScoresOf } from "@/utils/repeats";
import { getDisplayScore } from "@/lib/tierConfig";
import { Scribble } from "./Scribble";

type HistoryItem = Pick<
	BaseMediaProps,
	| "id"
	| "status"
	| "dateCompleted"
	| "repeatCount"
	| "repeatDates"
	| "repeatScores"
	| "finishScore"
>;

interface RepeatHistoryProps {
	item: HistoryItem;
	mediaType: string;
	color?: string;
	art?: string;
}

const listVariants: Variants = {
	visible: { transition: { staggerChildren: 0.045, delayChildren: 0.1 } },
};

const rowVariants: Variants = {
	hidden: { opacity: 0, y: 6 },
	visible: {
		opacity: 1,
		y: 0,
		transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] },
	},
};

const ART_FADE = "linear-gradient(to bottom, #000 25%, transparent)";

// the panel's own black, so every mark is opaque and hides the thread behind it
const PANEL = "#09090b";

export function RepeatHistoryButton({
	item,
	mediaType,
	color,
	art,
	className,
	children,
}: RepeatHistoryProps & { className?: string; children: ReactNode }) {
	const [open, setOpen] = useState(false);
	return (
		<>
			<button
				type="button"
				aria-haspopup="dialog"
				onClick={() => setOpen(true)}
				className={className}
			>
				{children}
			</button>
			<Portal>
				<AnimatePresence>
					{open && (
						<RepeatHistory
							item={item}
							mediaType={mediaType}
							color={color}
							art={art}
							onClose={() => setOpen(false)}
						/>
					)}
				</AnimatePresence>
			</Portal>
		</>
	);
}

// every repeat newest first
function RepeatHistory({
	item,
	mediaType,
	color,
	art,
	onClose,
}: RepeatHistoryProps & { onClose: () => void }) {
	useEscapeClose(onClose);
	const name = REPEATS_NAME[mediaType] ?? "Repeats";
	const count = item.repeatCount ?? 0;
	const dated = [...datedRepeatsOf(item)].reverse();
	const scores = [...repeatScoresOf(item)].reverse();
	const undated = count - dated.length;
	const finished = item.status === "Completed" ? item.dateCompleted : null;
	const rows = dated.length + (undated > 0 ? 1 : 0) + (finished ? 1 : 0);
	const node = color
		? `color-mix(in srgb, white 22%, ${color})`
		: "var(--color-zinc-300)";
	return (
		<ModalBackdrop
			className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-30 p-4"
			onClick={onClose}
		>
			<ModalPanel
				role="dialog"
				aria-label={name}
				className="w-max min-w-56 max-w-full rounded-2xl bg-zinc-950 border border-zinc-800/50 shadow-2xl shadow-black/80 overflow-hidden"
				style={
					{ "--node": node, "--panel": PANEL } as React.CSSProperties
				}
				onClick={(e) => e.stopPropagation()}
			>
				{art && (
					<div className="relative h-14 overflow-hidden">
						<Image
							src={art}
							alt=""
							fill
							sizes="16rem"
							unoptimized={!isResizable(art)}
							draggable={false}
							className="object-cover opacity-55 select-none"
							style={{
								objectPosition: "center 30%",
								maskImage: ART_FADE,
								WebkitMaskImage: ART_FADE,
							}}
						/>
					</div>
				)}
				<div className="max-h-[min(70vh,28rem)] overflow-y-auto px-5 pt-2 pb-3">
					<motion.div
						variants={listVariants}
						className="mx-auto grid w-fit grid-cols-[auto_var(--rail)_auto] gap-x-3.5 [--rail:calc(round(0.3rem,1px)*2+1px)]"
					>
						{dated.map((at, i) => (
							<Row
								key={`${at}-${i}`}
								at={i}
								rows={rows}
								mark={
									<Dot
										className={
											i === 0
												? "bg-(--node) shadow-[0_0_0_3px_color-mix(in_srgb,var(--node)_24%,var(--panel))]"
												: PAST_NODE
										}
									/>
								}
								score={
									<ScoreOf mu={scores[i]} latest={i === 0} />
								}
							>
								<span className={entryText(i === 0)}>
									{formatDateMedium(at)}
								</span>
							</Row>
						))}
						{undated > 0 && (
							<Row
								at={dated.length}
								rows={rows}
								mark={
									<Dot className="border border-zinc-500 bg-(--panel)" />
								}
								score={
									undated > 1 && (
										<span className="text-xs font-medium tabular-nums text-zinc-500">
											×{undated}
										</span>
									)
								}
							>
								<Scribble seed={`${item.id}-undated`}>
									<span className="block h-4 w-20" />
								</Scribble>
							</Row>
						)}
						{finished && (
							<Row
								at={rows - 1}
								rows={rows}
								mark={<FinishMark />}
								score={
									<ScoreOf
										mu={item.finishScore ?? null}
										latest={false}
									/>
								}
							>
								<span className={entryText(false)}>
									{formatDateMedium(finished)}
								</span>
							</Row>
						)}
					</motion.div>
				</div>
			</ModalPanel>
		</ModalBackdrop>
	);
}

// written out in full, so Tailwind finds both
const PAST_NODE = "bg-[color-mix(in_srgb,var(--node)_62%,var(--panel))]";
const PAST_FILL = "fill-[color-mix(in_srgb,var(--node)_62%,var(--panel))]";
const THREAD =
	"absolute left-[calc(50%-0.5px)] w-px bg-[color-mix(in_srgb,var(--node)_42%,var(--panel))]";

// a date and its score read as one entry
const entryText = (latest: boolean) =>
	`text-sm tabular-nums ${
		latest ? "font-semibold text-zinc-100" : "font-medium text-zinc-300/85"
	}`;

// the score a repeat ended its day on, or the finish's from just before the first repeat; ones from before scores were kept show a quiet dash
function ScoreOf({ mu, latest }: { mu: number | null; latest: boolean }) {
	if (mu == null)
		return <span className="text-sm font-medium text-zinc-600">–</span>;
	return (
		<span className={entryText(latest)}>
			{getDisplayScore(mu).toFixed(1)}
		</span>
	);
}

function Dot({ className }: { className: string }) {
	return (
		<span className={`relative size-(--rail) rounded-full ${className}`} />
	);
}

// the first finish, where the thread ends: an ink tear hanging off it, its belly a dot's size and raised to sit where a dot would
function FinishMark() {
	return (
		<svg
			viewBox="2 0 16 25"
			aria-hidden
			className={`relative aspect-16/25 w-(--rail) translate-y-[-18%] ${PAST_FILL}`}
		>
			<path d="M10 0C11.5 4.5 18 10 18 17A8 8 0 0 1 2 17C2 10 8.5 4.5 10 0Z" />
		</svg>
	);
}

// score | mark on the thread | date
function Row({
	at,
	rows,
	mark,
	score,
	children,
}: {
	at: number;
	rows: number;
	mark: ReactNode;
	score?: ReactNode;
	children: ReactNode;
}) {
	return (
		<motion.div
			variants={rowVariants}
			className="col-span-full grid h-9 grid-cols-subgrid items-center"
		>
			<span className="flex justify-end whitespace-nowrap">{score}</span>
			<span className="relative grid self-stretch place-items-center">
				{at > 0 && <span className={`${THREAD} top-0 h-1/2`} />}
				{at < rows - 1 && (
					<span className={`${THREAD} top-1/2 bottom-0`} />
				)}
				{mark}
			</span>
			<span className="flex justify-start whitespace-nowrap">
				{children}
			</span>
		</motion.div>
	);
}

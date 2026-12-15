import { BaseMediaProps } from "@/types/media";
import { Score } from "@/lib/tierConfig";

type Repeats = Pick<
	BaseMediaProps,
	"repeatCount" | "repeatDates" | "repeatScores"
>;
export type RepeatRow = Repeats & {
	score?: Score | null;
};

// what one more time through is called
export const REPEATS_NAME: Record<string, string> = {
	movie: "Rewatches",
	show: "Rewatches",
	book: "Rereads",
	manga: "Rereads",
	game: "Replays",
};

// never more dates than repeats
export const datedRepeatsOf = ({
	repeatCount = 0,
	repeatDates = [],
}: Repeats) => repeatDates.slice(Math.max(0, repeatDates.length - repeatCount));

// one per dated repeat
export const repeatScoresOf = (item: Repeats): (number | null)[] => {
	const dated = datedRepeatsOf(item).length;
	const kept = dated ? (item.repeatScores ?? []).slice(-dated) : [];
	return [...Array<null>(dated - kept.length).fill(null), ...kept];
};

const muOf = (score?: Score | null) => score?.mu ?? null;

// dates belong to the latest repeats, so -1 drops the newest one
export const repeatsTo = (
	item: RepeatRow,
	next: number,
): Required<Repeats> & Pick<BaseMediaProps, "finishScore"> => {
	const count = item.repeatCount ?? 0;
	const dated = datedRepeatsOf(item);
	const scores = repeatScoresOf(item);
	// until the first repeat the score is the first time's own
	const finish =
		!count && next > 0
			? { finishScore: muOf(item.score) }
			: count && !next
				? { finishScore: null }
				: {};
	if (next > count)
		return {
			...finish,
			repeatCount: next,
			repeatDates: [
				...dated,
				...Array<string>(next - count).fill(new Date().toISOString()),
			],
			repeatScores: [
				...scores,
				...Array<number | null>(next - count).fill(muOf(item.score)),
			],
		};
	const left = Math.max(0, dated.length - (count - next));
	return {
		...finish,
		repeatCount: next,
		repeatDates: dated.slice(0, left),
		repeatScores: scores.slice(0, left),
	};
};

export const latestRepeatOf = (item: Repeats) =>
	datedRepeatsOf(item).at(-1) ?? null;

// a day ends at 4am, not midnight
const DAY_ENDS_AT = 4;
const dayOf = (at: Date | string) => {
	const wall = new Date(at);
	wall.setHours(wall.getHours() - DAY_ENDS_AT);
	return wall.toDateString();
};
// so one logged just before 4am still gets time to be rated
const MIN_FOLLOW_MS = 3 * 60 * 60 * 1000;

// a score saved this soon after a repeat was logged is also what that one ended on
const stillOpen = (loggedAt: Date | string, now: Date) =>
	dayOf(loggedAt) === dayOf(now) ||
	now.getTime() - new Date(loggedAt).getTime() < MIN_FOLLOW_MS;

// the latest repeat settles on the score it holds when its day ends (4am, or 3 hours after logging if later)
export const settleScores = <U extends Partial<RepeatRow>>(
	row: RepeatRow,
	updates: U,
	now = new Date(),
): U => {
	if (updates.score === undefined) return updates;
	const next = { ...row, ...updates };
	const latest = latestRepeatOf(next);
	if (!latest || !stillOpen(latest, now)) return updates;
	const scores = repeatScoresOf(next);
	scores[scores.length - 1] = muOf(updates.score);
	return { ...updates, repeatScores: scores };
};

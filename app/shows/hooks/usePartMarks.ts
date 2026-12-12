"use client";
import { useEffect, useState } from "react";
import { ShowProps, ShowSeasonProps } from "@/types/show";
import { Score, Tier, TIER_PHI_THRESHOLD, getSeedMu } from "@/lib/tierConfig";
import {
	markOf,
	PartPatch,
	withPartPatch,
} from "@/app/shows/utils/animePartMarks";
import {
	canSetAside,
	episodeCountOf,
	isAnimeRow,
	landingEpisode,
	slotIndexAt,
	slotName,
	slotRefFor,
	timelineOf,
} from "@/app/shows/utils/slotRef";
import { useScoreNudge } from "@/hooks/useScoreNudge";
import type { useSlotCursor } from "./useSlotCursor";

type Cursor = ReturnType<typeof useSlotCursor>;

// a part's first score
export type PartBattle = {
	item: ShowProps;
	seed: Score;
	onFinal: (score: Score) => void;
};

export interface UsePartMarksOptions {
	show: ShowProps;
	cursor: Cursor;
	onUpdate: (
		showId: number,
		updates?: Partial<ShowProps>,
		takeAction?: boolean,
	) => void;
	// absent on add form
	onUpdatePart?: (
		showId: number,
		anilistId: number,
		patch: PartPatch,
	) => void | Promise<unknown>;
	// seeds a part score and hand it to the battler
	onPartBattle?: (battle: PartBattle) => void;
	addShow?: boolean;
}

export function usePartMarks({
	show,
	cursor,
	onUpdate,
	onUpdatePart,
	onPartBattle,
	addShow,
}: UsePartMarksOptions) {
	const { line, realIndex, shownIndex } = cursor;

	const canMark = !addShow && !!onUpdatePart && !!onPartBattle;
	const canShowFranchise = canMark && isAnimeRow(show);
	const startsWhole = show.status === "Completed";
	const [franchiseView, setFranchiseView] = useState(startsWhole);

	// null means "the row", and every score/note write branches on it
	const partId =
		canShowFranchise && !franchiseView
			? (line[shownIndex]?.anilistId ?? null)
			: null;
	const mark = markOf(show, partId);

	// notes -- the part's when one is in view, the row's otherwise
	const note = partId != null ? (mark?.note ?? "") : (show.note ?? "");
	const noteSubject =
		partId != null
			? slotName(show, line[shownIndex], shownIndex)
			: undefined;

	// the franchise view belongs to the row it was opened on
	useEffect(() => {
		setFranchiseView(startsWhole);
	}, [show.id, startsWhole]);

	// where a mark is written from the card rather than by the battler
	const write = (anilistId: number, patch: PartPatch) =>
		onUpdatePart?.(show.id, anilistId, patch);

	// +/- 0.1 nudges, aimed at a part
	const { nudge, commit: commitNudge } = useScoreNudge(
		{ ...show, id: partId ?? show.id, score: mark?.score ?? null },
		(anilistId, updates) =>
			write(anilistId, { score: updates?.score ?? null }),
	);

	// part's own score
	const setTier = (anilistId: number, tier: Tier) => {
		const at = slotIndexAt(
			line.findIndex((s) => s.anilistId === anilistId),
		);
		if (at === -1) return;
		const slot = line[at];
		onPartBattle?.({
			item: {
				...show,
				title: slotName(show, slot, at),
				posterUrl: slot.posterUrl ?? show.posterUrl,
			},
			seed: { mu: getSeedMu(tier), phi: TIER_PHI_THRESHOLD[tier] },
			onFinal: (score) => write(anilistId, { score }),
		});
	};

	// part's score clear
	const clearScore = (anilistId: number) => {
		write(anilistId, { score: null });
	};

	// part's own note
	const setNote = (anilistId: number, text: string) => {
		write(anilistId, { note: text || null });
	};

	// a main node takes its sides with it
	const setHidden = (anilistId: number, hidden: boolean) => {
		if (!!markOf(show, anilistId)?.hidden === hidden) return;
		if (
			hidden &&
			!canSetAside(
				line,
				line.find((slot) => slot.anilistId === anilistId),
			)
		)
			return;
		//
		const next = withPartPatch(show, anilistId, { hidden });
		const nextLine = timelineOf(next);
		const nextIndexOf = (slot?: ShowSeasonProps) =>
			slot?.anilistId == null
				? -1
				: nextLine.findIndex((s) => s.anilistId === slot.anilistId);
		const stays = (slot: ShowSeasonProps) => nextIndexOf(slot) !== -1;
		// on to the next entry that stays, else back to the end of the one before
		if (hidden && !stays(line[realIndex])) {
			const ahead = line.slice(realIndex + 1).find(stays);
			const behind = line.slice(0, realIndex).reverse().find(stays);
			const to = ahead ?? behind;
			if (to)
				onUpdate(show.id, {
					...slotRefFor(next, slotIndexAt(nextIndexOf(to))),
					curEpisode: ahead
						? landingEpisode(show, ahead)
						: episodeCountOf(behind),
				});
		}
		// a browsed position shifts with the line, or ends with its entry
		if (cursor.isBrowsing) {
			const at = nextIndexOf(line[shownIndex]);
			if (at === -1) cursor.clear();
			else if (at !== shownIndex) cursor.browse(slotIndexAt(at));
		}

		if (addShow) {
			onUpdate(show.id, {
				parts: {
					...(show.parts ?? {}),
					[String(anilistId)]: {
						...(show.parts?.[String(anilistId)] ?? { score: null }),
						hidden,
					},
				},
			});
			return;
		}
		write(anilistId, { hidden });
	};

	const toggleFranchise = () => {
		cursor.clear();
		setFranchiseView((was) => !was);
	};

	const exitFranchise = () => setFranchiseView(false);

	return {
		partId,
		mark,
		note,
		noteSubject,
		// undefined where the control has nothing to offer
		franchiseView: canShowFranchise ? franchiseView : undefined,
		toggleFranchise,
		exitFranchise,
		write,
		setTier,
		clearScore,
		setNote,
		setHidden,
		nudge,
		commitNudge,
	};
}

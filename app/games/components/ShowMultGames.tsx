import { IGDBProps } from "@/types/game";
import { X, DiamondPlus } from "lucide-react";
import Image from "next/image";
import { Loading } from "@/app/components/ui/Loading";
import { ModalBackdrop, ModalPanel } from "@/app/components/ui/ModalMotion";
import { useEscapeClose } from "@/hooks/useEscapeClose";

interface MultSearchProps {
	onClose: (action: "manualAdd" | null) => void;
	prompt: string;
	games: IGDBProps[];
	onClickedGame: (book: IGDBProps) => void;
	isLoading?: boolean;
}

export function ShowMultGames({
	onClose,
	games,
	prompt,
	onClickedGame,
	isLoading,
}: MultSearchProps) {
	useEscapeClose(() => onClose(null));
	return (
		<ModalBackdrop className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 overflow-x-hidden">
			{/* Modal content */}
			<ModalPanel className="relative bg-[#121212] backdrop-blur-xl border border-zinc-800/50 rounded-2xl p-6 w-full max-w-2xl max-h-[80vh] flex flex-col shadow-xl">
				{isLoading && (
					<Loading
						customStyle={"border-emerald-400 h-8 w-8"}
						text="Searching..."
					/>
				)}
				{/* ACTION BUTTON */}
				<div className="absolute right-3 top-3 flex items-center gap-2">
					{/* ADD */}
					<button
						className="hidden lg:block py-1.5 px-5 rounded-lg bg-zinc-800/50 hover:bg-green-600/20 hover:cursor-pointer transition-all group"
						onClick={() => {
							onClose("manualAdd");
						}}
						title={"Manually Add"}
					>
						<DiamondPlus className="w-5 h-5 text-gray-400 group-hover:text-green-500  transition-colors" />
					</button>
					{/* CLOSE -- go back to detail page*/}
					<button
						className="py-1.5 px-2 rounded-lg bg-zinc-800/50 hover:bg-red-600/50 
                  hover:cursor-pointer transition-all group"
						onClick={() => {
							onClose(null);
						}}
						title={"Close"}
					>
						<X className="w-5 h-5 text-gray-400 group-hover:text-red-300 transition-colors" />
					</button>
				</div>

				{/* TITLE */}
				{prompt ? (
					<h2 className="text-xl font-semibold text-white mb-4">
						Search Results:
						<span className="text-gray-200 text-lg"> {prompt}</span>
					</h2>
				) : (
					<h2 className="text-xl font-semibold text-white mb-4">
						Search Results
					</h2>
				)}

				<div className="overflow-y-auto space-y-2.5">
					{games.length === 0 ? (
						<p className="text-gray-400">No games found.</p>
					) : (
						games.map((game, index) => (
							<button
								key={`${game.igdbId}-${index}`}
								className="relative w-full text-left p-2 rounded-xl bg-zinc-800/60 hover:bg-zinc-600/40 transition flex gap-5 hover:cursor-pointer"
								onClick={() => onClickedGame(game)}
							>
								{/* COVER */}
								<div className="w-14 h-21 shrink-0">
									{game.cover_url ? (
										<Image
											src={game.cover_url!}
											alt={game.title || "Untitled"}
											width={50}
											height={75}
											className="w-full h-full object-fill rounded-sm"
										/>
									) : (
										<div className="w-full h-full bg-linear-to-br from-zinc-700 to-zinc-800 rounded-sm border border-zinc-600/30"></div>
									)}
								</div>
								{/* DETAILS */}
								<div className="flex flex-col flex-1 min-w-0">
									<span className="text-lg font-medium text-zinc-100 truncate">
										{game.title || "Untitled"}
									</span>
									{game.developer ? (
										<span className="text-sm text-gray-400 truncate max-w-135">
											{game.developer[0]?.name ||
												"Unknown Studio"}
										</span>
									) : (
										<span className="text-sm text-gray-400 truncate max-w-135">
											Unknown Studio
										</span>
									)}
									{game.released_year ? (
										<span className="text-xs text-gray-500 truncate max-w-135">
											First released: {game.released_year}
										</span>
									) : (
										<span className="text-xs text-gray-500 truncate max-w-135">
											First released: Unknown
										</span>
									)}
								</div>
							</button>
						))
					)}
				</div>
			</ModalPanel>
		</ModalBackdrop>
	);
}

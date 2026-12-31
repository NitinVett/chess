import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Chess, Move, PieceSymbol, Square } from 'chess.js';
import type { MoveRecord, PlayerColor } from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

interface ChessBoardProps {
  chess: Chess;
  orientation: PlayerColor;
  canInteract: boolean;
  lastMove: MoveRecord | null;
  checkSquare: Square | null;
  bestMoveArrow?: { from: Square; to: Square } | null;
  onMove: (from: Square, to: Square, promotion?: PieceSymbol) => boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
const PROMOTION_PIECES: PieceSymbol[] = ['q', 'n', 'r', 'b'];

// Nocturne Salon warm parchment & walnut palette
const LIGHT_SQ = '#e5d8c3';
const DARK_SQ = '#8a694c';

interface DragState {
  from: Square;
  piece: PieceSymbol;
  color: PlayerColor;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  isDragging: boolean;
  wasAlreadySelected: boolean;
  hoverSquare: Square | null;
}

interface PendingPromotion {
  from: Square;
  to: Square;
  color: PlayerColor;
}

function squareToGrid(square: Square, orientation: PlayerColor): { col: number; row: number } {
  const fileIdx = square.charCodeAt(0) - 97; // 0..7
  const rankIdx = 8 - Number.parseInt(square[1], 10); // 0..7 (8 -> 0, 1 -> 7)
  if (orientation === 'w') {
    return { col: fileIdx, row: rankIdx };
  }
  return { col: 7 - fileIdx, row: 7 - rankIdx };
}

function pointToSquare(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  orientation: PlayerColor
): Square | null {
  const relX = clientX - rect.left;
  const relY = clientY - rect.top;
  if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) {
    return null;
  }
  const col = Math.min(7, Math.max(0, Math.floor((relX / rect.width) * 8)));
  const row = Math.min(7, Math.max(0, Math.floor((relY / rect.height) * 8)));
  const fileIdx = orientation === 'w' ? col : 7 - col;
  const rankIdx = orientation === 'w' ? row : 7 - row;
  return `${FILES[fileIdx]}${RANKS[rankIdx]}` as Square;
}

export function ChessBoard({
  chess,
  orientation,
  canInteract,
  lastMove,
  checkSquare,
  bestMoveArrow,
  onMove,
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);

  const fen = chess.fen();
  const turn = chess.turn();

  // Reset transient selection/promotion whenever the board position changes
  useEffect(() => {
    setSelectedSquare(null);
    setDragState(null);
    setPendingPromotion(null);
  }, [fen]);

  // Escape cancels pending promotion or selection
  useEffect(() => {
    if (!pendingPromotion && !selectedSquare) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingPromotion(null);
        setSelectedSquare(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingPromotion, selectedSquare]);

  // Map square -> piece for O(1) lookup
  const pieceMap = useMemo(() => {
    const map = new Map<Square, { type: PieceSymbol; color: PlayerColor }>();
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell) {
          map.set(cell.square, { type: cell.type, color: cell.color });
        }
      }
    }
    return map;
  }, [chess, fen]);

  // Legal moves from the currently selected or dragged square
  const activeSource = dragState?.from ?? selectedSquare;
  const legalMovesForActive = useMemo<Move[]>(() => {
    if (!canInteract || !activeSource) return [];
    return chess.moves({ square: activeSource, verbose: true });
  }, [canInteract, activeSource, chess, fen]);

  const legalTargetMap = useMemo(() => {
    const map = new Map<Square, Move[]>();
    for (const move of legalMovesForActive) {
      const existing = map.get(move.to);
      if (existing) {
        existing.push(move);
      } else {
        map.set(move.to, [move]);
      }
    }
    return map;
  }, [legalMovesForActive]);

  const attemptMove = useCallback(
    (from: Square, to: Square) => {
      const matching = chess
        .moves({ square: from, verbose: true })
        .filter((m) => m.to === to);
      if (matching.length === 0) return false;

      const isPromotion = matching.some((m) => Boolean(m.promotion));
      if (isPromotion) {
        const piece = pieceMap.get(from);
        setPendingPromotion({
          from,
          to,
          color: piece?.color ?? turn,
        });
        setSelectedSquare(null);
        return true;
      }

      const moved = onMove(from, to);
      if (moved) {
        setSelectedSquare(null);
      }
      return moved;
    },
    [chess, onMove, pieceMap, turn]
  );

  // Global pointer tracking while dragging a piece
  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = boardRef.current?.getBoundingClientRect();
      const hoverSquare = rect
        ? pointToSquare(e.clientX, e.clientY, rect, orientation)
        : null;

      setDragState((prev) => {
        if (!prev) return null;
        const dx = e.clientX - prev.startX;
        const dy = e.clientY - prev.startY;
        const isDragging = prev.isDragging || Math.hypot(dx, dy) > 4;
        return {
          ...prev,
          currentX: e.clientX,
          currentY: e.clientY,
          isDragging,
          hoverSquare,
        };
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      const rect = boardRef.current?.getBoundingClientRect();
      const dropSquare = rect
        ? pointToSquare(e.clientX, e.clientY, rect, orientation)
        : null;

      setDragState((prev) => {
        if (!prev) return null;
        if (prev.isDragging) {
          if (dropSquare && dropSquare !== prev.from) {
            attemptMove(prev.from, dropSquare);
          } else if (dropSquare === prev.from) {
            setSelectedSquare(prev.from);
          } else {
            setSelectedSquare(null);
          }
        } else {
          // Was a click, not a drag: toggle selection off if it was already selected
          if (prev.wasAlreadySelected) {
            setSelectedSquare(null);
          } else {
            setSelectedSquare(prev.from);
          }
        }
        return null;
      });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState !== null, orientation, attemptMove]);

  const handleSquarePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    square: Square
  ) => {
    if (e.button !== 0 || pendingPromotion) return;
    if (!canInteract) return;

    // If a piece is already selected and this square is a legal destination, move immediately
    if (selectedSquare && legalTargetMap.has(square)) {
      e.preventDefault();
      attemptMove(selectedSquare, square);
      return;
    }

    const piece = pieceMap.get(square);
    if (piece && piece.color === turn) {
      e.preventDefault();
      const wasAlreadySelected = selectedSquare === square;
      setSelectedSquare(square);
      setDragState({
        from: square,
        piece: piece.type,
        color: piece.color,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        isDragging: false,
        wasAlreadySelected,
        hoverSquare: square,
      });
    } else {
      setSelectedSquare(null);
    }
  };

  // Ordered squares based on board orientation
  const orderedSquares = useMemo(() => {
    const result: Array<{
      square: Square;
      isLight: boolean;
      rankLabel: string | null;
      fileLabel: string | null;
    }> = [];

    const rowIndices = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
    const colIndices = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

    rowIndices.forEach((rankIdx, visualRow) => {
      colIndices.forEach((fileIdx, visualCol) => {
        const square = `${FILES[fileIdx]}${RANKS[rankIdx]}` as Square;
        const isLight = (fileIdx + rankIdx) % 2 === 0;
        result.push({
          square,
          isLight,
          rankLabel: visualCol === 0 ? RANKS[rankIdx] : null,
          fileLabel: visualRow === 7 ? FILES[fileIdx] : null,
        });
      });
    });

    return result;
  }, [orientation]);

  // Compute SVG arrow geometry in a 0..800 coordinate system (each square = 100x100)
  const arrowGeometry = useMemo(() => {
    if (!bestMoveArrow) return null;
    const fromPos = squareToGrid(bestMoveArrow.from, orientation);
    const toPos = squareToGrid(bestMoveArrow.to, orientation);
    const x1 = fromPos.col * 100 + 50;
    const y1 = fromPos.row * 100 + 50;
    const x2 = toPos.col * 100 + 50;
    const y2 = toPos.row * 100 + 50;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return null;

    // Trim shaft slightly at start & end so arrowhead sits crisply on target center
    const startTrim = 16;
    const endTrim = 24;
    const ux = dx / len;
    const uy = dy / len;

    return {
      sx: x1 + ux * startTrim,
      sy: y1 + uy * startTrim,
      ex: x2 - ux * endTrim,
      ey: y2 - uy * endTrim,
      tipX: x2 - ux * 6,
      tipY: y2 - uy * 6,
      angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    };
  }, [bestMoveArrow, orientation]);

  // Promotion overlay placement
  const promotionOverlay = useMemo(() => {
    if (!pendingPromotion) return null;
    const { col, row } = squareToGrid(pendingPromotion.to, orientation);
    const anchorTop = row === 0;
    return {
      col,
      anchorTop,
      color: pendingPromotion.color,
    };
  }, [pendingPromotion, orientation]);

  const squareSizePx = boardRef.current ? boardRef.current.getBoundingClientRect().width / 8 : 72;

  return (
    <div className="rounded-[12px] border border-[#d4a959]/25 bg-gradient-to-br from-[#2d241c] to-[#18130f] p-2 shadow-[0_24px_60px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,240,210,0.08)] sm:p-2.5">
      <div
        ref={boardRef}
        className="relative aspect-square w-full select-none touch-none overflow-hidden rounded-[4px] border border-black/65"
        role="grid"
        aria-label="Chessboard"
      >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {orderedSquares.map(({ square, isLight, rankLabel, fileLabel }) => {
          const piece = pieceMap.get(square);
          const isSelected = selectedSquare === square;
          const isLastMoveSq =
            lastMove !== null && (lastMove.from === square || lastMove.to === square);
          const isCheck = checkSquare === square;
          const isLegalTarget = legalTargetMap.has(square);
          const isCaptureTarget = isLegalTarget && (Boolean(piece) || legalTargetMap.get(square)?.some((m) => m.flags.includes('e')));
          const isDragOrigin = Boolean(dragState?.isDragging && dragState.from === square);
          const isDragHoverLegal = Boolean(
            dragState?.isDragging && dragState.hoverSquare === square && isLegalTarget
          );
          const isMovablePiece = canInteract && piece?.color === turn;

          return (
            <div
              key={square}
              data-square={square}
              onPointerDown={(e) => handleSquarePointerDown(e, square)}
              className={`relative flex items-center justify-center ${
                isMovablePiece || isLegalTarget ? 'cursor-pointer' : 'cursor-default'
              }`}
              style={{
                backgroundColor: isLight ? LIGHT_SQ : DARK_SQ,
              }}
            >
              {/* Last-move highlight */}
              {isLastMoveSq && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ backgroundColor: 'rgba(212, 169, 89, 0.44)' }}
                />
              )}

              {/* Selected square highlight */}
              {isSelected && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ backgroundColor: 'rgba(212, 169, 89, 0.56)' }}
                />
              )}

              {/* King in check radial glow */}
              {isCheck && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(ellipse at center, rgba(235, 58, 58, 0.92) 0%, rgba(205, 34, 34, 0.65) 45%, rgba(169, 0, 0, 0) 82%)',
                  }}
                />
              )}

              {/* Drag hover highlight on legal target */}
              {isDragHoverLegal && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundColor: 'rgba(212, 169, 89, 0.38)',
                    boxShadow: 'inset 0 0 0 3px rgba(244, 237, 226, 0.5)',
                  }}
                />
              )}

              {/* Coordinate labels */}
              {rankLabel && (
                <span
                  className="pointer-events-none absolute top-[2px] left-[3px] text-[10px] leading-none font-bold sm:text-[11px]"
                  style={{ color: isLight ? '#73553b' : '#ecdcc4' }}
                >
                  {rankLabel}
                </span>
              )}
              {fileLabel && (
                <span
                  className="pointer-events-none absolute right-[3px] bottom-[2px] text-[10px] leading-none font-bold sm:text-[11px]"
                  style={{ color: isLight ? '#73553b' : '#ecdcc4' }}
                >
                  {fileLabel}
                </span>
              )}

              {/* Piece */}
              {piece && (
                <div
                  className={`pointer-events-none z-10 h-[86%] w-[86%] transition-opacity duration-75 ${
                    isDragOrigin ? 'opacity-25' : 'opacity-100'
                  }`}
                >
                  <ChessPieceSvg type={piece.type} color={piece.color} />
                </div>
              )}

              {/* Legal move hints */}
              {isLegalTarget && !isDragHoverLegal && (
                isCaptureTarget ? (
                  <div
                    className="pointer-events-none absolute inset-0 z-20"
                    style={{
                      background:
                        'radial-gradient(transparent 0%, transparent 78%, rgba(20, 26, 20, 0.34) 79%)',
                    }}
                  />
                ) : (
                  <div className="pointer-events-none z-20 h-[28%] w-[28%] rounded-full bg-black/24 transition-transform duration-100" />
                )
              )}
            </div>
          );
        })}
      </div>

      {/* Best-move engine arrow (inline Stockfish) */}
      {arrowGeometry && (
        <svg
          viewBox="0 0 800 800"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        >
          <line
            x1={arrowGeometry.sx}
            y1={arrowGeometry.sy}
            x2={arrowGeometry.ex}
            y2={arrowGeometry.ey}
            stroke="#d4a959"
            strokeWidth="15"
            strokeLinecap="round"
            opacity="0.88"
          />
          <polygon
            points="0,-22 36,0 0,22"
            fill="#d4a959"
            opacity="0.94"
            transform={`translate(${arrowGeometry.tipX}, ${arrowGeometry.tipY}) rotate(${arrowGeometry.angle}) translate(-32, 0)`}
          />
        </svg>
      )}

      {/* Inline promotion picker */}
      {pendingPromotion && promotionOverlay && (
        <div
          className="absolute inset-0 z-40 bg-black/60 backdrop-blur-[1px]"
          onPointerDown={() => setPendingPromotion(null)}
        >
          <div
            className="absolute flex w-[12.5%] flex-col overflow-hidden rounded-[6px] border border-[#d4a959]/35 bg-[#1d1814] shadow-[0_12px_32px_rgba(0,0,0,0.8)]"
            style={{
              left: `${promotionOverlay.col * 12.5}%`,
              top: promotionOverlay.anchorTop ? 0 : undefined,
              bottom: promotionOverlay.anchorTop ? undefined : 0,
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {(promotionOverlay.anchorTop
              ? PROMOTION_PIECES
              : [...PROMOTION_PIECES].reverse()
            ).map((promoPiece) => (
              <button
                key={promoPiece}
                type="button"
                aria-label={`Promote to ${promoPiece}`}
                onClick={() => {
                  onMove(pendingPromotion.from, pendingPromotion.to, promoPiece);
                  setPendingPromotion(null);
                }}
                className="flex aspect-square w-full items-center justify-center bg-[#251f1a] p-[7%] transition-colors hover:bg-[#d4a959]/45 focus:bg-[#d4a959]/45 focus:outline-none"
              >
                <ChessPieceSvg type={promoPiece} color={promotionOverlay.color} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Floating dragged ghost piece */}
      {dragState?.isDragging && (
        <div
          className="pointer-events-none fixed z-50"
          style={{
            left: dragState.currentX,
            top: dragState.currentY,
            width: squareSizePx * 1.04,
            height: squareSizePx * 1.04,
            transform: 'translate(-50%, -50%) scale(1.04)',
            filter: 'drop-shadow(0 10px 16px rgba(0, 0, 0, 0.55))',
          }}
        >
          <ChessPieceSvg type={dragState.piece} color={dragState.color} />
        </div>
      )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRibbon } from '@/components/ChevronRibbon';
import { FeltBackground } from '@/components/FeltBackground';
import { OfflineBanner } from '@/components/OfflineBanner';
import {
  Board,
  Button,
  Icon,
  OptionButton,
  ScoreChip,
  Sheet,
  Tile,
  Toast,
  type BoardTileView,
  type ToastKind,
} from '@/components/ui';
import { DraggableRackTile } from '@/components/game/DraggableRackTile';
import { ALPHABET_GROUPS } from '@/constants/alphabet';
import { CURRENT_VERSIONS, getGloss, getLexicon, TILESET, tokeniseWord } from '@/engine/lexicon';
import {
  planBotAction,
  preloadBotTrie,
  getBotTrie,
  type BotDifficulty,
} from '@/engine/bot-runtime';
import {
  clearActiveGame,
  loadActiveGame,
  saveActiveGame,
  saveLastResult,
  type GameMode,
} from '@/engine/game-storage';
import {
  applyAction,
  boostCost,
  boostPick,
  boostRemaining,
  checkResumeCompatibility,
  enumeratePlays,
  type BotMove,
  type BoostType,
  type GameState,
  type Move,
  type Player,
} from '../../../../packages/engine/src/index.ts';
import { cellKey } from '../../../../packages/core/src/board.ts';
import { analyzePlacement } from '../../../../packages/core/src/analyze.ts';
import { validatePlacement } from '../../../../packages/core/src/validate.ts';
import { extractWords } from '../../../../packages/core/src/words.ts';
import { getSeenMoves, markMovesSeen } from '@/lib/seen-moves';
import { addPlayedWords, addVocabularyWord } from '@/lib/vocabulary';
import { recordFinishedGame } from '@/lib/stats';
import { grantDailyReward, spendNgodaForBoost, useFreeTrial, useWallet } from '@/lib/wallet';
import { hasFreeTrial, totalNgoda, type TrialBoost } from '@/lib/wallet-core';
import { useSettings } from '@/lib/settings';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { hapticTap, playSound, type SoundEvent } from '@/lib/sound';
import {
  appendMove,
  isOnlineGameId,
  newMoveId,
  onlineErrorCopy,
  onlineStateFromPayload,
  placementsFromPending,
  type OnlineMoveRequest,
  type OnlinePendingMove,
} from '@/lib/online-core';
import {
  buildOnlineMoveRequest,
  loadOnlineGame,
  submitOnlineMoveRequest,
  useOnlineBoost,
  type LoadedOnlineGame,
  type OnlineFailure,
  type OnlineSubmitData,
} from '@/lib/online';
import { loadFlags, markGuestWarningSeen } from '@/lib/flags';
import { syncPushToken } from '@/lib/push';
import { colors, fonts, layout, radii, shadows, spacing, type as typography } from '@/theme/theme';

type SheetName =
  | 'pause'
  | 'exchange'
  | 'passConfirm'
  | 'tiles'
  | 'abandonConfirm'
  | 'blank'
  | 'gloss'
  | 'version'
  | 'boostOffer'
  | 'hint'
  | 'spy'
  | 'swapPick'
  | 'quick'
  | null;

interface HintReveal {
  word: string;
  units: string[];
  definitionEnglish?: string;
  where: string;
  placements: Array<{ row: number; col: number }>;
}

const BOOST_META: Record<BoostType, { label: string; detail: string }> = {
  HINT: { label: 'Hint', detail: 'See one word you can play, with its meaning' },
  SHOW_WHERE: { label: 'Show where', detail: 'Highlight where the hint word fits' },
  QUICK_WORD: { label: 'Quick Word', detail: 'Highlight one word you can play. You decide to play it or not' },
  WORD_SPY: { label: 'Word Spy', detail: 'Reveal 3 tiles from the opponent rack until your turn ends' },
  SWAP_TILE: { label: 'Swap a Tile', detail: 'Swap one rack tile for a new one. Your turn continues' },
};
const BOOST_BUTTONS: BoostType[] = ['HINT', 'QUICK_WORD', 'WORD_SPY', 'SWAP_TILE'];
const BOOST_ICONS: Record<BoostType, string> = {
  HINT: 'tips_and_updates',
  SHOW_WHERE: 'tips_and_updates',
  QUICK_WORD: 'bolt',
  WORD_SPY: 'visibility',
  SWAP_TILE: 'swap_horiz',
};
const BOOST_NAMES: Record<string, string> = {
  HINT: 'a Hint',
  SHOW_WHERE: 'Show where',
  QUICK_WORD: 'Quick Word',
  WORD_SPY: 'Word Spy',
  SWAP_TILE: 'Swap a Tile',
};

interface Notice {
  message: string;
  kind: ToastKind;
  actionLabel?: string;
  onAction?: () => void;
}

interface DragState {
  tileId: string;
  source: 'rack' | 'board';
  target: { row: number; col: number } | null;
}

interface DragBox {
  x: number;
  y: number;
  size: number;
  scrollX: number;
  scrollY: number;
}

interface GlossInfo {
  word: string;
  units: string[];
  definitionEnglish?: string;
  partOfSpeech?: string;
  exampleSentence?: string;
}

const ALPHABET_UNITS = ALPHABET_GROUPS.flatMap((group) => group.units);
const RACK_SLOTS = 7;
const GHOST_SIZE = 44;
const ZOOM_MIN_SCALE = 1;
const ZOOM_MAX_SCALE = 2.4;
const ZOOM_DOUBLE_TAP_MS = 300;

function touchDistance(touches: ReadonlyArray<{ pageX: number; pageY: number }>): number {
  if (touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.hypot(dx, dy);
}

function turnLabel(name: string): string {
  return name === 'You' ? 'Your turn' : `${name}'s turn`;
}

function rejectionCopy(reason?: string, word?: string): string {
  switch (reason) {
    case 'NOT_IN_LEXICON':
      return `'${word ?? ''}' is an invalid word`;
    case 'NOT_IN_LINE':
      return 'Tiles must be in one row or column';
    case 'GAP':
      return "There's a gap between your tiles";
    case 'OFF_CENTRE':
      return 'The first word must cover the centre star';
    case 'DISCONNECTED':
      return 'Your word must connect to tiles on the board';
    case 'TOO_SHORT':
      return 'Words need at least 2 tiles';
    case 'NO_TILES':
      return 'Place at least one tile first';
    default:
      return 'That play cannot be placed.';
  }
}

function engineErrorCopy(error?: string): string {
  switch (error) {
    case 'NO_TILES':
      return 'Place at least one tile first.';
    case 'TILES_PLACED':
      return 'Recall your placed tiles first.';
    case 'GAME_FINISHED':
      return 'This game has ended.';
    case 'CELL_OCCUPIED':
      return 'That square already has a tile.';
    case 'TILE_NOT_IN_RACK':
      return 'That tile is not in the rack.';
    case 'BAG_TOO_SMALL':
      return 'The bag does not have enough tiles.';
    case 'BLANK_NEEDS_TOKEN':
      return 'Choose a unit for the blank tile.';
    case 'INVALID_BLANK_TOKEN':
      return 'Choose a unit from the list.';
    case 'NO_TILES_SELECTED':
      return 'Choose at least one tile to exchange.';
    case 'BOOST_CAP_REACHED':
      return 'No uses of this boost left in this game.';
    case 'BAG_EMPTY':
      return 'The bag is empty.';
    case 'NO_OPPONENT_RACK':
      return 'There are no opponent tiles to reveal.';
    case 'BOOST_UNKNOWN':
      return 'That boost is not available.';
    case 'ACTION_FAILED':
      return 'That action is not possible now.';
    default:
      return 'That action is not possible now.';
  }
}

const BAR_ICONS: Record<string, string> = {
  '☰': 'menu',
  '⇢': 'send_to_mobile',
  '↺': 'replay',
  '⇄': 'swap_horiz',
  '⤨': 'swap_vert',
};

function BarIcon({
  glyph,
  count,
  label,
  onPress,
  disabled = false,
  style,
}: {
  glyph: string;
  count?: number;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const iconName = BAR_ICONS[glyph];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.barButton,
        count !== undefined && styles.barButtonCount,
        style,
        pressed && styles.pressed,
        disabled && styles.barButtonDisabled,
      ]}
    >
      {count !== undefined ? (
        <Text style={styles.barCount}>{count}</Text>
      ) : iconName ? (
        <Icon name={iconName} size={20} color={colors.ink} />
      ) : (
        <Text style={styles.barGlyph}>{glyph}</Text>
      )}
    </Pressable>
  );
}

/** S-11 Game Board: practice vs Muku and online play with tap/drag tiles, zoom, live points and auto turns. */
interface FlightTile {
  key: string;
  unit: string;
  points: number;
  blank: boolean;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  size: number;
}

interface MoveAnimState {
  move: Move;
  index: number;
}

/** Finds a free cell row above (or below) the placed word for the score bubble. */
function computeBubbleLayout(
  width: number,
  pending: ReadonlyArray<{ row: number; col: number }>,
  board: ReadonlyArray<{ row: number; col: number }>,
  text: string,
): { left: number; top: number; width: number; height: number } {
  const outer = Math.max(250, Math.round(width));
  const cell = (outer - 18) / 15;
  const pitch = cell + 1;
  const height = 26;
  const boxWidth = Math.min(190, Math.max(46, 18 + text.length * 6.6));
  const rows = pending.map((tile) => tile.row);
  const cols = pending.map((tile) => tile.col);
  const minRow = Math.min(...rows);
  const maxRow = Math.max(...rows);
  const minCol = Math.min(...cols);
  const maxCol = Math.max(...cols);
  const centerX = 2 + (minCol - 1) * pitch + ((maxCol - minCol + 1) * pitch - 1) / 2;
  const left = Math.max(2, Math.min(outer - boxWidth - 2, centerX - boxWidth / 2));
  const occupied = new Set<string>();
  for (const tile of [...board, ...pending]) occupied.add(`${tile.row},${tile.col}`);
  const spanStart = Math.max(1, Math.floor((left - 2) / pitch) + 1);
  const spanEnd = Math.min(15, Math.floor((left - 2 + boxWidth) / pitch) + 1);
  const rowFree = (row: number) => {
    if (row < 1 || row > 15) return false;
    for (let col = spanStart; col <= spanEnd; col += 1) {
      if (occupied.has(`${row},${col}`)) return false;
    }
    return true;
  };
  let targetRow = -1;
  for (let row = minRow - 1; row >= 1; row -= 1) {
    if (rowFree(row)) {
      targetRow = row;
      break;
    }
  }
  if (targetRow === -1) {
    for (let row = maxRow + 1; row <= 15; row += 1) {
      if (rowFree(row)) {
        targetRow = row;
        break;
      }
    }
  }
  const top = targetRow === -1 ? 2 : 2 + (targetRow - 1) * pitch + (cell - height) / 2;
  return { left, top, width: boxWidth, height };
}

/** Opponent tiles fly from the opponent rack area to their board squares. */
function MoveFlight({ tiles, onDone }: { tiles: FlightTile[]; onDone: () => void }) {
  const values = useRef(tiles.map(() => new Animated.Value(0))).current;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    const anims = tiles.map((_, index) =>
      Animated.timing(values[index], {
        toValue: 1,
        duration: 520,
        delay: index * 70,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    );
    const total = 520 + Math.max(0, tiles.length - 1) * 70 + 140;
    const timer = setTimeout(() => doneRef.current(), total);
    Animated.parallel(anims).start();
    return () => {
      clearTimeout(timer);
      anims.forEach((anim) => anim.stop());
    };
    // Run once for this flight. A new move mounts a new flight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flightLayer]}>
      {tiles.map((tile, index) => {
        const value = values[index];
        const translateX = value.interpolate({ inputRange: [0, 1], outputRange: [tile.fromX, tile.toX] });
        const translateY = value.interpolate({ inputRange: [0, 1], outputRange: [tile.fromY, tile.toY] });
        return (
          <Animated.View
            key={tile.key}
            style={[styles.flightTile, { transform: [{ translateX }, { translateY }] }]}
          >
            <Tile unit={tile.blank ? null : tile.unit} points={tile.points} blank={tile.blank} size={tile.size} />
          </Animated.View>
        );
      })}
    </View>
  );
}

export default function GameScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const settings = useSettings();
  const reduceMotion = useReduceMotion();
  const online = useOnlineStatus();
  const params = useLocalSearchParams<{ gameId?: string }>();
  const onlineGameId = isOnlineGameId(params.gameId) ? params.gameId : null;
  const isOnlineGame = onlineGameId !== null;

  const [game, setGame] = useState<GameState | null>(null);
  const [boostsOn, setBoostsOn] = useState(true);
  const boosts = isOnlineGame ? game?.showBoosts !== false : boostsOn;
  const wallet = useWallet();
  const ngodaBalance = wallet ? totalNgoda(wallet) : 0;
  const [offerBoost, setOfferBoost] = useState<BoostType | null>(null);
  const [offerFree, setOfferFree] = useState(false);
  const [hintReveal, setHintReveal] = useState<HintReveal | null>(null);
  const [quickMove, setQuickMove] = useState<BotMove | null>(null);
  const [quickFree, setQuickFree] = useState(false);
  const [swapTileId, setSwapTileId] = useState<string | null>(null);
  const [swapFree, setSwapFree] = useState(false);
  const [mode, setMode] = useState<GameMode>('bot');
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [loading, setLoading] = useState(true);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [exchangeSelected, setExchangeSelected] = useState<string[]>([]);
  const [blankTarget, setBlankTarget] = useState<{ row: number; col: number } | null>(null);
  const [blankUnit, setBlankUnit] = useState('a');
  const [invalidCells, setInvalidCells] = useState<string[]>([]);
  const [moveAnim, setMoveAnim] = useState<MoveAnimState | null>(null);
  const [flightTiles, setFlightTiles] = useState<FlightTile[] | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [zoomFocus, setZoomFocus] = useState<{ row: number; col: number } | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [boardViewport, setBoardViewport] = useState({
    width: Math.max(200, window.width - 4),
    height: Math.max(200, window.height - 220),
  });
  const [enterCells, setEnterCells] = useState<string[]>([]);
  const [enterRackIds, setEnterRackIds] = useState<string[]>([]);
  const [botThinking, setBotThinking] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [gloss, setGloss] = useState<GlossInfo | null>(null);
  const [versionWarning, setVersionWarning] = useState<string[]>([]);
  const [onlineBagCount, setOnlineBagCount] = useState(0);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [sendingOnline, setSendingOnline] = useState(false);
  const [usingOnlineBoost, setUsingOnlineBoost] = useState(false);
  const [pendingOnlineMove, setPendingOnlineMove] = useState<OnlinePendingMove | null>(null);
  const [onlineLoadError, setOnlineLoadError] = useState<string | null>(null);
  const [guestWarning, setGuestWarning] = useState(false);
  const pendingOnlineRef = useRef<OnlinePendingMove | null>(null);
  const sendingOnlineRef = useRef(false);
  const usingOnlineBoostRef = useRef(false);
  const boostRequestRef = useRef<{ key: string; id: string } | null>(null);
  const zoomHRef = useRef<ScrollViewInstance>(null);
  const zoomVRef = useRef<ScrollViewInstance>(null);
  const boardWrapRef = useRef<ComponentRef<typeof View>>(null);
  const zoomBoardWrapRef = useRef<ComponentRef<typeof View>>(null);
  const rackTrayRef = useRef<ComponentRef<typeof View>>(null);
  const rackBoxRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const dragBoxRef = useRef<DragBox | null>(null);
  const dragPointRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const ghostPos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const ghostSizeRef = useRef(44);
  const zoomScrollRef = useRef({ x: 0, y: 0 });
  const zoomScaleRef = useRef(1);
  const pinchRef = useRef({ active: false, startDistance: 0, startScale: 1 });
  const lastZoomTapRef = useRef<{ key: string; time: number } | null>(null);
  const zoomTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTapRef = useRef<{ row: number; col: number } | null>(null);
  const boardTapRef = useRef<(row: number, col: number) => void>(() => {});
  const lastBotKeyRef = useRef<string | null>(null);
  const finishingRef = useRef(false);
  const finishAfterFlightRef = useRef<{ state: GameState; boostsOn: boolean } | null>(null);

  const ctx = useMemo(() => ({ lexicon: getLexicon(), tileSet: TILESET }), []);
  const trayWidth = Math.max(280, Math.min(layout.maxAppWidth - 16, window.width - 16));
  const tileSize = Math.floor((trayWidth - 18 - RACK_SLOTS * 4) / RACK_SLOTS);
  const viewportWidth = Math.max(200, boardViewport.width);
  const viewportHeight = Math.max(200, boardViewport.height);
  const boardMax = Math.max(250, Math.min(window.width - 4, viewportWidth, viewportHeight));
  // Keep each zoomed cell at least 44 px: 44 * 15 + gaps/padding/border = 700.
  const zoomBaseWidth = Math.max(700, Math.round(Math.max(boardMax, Math.min(viewportWidth, 420)) * 2.2));
  const zoomWidth = Math.round(zoomBaseWidth * zoomScale);
  const zoomOffsetX = Math.max(0, Math.round((zoomWidth - viewportWidth) / 2));
  const zoomOffsetY = Math.max(0, Math.round((zoomWidth - viewportHeight) / 2));
  zoomScaleRef.current = zoomScale;

  const pinchResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (event) => event.nativeEvent.touches.length >= 2,
      onStartShouldSetPanResponderCapture: (event) => event.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponder: (event) => event.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponderCapture: (event) => event.nativeEvent.touches.length >= 2,
      onPanResponderGrant: (event) => {
        pinchRef.current = {
          active: true,
          startDistance: touchDistance(event.nativeEvent.touches),
          startScale: zoomScaleRef.current,
        };
        if (zoomTapTimerRef.current) {
          clearTimeout(zoomTapTimerRef.current);
          zoomTapTimerRef.current = null;
        }
        lastZoomTapRef.current = null;
      },
      onPanResponderMove: (event) => {
        const pinch = pinchRef.current;
        if (!pinch.active || pinch.startDistance <= 0) return;
        const distance = touchDistance(event.nativeEvent.touches);
        if (distance <= 0) return;
        const next = Math.min(
          ZOOM_MAX_SCALE,
          Math.max(ZOOM_MIN_SCALE, pinch.startScale * (distance / pinch.startDistance)),
        );
        setZoomScale(Math.round(next * 100) / 100);
      },
      onPanResponderRelease: () => {
        pinchRef.current.active = false;
      },
      onPanResponderTerminate: () => {
        pinchRef.current.active = false;
      },
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  const player = game ? game.players[game.currentPlayerIndex] : null;
  const me = game && myUserId ? game.players.find((item) => item.id === myUserId) ?? null : null;
  const rackPlayer = isOnlineGame && me ? me : player;
  const bagCount = isOnlineGame ? onlineBagCount : (game?.bag.length ?? 0);

  // Top area mode: opponent rack tile backs, your boost buttons, or nothing.
  const zoneMode: 'opponent' | 'boosts' | 'off' = !game || !player || game.status !== 'IN_PROGRESS'
    ? 'off'
    : player.isBot || (isOnlineGame && (!myUserId || player.id !== myUserId))
      ? 'opponent'
      : boosts
        ? 'boosts'
        : 'off';
  const zoneSlide = useRef(new Animated.Value(0)).current;
  const zoneOpacity = useRef(new Animated.Value(1)).current;
  const zoneModeRef = useRef(zoneMode);
  useEffect(() => {
    if (zoneModeRef.current === zoneMode) return;
    zoneModeRef.current = zoneMode;
    if (reduceMotion) {
      zoneSlide.setValue(0);
      zoneOpacity.setValue(1);
      return;
    }
    // Slide in from the right for boosts and from the left for the opponent rack.
    zoneSlide.setValue(zoneMode === 'boosts' ? 48 : zoneMode === 'opponent' ? -48 : 0);
    zoneOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(zoneSlide, { toValue: 0, duration: 240, useNativeDriver: true }),
      Animated.timing(zoneOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
  }, [zoneMode, reduceMotion, zoneSlide, zoneOpacity]);

  useEffect(() => {
    let cancelled = false;
    if (onlineGameId) {
      (async () => {
        const loaded = await loadOnlineGame(onlineGameId);
        if (cancelled) return;
        if (!loaded.ok) {
          setLoading(false);
          setOnlineLoadError(onlineErrorCopy(loaded.error));
          return;
        }
        const data = loaded.data;
        setMyUserId(data.myUserId);
        setOnlineBagCount(data.bagCount);
        setMode('online');
        setGame(data.state);
        setLoading(false);
        void syncPushToken();
        if (data.isGuest) {
          loadFlags()
            .then((flags) => {
              if (!cancelled && !flags.guestWarningSeen) setGuestWarning(true);
            })
            .catch(() => undefined);
        }
        if (data.state.status === 'FINISHED') {
          void saveLastResult(data.state, false, { mode: 'online' })
            .catch(() => undefined)
            .then(() => {
              if (!cancelled) router.replace('/results');
            });
        }
      })().catch(() => {
        if (!cancelled) {
          setLoading(false);
          setOnlineLoadError('Could not load the game. Check your connection and try again.');
        }
      });
      return () => {
        cancelled = true;
      };
    }
    (async () => {
      const saved = await loadActiveGame();
      if (cancelled) return;
      if (!saved) {
        router.replace('/setup');
        return;
      }
      const savedMode: GameMode = saved.mode ?? 'bot';
      const savedDifficulty: BotDifficulty = saved.difficulty ?? 'medium';
      if (saved.state.status === 'FINISHED') {
        try {
          await saveLastResult(saved.state, saved.boosts, {
            mode: savedMode,
            difficulty: savedMode === 'bot' ? savedDifficulty : undefined,
          });
          await clearActiveGame();
        } catch {
          // The results screen shows an empty state if the result cannot be stored.
        }
        if (!cancelled) router.replace('/results');
        return;
      }
      const compatibility = checkResumeCompatibility(saved.state, CURRENT_VERSIONS);
      if (!compatibility.canResume) {
        // Keep the saved record so Home can show the S-31 discard prompt.
        if (!cancelled) {
          setLoading(false);
          router.replace('/home');
        }
        return;
      }
      if (!cancelled) {
        setGame(saved.state);
        setMode(savedMode);
        setDifficulty(savedDifficulty);
        setBoostsOn(savedMode === 'bot' && saved.boosts);
        if (compatibility.warnings.length > 0) {
          setVersionWarning(compatibility.warnings);
          setSheet('version');
        }
        if (saved.state.players.some((p) => p.isBot)) preloadBotTrie();
        setLoading(false);
      }
    })().catch(() => {
      if (!cancelled) {
        setLoading(false);
        router.replace('/setup');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.actionLabel ? 6000 : 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (invalidCells.length === 0) return;
    const timer = setTimeout(() => setInvalidCells([]), 1100);
    return () => clearTimeout(timer);
  }, [invalidCells]);

  useEffect(() => {
    if (!zoomed) return;
    zoomScrollRef.current = { x: 0, y: 0 };
    const timer = setTimeout(() => {
      let offsetX = zoomOffsetX;
      let offsetY = zoomOffsetY;
      if (zoomFocus) {
        const cell = zoomWidth / 15;
        const centerX = (zoomFocus.col - 0.5) * cell;
        const centerY = (zoomFocus.row - 0.5) * cell;
        offsetX = Math.max(0, Math.min(zoomWidth - viewportWidth, Math.round(centerX - viewportWidth / 2)));
        offsetY = Math.max(0, Math.min(Math.max(0, zoomWidth - viewportHeight), Math.round(centerY - viewportHeight / 2)));
      }
      zoomScrollRef.current = { x: offsetX, y: offsetY };
      zoomVRef.current?.scrollTo({ y: offsetY, animated: !reduceMotion });
      zoomHRef.current?.scrollTo({ x: offsetX, animated: !reduceMotion });
    }, 80);
    return () => clearTimeout(timer);
  }, [zoomed, zoomFocus, zoomOffsetX, zoomOffsetY, zoomWidth, viewportWidth, viewportHeight, reduceMotion]);

  useEffect(() => () => clearZoomTapTimer(), []);

  const lastMove = game && game.moveLog.length > 0 ? game.moveLog[game.moveLog.length - 1] : null;

  const showValidity = game ? game.showValidity !== false : true;

  // Live placement check: every word formed, total points and tile reasons.
  const placement = useMemo(() => {
    if (!game || game.pending.length === 0) return null;
    return analyzePlacement(game.pending, game.board, ctx.lexicon, TILESET);
  }, [game, ctx]);

  const livePreview = useMemo(() => {
    if (!placement) return null;
    if (!showValidity) {
      const score = placement.score;
      return {
        kind: 'neutral' as const,
        score,
        label: score !== null ? `${score} ${score === 1 ? 'point' : 'points'}` : 'No word yet',
      };
    }
    if (placement.valid) {
      const score = placement.score ?? 0;
      const wordCells = new Set<string>();
      for (const word of placement.words) {
        for (const cell of word.cells) wordCells.add(cellKey(cell.row, cell.col));
      }
      return {
        kind: 'valid' as const,
        score,
        label: `${placement.badgeWord ?? 'Word'} ${score} ${score === 1 ? 'point' : 'points'}`,
        wordCells,
      };
    }
    const invalidWord = placement.invalidWords[0] ?? null;
    const reason = placement.issues[0]?.message ?? 'Check your tiles';
    return {
      kind: 'invalid' as const,
      score: placement.score,
      message: invalidWord ? rejectionCopy('NOT_IN_LEXICON', invalidWord) : reason,
      invalidWord,
      reason,
    };
  }, [placement, showValidity]);

  const lastMoveKeys = useMemo(() => {
    const keys = new Set<string>();
    if (lastMove && lastMove.type === 'PLAY') {
      for (const tile of lastMove.placed) keys.add(cellKey(tile.row, tile.col));
    }
    return keys;
  }, [lastMove]);

  // Tiles of the move in flight and of later unseen moves stay off the board until shown.
  const animatingKeys = useMemo(() => {
    const keys = new Set<string>();
    if (!moveAnim || !game) return keys;
    for (let index = moveAnim.index; index < game.moveLog.length; index += 1) {
      const item = game.moveLog[index];
      if (item.type === 'PLAY') {
        for (const tile of item.placed) keys.add(cellKey(tile.row, tile.col));
      }
    }
    return keys;
  }, [moveAnim, game]);

  const boardTiles = useMemo(() => {
    const tiles: Record<string, BoardTileView> = {};
    if (!game) return tiles;
    const invalid = new Set(invalidCells);
    if (showValidity && placement) {
      for (const key of placement.invalidCells) invalid.add(key);
    }
    const validCells = showValidity && placement?.valid ? livePreview?.kind === 'valid' ? livePreview.wordCells : null : null;
    for (const tile of game.board) {
      const key = cellKey(tile.row, tile.col);
      if (animatingKeys.has(key)) continue;
      tiles[key] = {
        unit: tile.token,
        points: tile.isBlank ? 0 : TILESET.points[tile.token],
        blank: tile.isBlank,
        invalid: invalid.has(key),
        valid: Boolean(validCells?.has(key)),
        lastMove: lastMoveKeys.has(key),
      };
    }
    for (const tile of game.pending) {
      const key = cellKey(tile.row, tile.col);
      tiles[key] = {
        unit: tile.token,
        points: tile.isBlank ? 0 : TILESET.points[tile.token],
        blank: tile.isBlank,
        pending: true,
        invalid: invalid.has(key),
        valid: Boolean(validCells?.has(key)),
        lastMove: false,
        tileId: tile.tileId,
      };
    }
    return tiles;
  }, [game, invalidCells, placement, livePreview, showValidity, lastMoveKeys, animatingKeys]);

  const bagCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    let blanks = 0;
    if (!game) return { counts, blanks };
    for (const tile of game.bag) {
      if (tile.isBlank || tile.token === null) blanks += 1;
      else counts[tile.token] = (counts[tile.token] ?? 0) + 1;
    }
    return { counts, blanks };
  }, [game]);

  function sfx(event: SoundEvent, strong = false): void {
    if (settings.soundEffects) playSound(event);
    if (settings.haptics) hapticTap(strong || event === 'submit' || event === 'error');
  }

  function finishAndShowResults(state: GameState, boostsOn: boolean): void {
    if (finishingRef.current) return;
    finishingRef.current = true;
    void (async () => {
      // First finished game of the day gives 1 Ngoda.
      await grantDailyReward().catch(() => undefined);
      try {
        await saveLastResult(state, boostsOn, {
          mode,
          difficulty: mode === 'bot' ? difficulty : undefined,
        });
        // Online games never use the local save file, so keep any local game in progress.
        if (!isOnlineGame) await clearActiveGame();
      } catch {
        // Results still opens; it shows its empty state if storage failed.
      }
      if (!isOnlineGame) {
        try {
          await recordFinishedGame(state, { mode });
        } catch {
          // Stats are optional.
        }
      }
      router.replace('/results');
    })();
  }

  function acceptState(next: GameState, deferFinish = false): void {
    setGame(next);
    setEnterCells((previous) =>
      previous.filter(
        (key) =>
          next.board.some((tile) => cellKey(tile.row, tile.col) === key) ||
          next.pending.some((tile) => cellKey(tile.row, tile.col) === key),
      ),
    );
    setEnterRackIds((previous) =>
      previous.filter((id) => next.players.some((playerItem) => playerItem.rack.some((tile) => tile.id === id))),
    );
    if (next.status === 'FINISHED') {
      // A final Muku play flies to the board first. Results opens when the flight ends.
      if (deferFinish) {
        finishAfterFlightRef.current = { state: next, boostsOn: boosts };
        return;
      }
      finishAndShowResults(next, boosts);
      return;
    }
    if (!isOnlineGame) {
      void saveActiveGame(next, boosts, {
        mode,
        difficulty: mode === 'bot' ? difficulty : undefined,
      }).catch(() => {
        setNotice({ message: 'Could not save the game on this device.', kind: 'error' });
      });
    }
    if (next.players.some((item) => item.isBot)) preloadBotTrie();
  }

  function showOnlineError(result: OnlineFailure, placedTiles: boolean): void {
    sfx('error');
    if (placedTiles && game) setInvalidCells(failingCells({ error: result.error, word: result.word }));
    const canSuggest = result.error === 'NOT_IN_LEXICON' && Boolean(result.word);
    setNotice({
      message: onlineErrorCopy(result.error, result.word),
      kind: 'error',
      actionLabel: canSuggest ? 'Suggest this word' : undefined,
      onAction: canSuggest
        ? () => {
            setNotice(null);
            router.push({ pathname: '/suggest', params: { word: result.word } });
          }
        : undefined,
    });
  }

  function applyOnlineSuccess(data: OnlineSubmitData, requestType: OnlineMoveRequest['type']): void {
    const previous = game;
    const nextState = onlineStateFromPayload(data.payload, data.myUserId, {
      moveLog: appendMove(previous?.moveLog ?? [], data.move),
    });
    setMyUserId(data.myUserId);
    setOnlineBagCount(data.bagCount);
    if (previous) rememberNewRackTiles(previous, nextState);
    setInvalidCells([]);
    setSelectedTileId(null);
    if (data.move && data.move.type === 'PLAY') {
      void addPlayedWords(data.move.words.map((word) => word.text)).catch(() => undefined);
    }
    setGame(nextState);
    if (nextState.status === 'FINISHED') {
      sfx('success', true);
      finishAndShowResults(nextState, false);
      return;
    }
    if (requestType === 'play' && data.move && data.move.type === 'PLAY') {
      markEnterCells(data.move.placed);
      setZoomFocus(null);
      sfx('submit', true);
    } else {
      sfx('success');
    }
  }

  function applyLoadedOnline(data: LoadedOnlineGame, allowFinishRedirect = true): void {
    setMyUserId(data.myUserId);
    setOnlineBagCount(data.bagCount);
    setGame(data.state);
    if (data.state.status === 'FINISHED' && allowFinishRedirect) finishAndShowResults(data.state, false);
  }

  async function deliverPendingMove(pending: OnlinePendingMove, attempt = 0): Promise<void> {
    if (!onlineGameId || sendingOnlineRef.current) return;
    sendingOnlineRef.current = true;
    setSendingOnline(true);
    const result = await submitOnlineMoveRequest(onlineGameId, pending);
    sendingOnlineRef.current = false;
    setSendingOnline(false);
    if (result.ok) {
      pendingOnlineRef.current = null;
      setPendingOnlineMove(null);
      applyOnlineSuccess(result.data, pending.request.type);
      return;
    }
    if (result.offline) {
      // Keep the placed tiles and the same move id. The retry effect sends it when the connection returns.
      setNotice({ message: onlineErrorCopy('NETWORK'), kind: 'info' });
      return;
    }
    if (result.error === 'TURN_CONFLICT' || result.error === 'NOT_YOUR_TURN') {
      if (attempt === 0) {
        setNotice({ message: 'Updating game…', kind: 'info' });
        const refreshed = await loadOnlineGame(onlineGameId);
        if (refreshed.ok) applyLoadedOnline(refreshed.data, false);
        await deliverPendingMove(pending, 1);
        return;
      }
      pendingOnlineRef.current = null;
      setPendingOnlineMove(null);
      const refreshed = await loadOnlineGame(onlineGameId);
      if (refreshed.ok) applyLoadedOnline(refreshed.data);
      setNotice({ message: 'The game updated. Check the board and try again.', kind: 'info' });
      return;
    }
    pendingOnlineRef.current = null;
    setPendingOnlineMove(null);
    showOnlineError(result, pending.request.type === 'play');
  }

  async function sendOnlineMove(request: OnlineMoveRequest): Promise<void> {
    if (!game || !onlineGameId || sendingOnlineRef.current || pendingOnlineRef.current) return;
    const pending: OnlinePendingMove = { moveId: newMoveId(), expectedTurn: game.turnNumber, request };
    pendingOnlineRef.current = pending;
    setPendingOnlineMove(pending);
    await deliverPendingMove(pending);
  }

  /** Uses one boost on the server and returns the fresh state, or null when it fails. */
  async function recordOnlineBoost(boost: BoostType, tileId?: string): Promise<GameState | null> {
    if (!game || !onlineGameId || usingOnlineBoostRef.current) return null;
    usingOnlineBoostRef.current = true;
    setUsingOnlineBoost(true);
    // Keep the same request id for a retry of the same boost, so the server does not count it twice.
    const key = `${onlineGameId}:${game.turnNumber}:${boost}:${tileId ?? ''}`;
    if (!boostRequestRef.current || boostRequestRef.current.key !== key) {
      boostRequestRef.current = { key, id: newMoveId() };
    }
    const requestId = boostRequestRef.current.id;
    const result = await useOnlineBoost(onlineGameId, requestId, boost, tileId);
    usingOnlineBoostRef.current = false;
    setUsingOnlineBoost(false);
    if (!result.ok) {
      closeSheet();
      if (result.offline || result.error === 'NETWORK') {
        setNotice({ message: 'You are offline. Check your connection and try again.', kind: 'info' });
        const refreshed = await loadOnlineGame(onlineGameId);
        if (refreshed.ok) applyLoadedOnline(refreshed.data, false);
        return null;
      }
      boostRequestRef.current = null;
      if (result.error === 'NOT_YOUR_TURN' || result.error === 'TURN_CONFLICT' || result.error === 'GAME_NOT_ACTIVE') {
        const refreshed = await loadOnlineGame(onlineGameId);
        if (refreshed.ok) applyLoadedOnline(refreshed.data, false);
      }
      setNotice({ message: onlineErrorCopy(result.error), kind: 'error' });
      return null;
    }
    boostRequestRef.current = null;
    setOnlineBagCount(result.data.bagCount);
    return { ...result.data.state, moveLog: game.moveLog };
  }

  function closeSheet(): void {
    setSheet(null);
    setBlankTarget(null);
    setExchangeSelected([]);
    setOfferBoost(null);
    setSwapTileId(null);
    setQuickMove(null);
  }

  function markEnterCells(cells: ReadonlyArray<{ row: number; col: number }>): void {
    if (cells.length === 0) return;
    const keys = cells.map((cell) => cellKey(cell.row, cell.col));
    setEnterCells((previous) => {
      const merged = new Set(previous);
      for (const key of keys) merged.add(key);
      return Array.from(merged);
    });
  }

  function rememberNewRackTiles(before: GameState, after: GameState): void {
    const beforeIds = new Set<string>();
    for (const playerItem of before.players) {
      for (const tile of playerItem.rack) beforeIds.add(tile.id);
    }
    const afterRackIds = new Set<string>();
    const added: string[] = [];
    for (const playerItem of after.players) {
      for (const tile of playerItem.rack) {
        afterRackIds.add(tile.id);
        if (!beforeIds.has(tile.id)) added.push(tile.id);
      }
    }
    if (added.length === 0) return;
    setEnterRackIds((previous) => {
      const merged = new Set(previous.filter((id) => afterRackIds.has(id)));
      for (const id of added) merged.add(id);
      return Array.from(merged);
    });
  }

  function failingCells(result: { error?: string; word?: string }): string[] {
    if (!game) return [];
    if (result.error === 'NOT_IN_LEXICON' && result.word) {
      try {
        const words = extractWords(game.pending, game.board);
        const failing = words.find((word) => word.text === result.word);
        if (failing) return failing.cells.map((cell) => cellKey(cell.row, cell.col));
      } catch {
        // Fall back to all provisional tiles.
      }
    }
    return game.pending.map((tile) => cellKey(tile.row, tile.col));
  }

  function pickUpTile(tileId: string): void {
    if (!game) return;
    if (game.players[game.currentPlayerIndex]?.isBot) return;
    const recalled = applyAction(game, { type: 'RECALL_TILES' }, ctx);
    if (!recalled.ok) return;
    let next = recalled.state;
    for (const tile of game.pending) {
      if (tile.tileId === tileId) continue;
      const replaced = applyAction(
        next,
        {
          type: 'PLACE_TILE',
          tileId: tile.tileId,
          row: tile.row,
          col: tile.col,
          blankToken: tile.isBlank ? tile.token : undefined,
        },
        ctx,
      );
      if (!replaced.ok) break;
      next = replaced.state;
    }
    acceptState(next);
    setSelectedTileId(tileId);
    setInvalidCells([]);
    sfx('pickup');
  }

  function getBoardWordAt(row: number, col: number): { word: string; units: string[] } | null {
    if (!game) return null;
    const map = new Map(game.board.map((tile) => [cellKey(tile.row, tile.col), tile]));
    if (!map.has(cellKey(row, col))) return null;
    let top = row;
    let bottom = row;
    let left = col;
    let right = col;
    while (map.has(cellKey(top - 1, col))) top -= 1;
    while (map.has(cellKey(bottom + 1, col))) bottom += 1;
    while (map.has(cellKey(row, left - 1))) left -= 1;
    while (map.has(cellKey(row, right + 1))) right += 1;
    const horizontal = right - left + 1;
    const vertical = bottom - top + 1;
    const units: string[] = [];
    if (horizontal >= vertical && horizontal >= 2) {
      for (let c = left; c <= right; c += 1) units.push(map.get(cellKey(row, c))!.token);
    } else if (vertical >= 2) {
      for (let r = top; r <= bottom; r += 1) units.push(map.get(cellKey(r, col))!.token);
    } else {
      return null;
    }
    return { word: units.join(''), units };
  }

  function openGlossForCell(row: number, col: number): void {
    const found = getBoardWordAt(row, col);
    if (!found) {
      setNotice({ message: 'Tap a tile inside a word to see its meaning.', kind: 'info' });
      return;
    }
    const info = getGloss(found.word);
    setGloss({
      word: found.word,
      units: found.units,
      definitionEnglish: info?.definitionEnglish,
      partOfSpeech: info?.partOfSpeech,
      exampleSentence: info?.exampleSentence,
    });
    setSheet('gloss');
  }

  function clearZoomTapTimer(): void {
    if (zoomTapTimerRef.current) {
      clearTimeout(zoomTapTimerRef.current);
      zoomTapTimerRef.current = null;
    }
    pendingTapRef.current = null;
  }

  function fitZoom(): void {
    clearZoomTapTimer();
    lastZoomTapRef.current = null;
    pinchRef.current.active = false;
    setZoomed(false);
    setZoomFocus(null);
    setZoomScale(1);
    setDrag(null);
    dragPointRef.current = null;
  }

  function openZoomAt(row: number, col: number): void {
    clearZoomTapTimer();
    lastZoomTapRef.current = null;
    pinchRef.current.active = false;
    setZoomScale(1);
    setZoomFocus({ row, col });
    setZoomed(true);
  }

  function guardHumanTurn(): boolean {
    if (!game || moveAnim) return false;
    if (isOnlineGame) {
      if (game.status === 'FINISHED') return false;
      const current = game.players[game.currentPlayerIndex];
      if (!myUserId || !current || current.id !== myUserId) return false;
      if (sendingOnline || pendingOnlineMove || usingOnlineBoost) return false;
      return true;
    }
    if (game.players[game.currentPlayerIndex]?.isBot) return false;
    return true;
  }

  function focusAfterPlace(row: number, col: number): void {
    if (zoomed) setZoomFocus({ row, col });
  }

  function handleCellPress(row: number, col: number): void {
    if (!game || !player) return;
    const tapKey = `${row},${col}`;
    const now = Date.now();
    const last = lastZoomTapRef.current;
    const isDoubleTap = Boolean(last && last.key === tapKey && now - last.time <= ZOOM_DOUBLE_TAP_MS);
    if (isDoubleTap) {
      clearZoomTapTimer();
      lastZoomTapRef.current = null;
      if (zoomed) {
        fitZoom();
      } else {
        openZoomAt(row, col);
      }
      return;
    }
    // A quick tap on another square must not drop the first tap. Apply it now.
    const previousTap = pendingTapRef.current;
    if (zoomTapTimerRef.current && previousTap) {
      clearTimeout(zoomTapTimerRef.current);
      zoomTapTimerRef.current = null;
      pendingTapRef.current = null;
      boardTapRef.current(previousTap.row, previousTap.col);
    }
    lastZoomTapRef.current = { key: tapKey, time: now };
    pendingTapRef.current = { row, col };
    // Wait for the double-tap window before a single tap acts on the square.
    zoomTapTimerRef.current = setTimeout(() => {
      zoomTapTimerRef.current = null;
      pendingTapRef.current = null;
      lastZoomTapRef.current = null;
      boardTapRef.current(row, col);
    }, ZOOM_DOUBLE_TAP_MS);
  }

  function handleBoardTap(row: number, col: number): void {
    if (!game || !player) return;
    if (!guardHumanTurn()) return;
    const pendingTile = game.pending.find((tile) => tile.row === row && tile.col === col);
    if (pendingTile) {
      pickUpTile(pendingTile.tileId);
      return;
    }
    const boardTile = game.board.find((tile) => tile.row === row && tile.col === col);
    if (boardTile) {
      if (selectedTileId) {
        setNotice({ message: 'That square already has a tile.', kind: 'info' });
        return;
      }
      openGlossForCell(row, col);
      return;
    }
    if (!selectedTileId) return;
    const tile = player.rack.find((item) => item.id === selectedTileId);
    if (!tile) {
      setSelectedTileId(null);
      return;
    }
    if (tile.isBlank) {
      setBlankTarget({ row, col });
      setBlankUnit('a');
      setSheet('blank');
      return;
    }
    const result = applyAction(game, { type: 'PLACE_TILE', tileId: tile.id, row, col }, ctx);
    if (result.ok) {
      markEnterCells([{ row, col }]);
      acceptState(result.state);
      setSelectedTileId(null);
      setInvalidCells([]);
      focusAfterPlace(row, col);
      sfx('place');
    } else {
      sfx('error');
      setNotice({ message: engineErrorCopy(result.error), kind: 'error' });
    }
  }

  boardTapRef.current = handleBoardTap;

  function handleCellLongPress(row: number, col: number): void {
    if (!game) return;
    if (game.players[game.currentPlayerIndex]?.isBot) return;
    const pendingTile = game.pending.find((tile) => tile.row === row && tile.col === col);
    if (pendingTile) pickUpTile(pendingTile.tileId);
  }

  function handleRecall(): void {
    if (!game) return;
    if (!guardHumanTurn()) return;
    if (game.pending.length === 0) {
      setNotice({ message: 'No tiles to recall.', kind: 'info' });
      return;
    }
    const result = applyAction(game, { type: 'RECALL_TILES' }, ctx);
    if (!result.ok) {
      setNotice({ message: engineErrorCopy(result.error), kind: 'error' });
      return;
    }
    acceptState(result.state);
    setSelectedTileId(null);
    setInvalidCells([]);
    sfx('pickup');
  }

  function handleShuffle(): void {
    if (!game) return;
    if (!guardHumanTurn()) return;
    const result = applyAction(game, { type: 'SHUFFLE_RACK' }, ctx);
    if (!result.ok) {
      setNotice({ message: engineErrorCopy(result.error), kind: 'error' });
      return;
    }
    acceptState(result.state);
    setSelectedTileId(null);
  }

  function openExchange(): void {
    if (!game) return;
    if (!guardHumanTurn()) return;
    if (game.pending.length > 0) return;
    setExchangeSelected([]);
    setSheet('exchange');
  }

  function openPassConfirm(): void {
    if (!game) return;
    if (!guardHumanTurn()) return;
    if (game.pending.length > 0) return;
    setSheet('passConfirm');
  }

  function handleSubmit(): void {
    if (!game || !player) return;
    if (!guardHumanTurn()) return;
    if (game.pending.length === 0) return;
    if (isOnlineGame) {
      const validation = validatePlacement(game.pending, game.board, ctx.lexicon);
      if (!validation.valid) {
        setInvalidCells(failingCells({ error: validation.reason, word: validation.word }));
        sfx('error');
        const canSuggest = validation.reason === 'NOT_IN_LEXICON' && Boolean(validation.word);
        setNotice({
          message: rejectionCopy(validation.reason, validation.word),
          kind: 'error',
          actionLabel: canSuggest ? 'Suggest this word' : undefined,
          onAction: canSuggest
            ? () => {
                setNotice(null);
                router.push({ pathname: '/suggest', params: { word: validation.word } });
              }
            : undefined,
        });
        return;
      }
      void sendOnlineMove(buildOnlineMoveRequest('play', { placements: placementsFromPending(game.pending) }));
      return;
    }
    const result = applyAction(game, { type: 'SUBMIT' }, ctx);
    if (result.ok) {
      setInvalidCells([]);
      setSelectedTileId(null);
      setZoomFocus(null);
      const move = result.move;
      if (move && move.type === 'PLAY') {
        void addPlayedWords(move.words.map((word) => word.text)).catch(() => undefined);
      }
      if (result.state.status === 'FINISHED') {
        sfx('success', true);
        finishAndShowResults(result.state, boosts);
        return;
      }
      rememberNewRackTiles(game, result.state);
      sfx('submit', true);
      acceptState(result.state);
      return;
    }
    const message = rejectionCopy(result.error, result.word);
    setInvalidCells(failingCells(result));
    sfx('error');
    const canSuggest = result.error === 'NOT_IN_LEXICON' && Boolean(result.word);
    setNotice({
      message,
      kind: 'error',
      actionLabel: canSuggest ? 'Suggest this word' : undefined,
      onAction: canSuggest
        ? () => {
            setNotice(null);
            router.push({ pathname: '/suggest', params: { word: result.word } });
          }
        : undefined,
    });
  }

  function toggleExchangeTile(tileId: string): void {
    setExchangeSelected((previous) =>
      previous.includes(tileId) ? previous.filter((id) => id !== tileId) : [...previous, tileId],
    );
  }

  function confirmExchange(): void {
    if (!game || !player || exchangeSelected.length === 0) return;
    if (!guardHumanTurn()) return;
    if (isOnlineGame) {
      const tileIds = [...exchangeSelected];
      closeSheet();
      setSelectedTileId(null);
      setInvalidCells([]);
      void sendOnlineMove(buildOnlineMoveRequest('exchange', { tileIds }));
      return;
    }
    const result = applyAction(game, { type: 'EXCHANGE', tileIds: exchangeSelected }, ctx);
    if (!result.ok) {
      setNotice({ message: engineErrorCopy(result.error), kind: 'error' });
      return;
    }
    closeSheet();
    setSelectedTileId(null);
    setInvalidCells([]);
    rememberNewRackTiles(game, result.state);
    sfx('success');
    acceptState(result.state);
  }

  function confirmPass(): void {
    if (!game || !player) return;
    if (!guardHumanTurn()) return;
    if (isOnlineGame) {
      closeSheet();
      setSelectedTileId(null);
      setInvalidCells([]);
      void sendOnlineMove(buildOnlineMoveRequest('pass'));
      return;
    }
    const result = applyAction(game, { type: 'PASS' }, ctx);
    if (!result.ok) {
      setNotice({ message: engineErrorCopy(result.error), kind: 'error' });
      return;
    }
    closeSheet();
    setSelectedTileId(null);
    setInvalidCells([]);
    sfx('success');
    acceptState(result.state);
  }

  function confirmBlank(): void {
    if (!game || !blankTarget || !selectedTileId) return;
    if (!guardHumanTurn()) return;
    const result = applyAction(
      game,
      { type: 'PLACE_TILE', tileId: selectedTileId, row: blankTarget.row, col: blankTarget.col, blankToken: blankUnit },
      ctx,
    );
    if (!result.ok) {
      setNotice({ message: engineErrorCopy(result.error), kind: 'error' });
      return;
    }
    markEnterCells([blankTarget]);
    acceptState(result.state);
    setSelectedTileId(null);
    setInvalidCells([]);
    focusAfterPlace(blankTarget.row, blankTarget.col);
    closeSheet();
    sfx('place');
  }

  async function confirmAbandon(): Promise<void> {
    closeSheet();
    if (!isOnlineGame) {
      try {
        await clearActiveGame();
      } catch {
        // Return Home even if storage could not be cleared.
      }
    }
    router.replace('/home');
  }

  function executeBotTurn(state: GameState, botPlayer: Player): void {
    const botKey = `${state.gameId}:${state.turnNumber}:${state.currentPlayerIndex}:${state.moveLog.length}`;
    if (lastBotKeyRef.current === botKey) return;
    lastBotKeyRef.current = botKey;
    setBotThinking(true);
    try {
      const plan = planBotAction(state, botPlayer.rack, ctx, getBotTrie(), difficulty);
      let next = state;
      let move: Move | undefined;
      let actionError: string | undefined;
      if (plan.type === 'PLAY') {
        for (const placement of plan.move.placements) {
          const placed = applyAction(
            next,
            {
              type: 'PLACE_TILE',
              tileId: placement.tileId,
              row: placement.row,
              col: placement.col,
              blankToken: placement.blankToken,
            },
            ctx,
          );
          if (!placed.ok) {
            actionError = placed.error;
            break;
          }
          next = placed.state;
        }
        if (!actionError) {
          const submitted = applyAction(next, { type: 'SUBMIT' }, ctx);
          if (submitted.ok) {
            next = submitted.state;
            move = submitted.move;
          } else {
            actionError = submitted.error;
          }
        }
      } else if (plan.type === 'EXCHANGE') {
        const exchanged = applyAction(next, { type: 'EXCHANGE', tileIds: plan.tileIds }, ctx);
        if (exchanged.ok) {
          next = exchanged.state;
          move = exchanged.move;
        } else {
          actionError = exchanged.error;
        }
      } else {
        const passed = applyAction(next, { type: 'PASS' }, ctx);
        if (passed.ok) {
          next = passed.state;
          move = passed.move;
        } else {
          actionError = passed.error;
        }
      }
      if (actionError || !move) {
        const passed = applyAction(state, { type: 'PASS' }, ctx);
        if (passed.ok) {
          next = passed.state;
          move = passed.move;
        }
      }
      setBotThinking(false);
      if (move && move.type === 'PLAY') {
        void addPlayedWords(move.words.map((word) => word.text)).catch(() => undefined);
      }
      if (next.status === 'FINISHED') {
        if (move && move.type === 'PLAY' && !reduceMotion) {
          // Show the final move on the board, then Results opens after the flight.
          rememberNewRackTiles(state, next);
          acceptState(next, true);
          sfx('place');
          return;
        }
        finishAndShowResults(next, boosts);
        return;
      }
      if (move && move.type === 'PLAY') {
        // The opponent move animation shows these tiles from the rack.
        rememberNewRackTiles(state, next);
        acceptState(next);
        sfx('place');
      } else {
        if (move && move.type === 'EXCHANGE') rememberNewRackTiles(state, next);
        acceptState(next);
        sfx('success');
      }
    } catch {
      setBotThinking(false);
      const passed = applyAction(state, { type: 'PASS' }, ctx);
      if (passed.ok) {
        acceptState(passed.state);
      }
    }
  }

  /** Valid plays for the human player, sorted from lowest to highest score. */
  function hintCandidates(): BotMove[] {
    if (!game || !player) return [];
    const all = enumeratePlays(game, player.rack, ctx, getBotTrie(), { maxMs: 700 });
    return [...all].sort((a, b) => a.score - b.score || a.mainWord.length - b.mainWord.length);
  }

  function boostBlockReason(boost: BoostType): string | null {
    if (!game || !player) return 'No game in progress.';
    if (!boosts) return 'Boosts are off in this game.';
    if (!isHumanTurn) return 'Wait for your turn.';
    if (boostRemaining(game, player.id, boost) <= 0) return 'No uses of this boost left in this game.';
    if (game.pending.length > 0) return 'Recall your placed tiles first.';
    if (boost === 'HINT' || boost === 'SHOW_WHERE' || boost === 'QUICK_WORD') {
      if (hintCandidates().length === 0) {
        return 'No play from your rack right now. Try Swap a Tile or Exchange tiles.';
      }
    }
    if (boost === 'WORD_SPY' && !isOnlineGame) {
      const opponent = game.players.find((item) => item.id !== player.id);
      if (!opponent || opponent.rack.length === 0) return 'There are no opponent tiles to reveal.';
    }
    if (boost === 'SWAP_TILE' && (isOnlineGame ? onlineBagCount : game.bag.length) < 1) {
      return 'The bag is empty. You cannot swap a tile.';
    }
    return null;
  }

  /** True when the user still has the one free try of this boost. Show where has no free try. */
  function freeTrialFor(boost: BoostType): boolean {
    return hasFreeTrial(wallet, boost);
  }

  function requestBoost(boost: BoostType): void {
    if (!game || !player) return;
    if (!guardHumanTurn()) return;
    const reason = boostBlockReason(boost);
    if (reason) {
      setNotice({ message: reason, kind: 'info' });
      return;
    }
    setOfferBoost(boost);
    setOfferFree(freeTrialFor(boost));
    setSheet('boostOffer');
  }

  async function confirmBoost(source: 'free' | 'ngoda'): Promise<void> {
    if (!game || !player || !offerBoost) return;
    const boost = offerBoost;
    const meta = BOOST_META[boost];
    const reason = boostBlockReason(boost);
    if (reason) {
      closeSheet();
      setNotice({ message: reason, kind: 'info' });
      return;
    }
    const cost = boostCost(boost);
    if (source === 'free') {
      if (!freeTrialFor(boost)) {
        setNotice({ message: 'The free try of this boost is already used.', kind: 'info' });
        return;
      }
    } else if (ngodaBalance < cost) {
      setNotice({ message: `Not enough Ngoda. ${meta.label} costs ${cost} Ngoda.`, kind: 'info' });
      return;
    }
    const free = source === 'free';
    const payBoost = async (): Promise<boolean> => {
      if (free) return useFreeTrial(boost as TrialBoost);
      return spendNgodaForBoost(boost);
    };
    const start = game;

    if (boost === 'HINT') {
      const candidates = hintCandidates();
      if (candidates.length === 0) {
        closeSheet();
        setNotice({ message: 'No play from your rack right now.', kind: 'info' });
        return;
      }
      // The median score teaches without solving the turn for the player.
      const pick = candidates[Math.floor((candidates.length - 1) / 2)];
      let nextState: GameState;
      if (isOnlineGame) {
        const onlineNext = await recordOnlineBoost('HINT');
        if (!onlineNext) return;
        nextState = onlineNext;
      } else {
        const recorded = applyAction(start, { type: 'USE_BOOST', boost: 'HINT' }, ctx);
        if (!recorded.ok) {
          setNotice({ message: engineErrorCopy(recorded.error), kind: 'error' });
          return;
        }
        nextState = recorded.state;
      }
      if (!(await payBoost())) {
        setNotice({ message: 'Not enough Ngoda.', kind: 'error' });
        return;
      }
      const rows = new Set(pick.placements.map((item) => item.row));
      const cols = pick.placements.map((item) => item.col);
      const row = pick.placements[0]?.row ?? 1;
      const where =
        rows.size === 1
          ? `Across row ${row}, column ${Math.min(...cols)} to ${Math.max(...cols)}.`
          : `Down column ${pick.placements[0]?.col ?? 1}, row ${Math.min(...pick.placements.map((item) => item.row))} to ${Math.max(...pick.placements.map((item) => item.row))}.`;
      closeSheet();
      setHintReveal({
        word: pick.mainWord,
        units: tokeniseWord(pick.mainWord) ?? [pick.mainWord],
        definitionEnglish: getGloss(pick.mainWord)?.definitionEnglish,
        where,
        placements: pick.placements.map((item) => ({ row: item.row, col: item.col })),
      });
      sfx('success');
      acceptState(nextState);
      setSheet('hint');
      return;
    }

    if (boost === 'QUICK_WORD') {
      const all = hintCandidates();
      const strong = all.filter((move) => move.placements.length >= 3);
      const pool = strong.length > 0 ? strong : all;
      if (pool.length === 0) {
        closeSheet();
        setNotice({ message: 'No play from your rack right now.', kind: 'info' });
        return;
      }
      const pick = pool[boostPick(start.seed, start.turnNumber, 11, pool.length)];
      let nextState: GameState;
      if (isOnlineGame) {
        const onlineNext = await recordOnlineBoost('QUICK_WORD');
        if (!onlineNext) return;
        nextState = onlineNext;
      } else {
        const recorded = applyAction(start, { type: 'USE_BOOST', boost: 'QUICK_WORD' }, ctx);
        if (!recorded.ok) {
          closeSheet();
          setNotice({ message: engineErrorCopy(recorded.error), kind: 'error' });
          return;
        }
        nextState = recorded.state;
      }
      // Quick Word pays as soon as the word is shown, even if the player presses "Don't play".
      if (!(await payBoost())) {
        closeSheet();
        setNotice({ message: 'Not enough Ngoda.', kind: 'error' });
        return;
      }
      closeSheet();
      setQuickMove(pick);
      setQuickFree(free);
      // Save the boost use now, so closing the app cannot give a second free look.
      acceptState(nextState);
      markEnterCells(pick.placements);
      sfx('success');
      setSheet('quick');
      return;
    }

    if (boost === 'WORD_SPY') {
      let nextState: GameState;
      if (isOnlineGame) {
        const onlineNext = await recordOnlineBoost('WORD_SPY');
        if (!onlineNext) return;
        nextState = onlineNext;
      } else {
        const recorded = applyAction(start, { type: 'USE_BOOST', boost: 'WORD_SPY' }, ctx);
        if (!recorded.ok) {
          setNotice({ message: engineErrorCopy(recorded.error), kind: 'error' });
          return;
        }
        nextState = recorded.state;
      }
      if (!(await payBoost())) {
        setNotice({ message: 'Not enough Ngoda.', kind: 'error' });
        return;
      }
      closeSheet();
      sfx('success');
      acceptState(nextState);
      setSheet('spy');
      return;
    }

    // Swap a Tile: pick the rack tile in the next sheet.
    setSwapTileId(null);
    setSwapFree(free);
    setSheet('swapPick');
  }

  async function confirmQuickWord(): Promise<void> {
    if (!game || !player || !quickMove) return;
    if (!guardHumanTurn()) return;
    // Quick Word was already paid for and recorded when the word was shown.
    const start = game;
    const pick = quickMove;
    if (isOnlineGame) {
      // Online play sends the word to the server as a normal play move.
      const placements = pick.placements.map((item) => ({
        row: item.row,
        col: item.col,
        tile_id: item.tileId,
        ...(item.blankToken ? { blank_token: item.blankToken } : {}),
      }));
      closeSheet();
      setInvalidCells([]);
      setSelectedTileId(null);
      setZoomFocus(null);
      void sendOnlineMove(buildOnlineMoveRequest('play', { placements }));
      return;
    }
    let state = start;
    let failed: string | null = null;
    for (const placement of pick.placements) {
      const placed = applyAction(
        state,
        {
          type: 'PLACE_TILE',
          tileId: placement.tileId,
          row: placement.row,
          col: placement.col,
          blankToken: placement.blankToken,
        },
        ctx,
      );
      if (!placed.ok) {
        failed = placed.error ?? 'ACTION_FAILED';
        break;
      }
      state = placed.state;
    }
    if (failed) {
      setNotice({ message: engineErrorCopy(failed), kind: 'error' });
      return;
    }
    const submitted = applyAction(state, { type: 'SUBMIT' }, ctx);
    if (!submitted.ok) {
      setNotice({ message: rejectionCopy(submitted.error, submitted.word), kind: 'error' });
      return;
    }
    closeSheet();
    setInvalidCells([]);
    setSelectedTileId(null);
    setZoomFocus(null);
    const move = submitted.move;
    if (move && move.type === 'PLAY') {
      void addPlayedWords(move.words.map((word) => word.text)).catch(() => undefined);
      setNotice({
        message: `Quick Word played ${move.words.map((word) => word.text).join(' + ')} for ${move.score} ${move.score === 1 ? 'point' : 'points'}.`,
        kind: 'success',
      });
    }
    if (submitted.state.status === 'FINISHED') {
      sfx('success', true);
      finishAndShowResults(submitted.state, boosts);
      return;
    }
    rememberNewRackTiles(start, submitted.state);
    markEnterCells(pick.placements);
    sfx('submit', true);
    acceptState(submitted.state);
  }

  function declineQuickWord(): void {
    const pick = quickMove;
    const usedFree = quickFree;
    closeSheet();
    if (pick) {
      const keys = new Set(pick.placements.map((item) => cellKey(item.row, item.col)));
      setEnterCells((previous) => previous.filter((key) => !keys.has(key)));
    }
    setNotice({
      message: usedFree
        ? 'Quick Word closed. Your free try was used when the word was shown.'
        : 'Quick Word closed. The Ngoda was spent when the word was shown.',
      kind: 'info',
    });
  }

  async function handleShowWhere(): Promise<void> {
    if (!game || !player || !hintReveal) return;
    const reason = boostBlockReason('SHOW_WHERE');
    if (reason) {
      setNotice({ message: reason, kind: 'info' });
      return;
    }
    const cost = boostCost('SHOW_WHERE');
    if (ngodaBalance < cost) {
      setNotice({ message: `Show where needs ${cost} Ngoda.`, kind: 'info' });
      return;
    }
    let nextState: GameState;
    if (isOnlineGame) {
      const onlineNext = await recordOnlineBoost('SHOW_WHERE');
      if (!onlineNext) return;
      nextState = onlineNext;
    } else {
      const recorded = applyAction(game, { type: 'USE_BOOST', boost: 'SHOW_WHERE' }, ctx);
      if (!recorded.ok) {
        setNotice({ message: engineErrorCopy(recorded.error), kind: 'error' });
        return;
      }
      nextState = recorded.state;
    }
    if (!(await spendNgodaForBoost('SHOW_WHERE'))) {
      setNotice({ message: 'Not enough Ngoda.', kind: 'error' });
      return;
    }
    const where = hintReveal.where;
    closeSheet();
    markEnterCells(hintReveal.placements);
    setZoomFocus(null);
    setHintReveal(null);
    sfx('success');
    acceptState(nextState);
    setNotice({ message: `${where} The green outline shows the squares.`, kind: 'info' });
  }

  async function confirmSwap(tileId: string): Promise<void> {
    if (!game || !player) return;
    if (!guardHumanTurn()) return;
    const reason = boostBlockReason('SWAP_TILE');
    if (reason) {
      closeSheet();
      setNotice({ message: reason, kind: 'info' });
      return;
    }
    const free = swapFree && freeTrialFor('SWAP_TILE');
    const cost = boostCost('SWAP_TILE');
    if (!free && ngodaBalance < cost) {
      setNotice({ message: `Not enough Ngoda. Swap a Tile costs ${cost} Ngoda.`, kind: 'info' });
      return;
    }
    const start = game;
    let nextState: GameState;
    if (isOnlineGame) {
      const onlineNext = await recordOnlineBoost('SWAP_TILE', tileId);
      if (!onlineNext) return;
      nextState = onlineNext;
    } else {
      const result = applyAction(start, { type: 'USE_BOOST', boost: 'SWAP_TILE', tileId }, ctx);
      if (!result.ok) {
        setNotice({ message: engineErrorCopy(result.error), kind: 'error' });
        return;
      }
      nextState = result.state;
    }
    if (!(free ? await useFreeTrial('SWAP_TILE') : await spendNgodaForBoost('SWAP_TILE'))) {
      setNotice({ message: 'Not enough Ngoda.', kind: 'error' });
      return;
    }
    closeSheet();
    setSelectedTileId(null);
    setInvalidCells([]);
    rememberNewRackTiles(start, nextState);
    sfx('success');
    acceptState(nextState);
    setNotice({ message: 'Tile swapped. Your turn continues.', kind: 'success' });
  }

  const botKey =
    game &&
    player?.isBot &&
    game.status === 'IN_PROGRESS' &&
    !sheet
      ? `${game.gameId}:${game.turnNumber}:${game.currentPlayerIndex}:${game.moveLog.length}`
      : null;

  useEffect(() => {
    if (!botKey) {
      setBotThinking(false);
      return;
    }
    if (!game || !player?.isBot) return;
    preloadBotTrie();
    setBotThinking(true);
    let cancelled = false;
    const snapshot = game;
    const botPlayer = player;
    const timer = setTimeout(() => {
      if (cancelled) return;
      executeBotTurn(snapshot, botPlayer);
    }, 850);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botKey]);

  function finishMoveFlight(gameId: string, index: number): void {
    void markMovesSeen(gameId, index + 1).catch(() => undefined);
    setFlightTiles(null);
    setMoveAnim(null);
    const pending = finishAfterFlightRef.current;
    // Wait for the last unseen move, then open Results.
    if (pending && game && index >= game.moveLog.length - 1) {
      finishAfterFlightRef.current = null;
      finishAndShowResults(pending.state, pending.boostsOn);
    }
  }

  function startMoveFlight(state: GameState, index: number, move: Extract<Move, { type: 'PLAY' }>): void {
    const name = state.players.find((item) => item.id === move.playerId)?.name ?? 'Player';
    setMoveAnim({ move, index });
    setNotice({
      message: `${name} played ${move.words.map((word) => word.text).join(' + ')} for ${move.score} ${move.score === 1 ? 'point' : 'points'}`,
      kind: 'info',
    });
    let measured = false;
    const fallback = setTimeout(() => {
      if (!measured) finishMoveFlight(state.gameId, index);
    }, 500);
    const ref = zoomed ? zoomBoardWrapRef : boardWrapRef;
    ref.current?.measureInWindow((x, y, width) => {
      measured = true;
      clearTimeout(fallback);
      const pitch = (width - 3) / 15;
      const size = Math.max(18, Math.round(pitch) - 1);
      const count = move.placed.length;
      const tiles: FlightTile[] = move.placed.map((tile, tileIndex) => ({
        key: `${tile.tileId ?? 'tile'}-${tileIndex}`,
        unit: tile.token,
        points: tile.isBlank ? 0 : (TILESET.points[tile.token] ?? 0),
        blank: tile.isBlank,
        fromX: window.width / 2 - (count * pitch) / 2 + tileIndex * pitch,
        fromY: insets.top + 96,
        toX: x + 2 + (tile.col - 1) * pitch + (pitch - 1) / 2 - size / 2,
        toY: y + 2 + (tile.row - 1) * pitch + (pitch - 1) / 2 - size / 2,
        size,
      }));
      setFlightTiles(tiles);
    });
  }

  // Opponent moves: replay every move not shown yet, one at a time, in the order played.
  useEffect(() => {
    if (!game || loading || moveAnim) return;
    const myId = isOnlineGame ? myUserId : game.players.find((item) => !item.isBot)?.id ?? null;
    if (isOnlineGame && !myId) return;
    let cancelled = false;
    (async () => {
      const seen = await getSeenMoves(game.gameId);
      if (cancelled) return;
      let index = Math.min(seen, game.moveLog.length);
      while (index < game.moveLog.length) {
        const item = game.moveLog[index];
        const opponentPlay = item.type === 'PLAY' && item.playerId !== myId;
        if (opponentPlay && !reduceMotion) {
          startMoveFlight(game, index, item);
          return;
        }
        index += 1;
        await markMovesSeen(game.gameId, index);
        if (cancelled) return;
      }
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, loading, moveAnim, isOnlineGame, myUserId, reduceMotion]);

  // Offline retry: send the kept move again with the same move id when the connection returns.
  useEffect(() => {
    if (!isOnlineGame || !online || !pendingOnlineMove || sendingOnline) return;
    if (pendingOnlineRef.current !== pendingOnlineMove) return;
    void deliverPendingMove(pendingOnlineMove);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, pendingOnlineMove, sendingOnline, isOnlineGame]);

  // Live updates: while it is the other player's turn, fetch a fresh game state every few seconds.
  useEffect(() => {
    if (!isOnlineGame || !onlineGameId || !game || !myUserId) return;
    if (game.status !== 'IN_PROGRESS' || !online) return;
    if (sendingOnline || pendingOnlineMove) return;
    const current = game.players[game.currentPlayerIndex];
    if (current && current.id === myUserId) return;
    let cancelled = false;
    const refresh = async () => {
      if (cancelled || sendingOnlineRef.current || pendingOnlineRef.current) return;
      const loaded = await loadOnlineGame(onlineGameId);
      if (cancelled || !loaded.ok) return;
      const next = loaded.data.state;
      const changed =
        next.turnNumber !== game.turnNumber ||
        next.board.length !== game.board.length ||
        next.status !== game.status;
      if (!changed) return;
      applyLoadedOnline(loaded.data);
      const nextCurrent = next.players[next.currentPlayerIndex];
      if (next.status === 'IN_PROGRESS' && nextCurrent && nextCurrent.id === myUserId) {
        sfx('pickup');
      }
    };
    const timer = setInterval(() => void refresh(), 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnlineGame, onlineGameId, online, game, myUserId, sendingOnline, pendingOnlineMove]);

  function measureDragBox(): void {
    const ref = zoomed ? zoomBoardWrapRef : boardWrapRef;
    const scroll = { ...zoomScrollRef.current };
    ref.current?.measureInWindow((x, y, width) => {
      dragBoxRef.current = { x, y, size: width, scrollX: scroll.x, scrollY: scroll.y };
    });
    rackTrayRef.current?.measureInWindow((x, y, width, height) => {
      rackBoxRef.current = { x, y, width, height };
    });
  }

  function cellAtPoint(x: number, y: number): { row: number; col: number } | null {
    const box = dragBoxRef.current;
    if (!box) return null;
    // Board outer width = 2*border + 2*padding + 15 cells + 14 gaps.
    // Cell pitch is exactly (width - 3) / 15, and the first cell starts 2 px in.
    const offsetX = box.x + 2 - (zoomScrollRef.current.x - box.scrollX);
    const offsetY = box.y + 2 - (zoomScrollRef.current.y - box.scrollY);
    const pitch = (box.size - 3) / 15;
    const col = Math.floor((x - offsetX) / pitch) + 1;
    const row = Math.floor((y - offsetY) / pitch) + 1;
    if (row < 1 || row > 15 || col < 1 || col > 15) return null;
    return { row, col };
  }

  function setGhostPosition(x: number, y: number): void {
    const size = ghostSizeRef.current;
    const left = Math.max(2, Math.min(window.width - size - 2, x - size / 2));
    const top = Math.max(2, Math.min(window.height - size - 2, y - 44 - size / 2));
    ghostPos.setValue({ x: left, y: top });
  }

  function startDrag(tileId: string, source: 'rack' | 'board', x: number, y: number): void {
    if (!game || sheet || !guardHumanTurn()) return;
    measureDragBox();
    dragPointRef.current = { x, y };
    setGhostPosition(x, y);
    const next: DragState = { tileId, source, target: null };
    dragRef.current = next;
    setSelectedTileId(source === 'rack' ? tileId : null);
    setDrag(next);
    sfx('pickup');
  }

  function handleDragStart(tileId: string, x: number, y: number): void {
    startDrag(tileId, 'rack', x, y);
  }

  function handleBoardTileDragStart(tileId: string, x: number, y: number): void {
    startDrag(tileId, 'board', x, y);
  }

  function movePendingTile(tileId: string, target: { row: number; col: number } | null): boolean {
    if (!game) return false;
    const moving = game.pending.find((tile) => tile.tileId === tileId);
    if (!moving) return false;
    const others = game.pending.filter((tile) => tile.tileId !== tileId);
    const desired = target ? [...others, { ...moving, row: target.row, col: target.col }] : others;
    const recalled = applyAction(game, { type: 'RECALL_TILES' }, ctx);
    if (!recalled.ok) return false;
    let next = recalled.state;
    for (const tile of desired) {
      const placed = applyAction(
        next,
        {
          type: 'PLACE_TILE',
          tileId: tile.tileId,
          row: tile.row,
          col: tile.col,
          blankToken: tile.isBlank ? tile.token : undefined,
        },
        ctx,
      );
      if (!placed.ok) return false;
      next = placed.state;
    }
    if (target) markEnterCells([target]);
    acceptState(next);
    setInvalidCells([]);
    setSelectedTileId(null);
    sfx(target ? 'place' : 'pickup');
    return true;
  }

  function handleDragMove(tileId: string, x: number, y: number): void {
    dragPointRef.current = { x, y };
    // Move the ghost with a native animation value. No React render per finger move.
    setGhostPosition(x, y);
    const target = cellAtPoint(x, y);
    const current = dragRef.current;
    if (!current || current.tileId !== tileId) return;
    if (current.target?.row === target?.row && current.target?.col === target?.col) return;
    const next: DragState = { ...current, target };
    dragRef.current = next;
    setDrag(next);
  }

  function handleDragCancel(): void {
    dragPointRef.current = null;
    dragBoxRef.current = null;
    rackBoxRef.current = null;
    dragRef.current = null;
    setDrag(null);
  }

  function handleDragEnd(tileId: string, x: number, y: number): void {
    const target = cellAtPoint(x, y);
    const rackBox = rackBoxRef.current;
    const droppedOnRack = Boolean(
      rackBox &&
        x >= rackBox.x &&
        x <= rackBox.x + rackBox.width &&
        y >= rackBox.y &&
        y <= rackBox.y + rackBox.height,
    );
    dragPointRef.current = null;
    dragBoxRef.current = null;
    rackBoxRef.current = null;
    dragRef.current = null;
    setDrag(null);
    if (!game) return;
    if (!guardHumanTurn()) return;
    const pendingTile = game.pending.find((tile) => tile.tileId === tileId);

    // A tile already on the board: move it to a new square, or drop it back on the rack.
    if (pendingTile) {
      if (droppedOnRack) {
        movePendingTile(tileId, null);
        return;
      }
      if (!target) return;
      if (target.row === pendingTile.row && target.col === pendingTile.col) return;
      const occupiedByOther =
        game.board.some((tile) => tile.row === target.row && tile.col === target.col) ||
        game.pending.some(
          (tile) => tile.tileId !== tileId && tile.row === target.row && tile.col === target.col,
        );
      if (occupiedByOther) {
        sfx('error');
        return;
      }
      movePendingTile(tileId, target);
      return;
    }

    // A rack tile dropped back on the rack just returns to its slot.
    if (droppedOnRack || !target) return;
    const occupied =
      game.board.some((tile) => tile.row === target.row && tile.col === target.col) ||
      game.pending.some((tile) => tile.row === target.row && tile.col === target.col);
    if (occupied) {
      sfx('error');
      setNotice({ message: 'That square already has a tile.', kind: 'error' });
      return;
    }
    const tile = player?.rack.find((item) => item.id === tileId);
    if (!tile) {
      setSelectedTileId(null);
      return;
    }
    if (tile.isBlank) {
      setSelectedTileId(tile.id);
      setBlankTarget(target);
      setBlankUnit('a');
      setSheet('blank');
      return;
    }
    const result = applyAction(
      game,
      { type: 'PLACE_TILE', tileId: tile.id, row: target.row, col: target.col },
      ctx,
    );
    if (result.ok) {
      markEnterCells([target]);
      acceptState(result.state);
      setSelectedTileId(null);
      setInvalidCells([]);
      focusAfterPlace(target.row, target.col);
      sfx('place');
    } else {
      sfx('error');
      setNotice({ message: engineErrorCopy(result.error), kind: 'error' });
    }
  }

  useEffect(() => {
    if (!drag || !zoomed) return;
    const timer = setInterval(() => {
      const point = dragPointRef.current;
      if (!point) return;
      let dx = 0;
      let dy = 0;
      if (point.x < 70) dx = -24;
      else if (point.x > window.width - 70) dx = 24;
      if (point.y < 120) dy = -24;
      else if (point.y > window.height - 100) dy = 24;
      if (dx === 0 && dy === 0) return;
      const nextX = Math.max(0, zoomScrollRef.current.x + dx);
      const nextY = Math.max(0, zoomScrollRef.current.y + dy);
      zoomScrollRef.current = { x: nextX, y: nextY };
      zoomHRef.current?.scrollTo({ x: nextX, animated: false });
      zoomVRef.current?.scrollTo({ y: nextY, animated: false });
      const target = cellAtPoint(point.x, point.y);
      const current = dragRef.current;
      if (!current) return;
      if (current.target?.row === target?.row && current.target?.col === target?.col) return;
      const next: DragState = { ...current, target };
      dragRef.current = next;
      setDrag(next);
    }, 60);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.tileId, zoomed, window.width, window.height]);

  if (loading || !game || !player) {
    return (
      <View style={styles.root}>
        <FeltBackground />
        <View style={styles.loadingWrap}>
          <Text style={styles.loadingText}>{loading ? 'Loading game…' : onlineLoadError ?? 'No game in progress.'}</Text>
          {!loading && onlineLoadError ? (
            <Button
              label="Back to Home"
              variant="secondary"
              size="md"
              onPress={() => router.replace('/home')}
              style={styles.loadErrorButton}
            />
          ) : null}
        </View>
      </View>
    );
  }

  const rackTiles = rackPlayer?.rack ?? [];
  const opponent = game.players.find((item) => item.id !== rackPlayer?.id) ?? game.players[0];
  const opponentBacks = opponent.rack.length > 0 ? Math.min(RACK_SLOTS, opponent.rack.length) : RACK_SLOTS;
  const spyTiles =
    game.spyReveal && player && game.spyReveal.playerId === player.id && game.spyReveal.turnNumber === game.turnNumber
      ? game.spyReveal.tiles
      : [];
  const pendingCount = game.pending.length;
  const nextPlayer = game.players[(game.currentPlayerIndex + 1) % game.players.length];
  const isMyOnlineTurn = isOnlineGame && Boolean(myUserId && player.id === myUserId);
  const isHumanTurn =
    game.status === 'IN_PROGRESS' &&
    (isOnlineGame ? isMyOnlineTurn : !player.isBot) &&
    !sendingOnline &&
    !pendingOnlineMove &&
    !usingOnlineBoost &&
    !moveAnim;
  let scorelessHint: string | null = null;
  if (game.consecutiveScorelessTurns >= 3) {
    const remaining = Math.max(0, 6 - (game.consecutiveScorelessTurns + 1));
    scorelessHint =
      remaining === 0
        ? 'This turn would be the sixth scoreless turn and end the game.'
        : `${remaining} more scoreless ${remaining === 1 ? 'turn ends' : 'turns end'} the game.`;
  }

  const unseenUnits = ALPHABET_UNITS.filter((unit) => (bagCounts.counts[unit] ?? 0) > 0);
  const draggedTile = drag
    ? drag.source === 'board'
      ? game.pending.find((tile) => tile.tileId === drag.tileId) ?? null
      : rackPlayer?.rack.find((tile) => tile.id === drag.tileId) ?? null
    : null;
  const ghostSize = Math.min(68, Math.max(46, Math.round(tileSize * 1.15)));
  ghostSizeRef.current = ghostSize;
  const lastMoveActor = lastMove
    ? isOnlineGame
      ? lastMove.playerId === myUserId
        ? 'You'
        : game.players.find((item) => item.id === lastMove.playerId)?.name ?? 'Player'
      : game.players.find((item) => item.id === lastMove.playerId)?.name === 'You'
        ? 'You'
        : game.players.find((item) => item.id === lastMove.playerId)?.name ?? 'Player'
    : '';
  // Plain value, not a hook: this sits after an early return.
  const bubble = (() => {
    if (!placement || !game || game.pending.length === 0) return null;
    if (!showValidity) {
      const text = placement.score !== null ? `${placement.score} ${placement.score === 1 ? 'point' : 'points'}` : 'No word yet';
      return { tone: 'neutral' as const, text, word: null as string | null };
    }
    if (placement.valid) {
      const score = placement.score ?? 0;
      return { tone: 'good' as const, text: `${score} ${score === 1 ? 'point' : 'points'}`, word: placement.badgeWord };
    }
    const invalid = placement.invalidWords[0] ?? null;
    const reason = invalid ? `'${invalid}' is not a word` : placement.issues[0]?.message ?? 'Check your tiles';
    const scoreText = placement.score !== null ? `${placement.score} ${placement.score === 1 ? 'point' : 'points'} · ` : '';
    return { tone: 'bad' as const, text: `${scoreText}${reason}`, word: null as string | null };
  })();

  const canTapBubble = Boolean(bubble?.tone === 'good' && bubble.word && getGloss(bubble.word)?.definitionEnglish);

  function openMeaningForWord(word: string): void {
    const found = placement?.words.find((item) => item.text === word);
    const units = found ? found.cells.map((cell) => cell.token) : (tokeniseWord(word) ?? []);
    const info = getGloss(word);
    setGloss({
      word,
      units,
      definitionEnglish: info?.definitionEnglish,
      partOfSpeech: info?.partOfSpeech,
      exampleSentence: info?.exampleSentence,
    });
    setSheet('gloss');
  }

  const renderBubble = (width: number) => {
    if (!bubble || !game) return null;
    const layout = computeBubbleLayout(width, game.pending, game.board, bubble.text);
    const backgroundColor = bubble.tone === 'good' ? colors.success : bubble.tone === 'bad' ? colors.terracotta : colors.zambezi;
    const boxStyle = [
      styles.scoreBubble,
      { left: layout.left, top: layout.top, width: layout.width, height: layout.height, backgroundColor },
    ];
    const label = <Text allowFontScaling={false} numberOfLines={1} style={styles.scoreBubbleText}>{bubble.text}</Text>;
    return (
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        {canTapBubble && bubble.word ? (
          <Pressable
            onPress={() => openMeaningForWord(bubble.word!)}
            accessibilityRole="button"
            accessibilityLabel={`${bubble.text}. Tap to see the meaning.`}
            hitSlop={6}
            style={boxStyle}
          >
            {label}
          </Pressable>
        ) : (
          <View pointerEvents="none" style={boxStyle}>
            {label}
          </View>
        )}
      </View>
    );
  };

  let statusText: string;
  if (livePreview) {
    statusText = livePreview.kind === 'invalid' ? livePreview.message : livePreview.label;
  } else if (lastMove) {
    if (lastMove.type === 'PLAY') {
      const wordText = lastMove.words.map((word) => word.text).join(' + ');
      statusText = `${lastMoveActor} played ${wordText} for ${lastMove.score} ${lastMove.score === 1 ? 'point' : 'points'}`;
    } else if (lastMove.type === 'EXCHANGE') {
      statusText = `${lastMoveActor} exchanged ${lastMove.count} ${lastMove.count === 1 ? 'tile' : 'tiles'}.`;
    } else if (lastMove.type === 'BOOST') {
      statusText = `${lastMoveActor} used ${BOOST_NAMES[lastMove.boost] ?? 'a boost'}.`;
    } else {
      statusText = `${lastMoveActor} passed.`;
    }
  } else if (player.isBot) {
    statusText = `${player.name} is thinking…`;
  } else if (isOnlineGame) {
    statusText = isMyOnlineTurn ? 'Your turn' : `${player.name}'s turn`;
  } else {
    statusText = turnLabel(player.name);
  }
  const submitReady = showValidity && livePreview?.kind === 'valid' && placement?.valid === true;
  const dragEnabled = isHumanTurn && !sheet && !botThinking;

  const renderRack = () => (
    <View ref={rackTrayRef} collapsable={false} style={styles.rackTray}>
      {Array.from({ length: RACK_SLOTS }, (_, index) => {
        const tile = rackTiles[index];
        if (!tile || rackPlayer?.isBot) {
          return (
            <View key={`empty-${index}`} style={styles.rackSlot}>
              <View
                style={[
                  styles.emptySlot,
                  { width: tileSize, height: tileSize, borderRadius: Math.max(4, Math.round(tileSize * 0.16)) },
                ]}
              />
            </View>
          );
        }
        const points = tile.isBlank ? 0 : tile.token ? TILESET.points[tile.token] : 0;
        return (
          <View key={tile.id} style={styles.rackSlot}>
            <DraggableRackTile
              tileId={tile.id}
              testID={`rack-${tile.id}`}
              unit={tile.isBlank ? null : tile.token}
              points={points}
              blank={tile.isBlank}
              size={tileSize}
              selected={selectedTileId === tile.id}
              dragEnabled={dragEnabled}
              hidden={drag?.source === 'rack' && drag.tileId === tile.id}
              animateIn={enterRackIds.includes(tile.id)}
              reduceMotion={reduceMotion}
              onPress={() => {
                setSelectedTileId((previous) => (previous === tile.id ? null : tile.id));
                setInvalidCells([]);
              }}
              onDragStart={handleDragStart}
              onDragMove={handleDragMove}
              onDragEnd={handleDragEnd}
              onDragCancel={handleDragCancel}
              accessibilityLabel={tile.isBlank ? 'Blank tile, 0 points' : `${tile.token} tile, ${points} points`}
            />
          </View>
        );
      })}
    </View>
  );

  return (
    <View style={styles.root}>
      <FeltBackground />

      {flightTiles && moveAnim ? (
        <MoveFlight
          key={moveAnim.index}
          tiles={flightTiles}
          onDone={() => finishMoveFlight(game.gameId, moveAnim.index)}
        />
      ) : null}

      <View style={[styles.matchHeader, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.replace('/home')}
            accessibilityRole="button"
            accessibilityLabel="Go to home"
            hitSlop={8}
            style={({ pressed }) => [styles.topCircle, pressed && styles.pressed]}
          >
            <Icon name="arrow_back_ios_new" size={17} color={colors.onZambezi} />
          </Pressable>
          <View style={[styles.turnPill, submitReady && styles.turnPillValid]}>
            <Text style={styles.turnText} numberOfLines={2}>
              {statusText}
            </Text>
          </View>
        </View>

        {game.players.length <= 2 ? (
          <View style={styles.scoreRow}>
            {game.players.map((item, index) => (
              <ScoreChip
                key={item.id}
                name={
                  item.isBot
                    ? `${item.name} (Bot)`
                    : isOnlineGame && item.id === myUserId
                      ? `${item.name} (You)`
                      : item.name
                }
                score={item.score}
                active={index === game.currentPlayerIndex}
                onPress={() => setSheet('tiles')}
                style={styles.scoreChip}
              />
            ))}
          </View>
        ) : (
          <View style={styles.compactScoreRow}>
            {game.players.map((item, index) => {
              const active = index === game.currentPlayerIndex;
              return (
                <Pressable
                  key={item.id}
                  testID={`score-${item.id}`}
                  onPress={() => setSheet('tiles')}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${item.score} points${active ? ', current player' : ''}`}
                  style={({ pressed }) => [
                    styles.compactChip,
                    active && styles.compactChipActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text numberOfLines={1} style={[styles.compactName, active && styles.compactNameActive]}>
                    {isOnlineGame && item.id === myUserId ? `${item.name} (You)` : item.name}
                  </Text>
                  <Text style={[styles.compactScore, active && styles.compactScoreActive]}>{item.score}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
        <ChevronRibbon style={styles.headerRibbon} height={10} opacity={0.34} />
      </View>

      {!online ? <OfflineBanner style={styles.offlineWrap} /> : null}

      <View style={styles.turnZone}>
        <Animated.View style={{ opacity: zoneOpacity, transform: [{ translateX: zoneSlide }] }}>
        {game.status !== 'IN_PROGRESS' ? null : !isHumanTurn ? (
          <View
            style={styles.opponentRack}
            accessibilityLabel={`${opponent.name} rack, ${opponentBacks} tiles`}
          >
            <Text style={styles.opponentLabel} numberOfLines={1}>
              {opponent.name} · {botThinking ? 'thinking…' : 'waiting'}
            </Text>
            <View style={styles.tileBacks}>
              {Array.from({ length: opponentBacks }, (_, index) => (
                <View key={`back-${index}`} style={styles.tileBack} />
              ))}
            </View>
          </View>
        ) : boosts ? (
          <View style={styles.boostZone}>
            {spyTiles.length > 0 ? (
              <View style={styles.spyRow}>
                <Text style={styles.spyLabel}>Spy:</Text>
                {spyTiles.map((tile) => (
                  <Tile
                    key={tile.id}
                    unit={tile.isBlank ? null : tile.token}
                    points={tile.isBlank || !tile.token ? 0 : (TILESET.points[tile.token] ?? 0)}
                    blank={tile.isBlank}
                    size={26}
                  />
                ))}
              </View>
            ) : null}
            <View style={styles.boostRow}>
              {BOOST_BUTTONS.map((boostType) => {
                const left = boostRemaining(game, player.id, boostType);
                const meta = BOOST_META[boostType];
                const free = left > 0 && freeTrialFor(boostType);
                return (
                  <Pressable
                    key={boostType}
                    onPress={() => requestBoost(boostType)}
                    accessibilityRole="button"
                    accessibilityLabel={`${meta.label} boost, ${left} uses left${free ? ', free try' : `, ${boostCost(boostType)} Ngoda`}`}
                    style={({ pressed }) => [
                      styles.boostButton,
                      free && styles.boostButtonFree,
                      left <= 0 && styles.boostButtonEmpty,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Icon name={BOOST_ICONS[boostType]} size={21} color={colors.zambeziDeep} />
                    <View style={[styles.boostCountBadge, left <= 0 && styles.boostCountBadgeEmpty]}>
                      <Text allowFontScaling={false} style={styles.boostCountText}>
                        {left}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.boostOffRow}>
            <Text style={styles.boostOffText}>Boosts are off for this game.</Text>
          </View>
        )}
        </Animated.View>
      </View>

      <View
        style={styles.boardZone}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          const nextWidth = Math.max(200, Math.round(width - 4));
          const nextHeight = Math.max(200, Math.round(height - 4));
          setBoardViewport((previous) =>
            previous.width === nextWidth && previous.height === nextHeight
              ? previous
              : { width: nextWidth, height: nextHeight },
          );
        }}
      >
        {zoomed ? (
          <View
            style={styles.zoomViewport}
            testID="zoom-viewport"
            accessibilityLabel="Zoomed board. Double-tap to zoom out."
            {...pinchResponder.panHandlers}
          >
            <ScrollView
              ref={zoomVRef}
              style={styles.zoomVertical}
              contentContainerStyle={styles.zoomVerticalContent}
              showsVerticalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={(event) => {
                zoomScrollRef.current = {
                  ...zoomScrollRef.current,
                  y: event.nativeEvent.contentOffset.y,
                };
              }}
            >
              <ScrollView
                ref={zoomHRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.zoomHorizontal}
                contentContainerStyle={styles.zoomHorizontalContent}
                scrollEventThrottle={16}
                onScroll={(event) => {
                  zoomScrollRef.current = {
                    ...zoomScrollRef.current,
                    x: event.nativeEvent.contentOffset.x,
                  };
                }}
              >
                <View ref={zoomBoardWrapRef} style={[styles.zoomBoardWrap, { width: zoomWidth }]} collapsable={false}>
                  <Board
                    tiles={boardTiles}
                    maxWidth={zoomWidth}
                    onCellPress={handleCellPress}
                    onCellLongPress={handleCellLongPress}
                    dragTarget={drag?.target ?? null}
                    enterCells={enterCells}
                    reduceMotion={reduceMotion}
                    pendingDragEnabled={dragEnabled && pendingCount > 0}
                    draggingTileId={drag?.source === 'board' ? drag.tileId : null}
                    onPendingDragStart={handleBoardTileDragStart}
                    onPendingDragMove={handleDragMove}
                    onPendingDragEnd={handleDragEnd}
                    onPendingDragCancel={handleDragCancel}
                  />
                  {renderBubble(zoomWidth)}
                </View>
              </ScrollView>
            </ScrollView>
          </View>
        ) : (
          <View ref={boardWrapRef} style={styles.boardWrap} collapsable={false}>
            <Board
              tiles={boardTiles}
              maxWidth={boardMax}
              onCellPress={handleCellPress}
              onCellLongPress={handleCellLongPress}
              dragTarget={drag?.target ?? null}
              enterCells={enterCells}
              reduceMotion={reduceMotion}
              pendingDragEnabled={dragEnabled && pendingCount > 0}
              draggingTileId={drag?.source === 'board' ? drag.tileId : null}
              onPendingDragStart={handleBoardTileDragStart}
              onPendingDragMove={handleDragMove}
              onPendingDragEnd={handleDragEnd}
              onPendingDragCancel={handleDragCancel}
            />
            {renderBubble(boardMax)}
          </View>
        )}
      </View>

      <View style={styles.rackArea}>{renderRack()}</View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        <BarIcon glyph="☰" label="Open game menu" onPress={() => setSheet('pause')} />
        <BarIcon
          glyph="⇢"
          label="Pass turn"
          onPress={openPassConfirm}
          disabled={pendingCount > 0 || !isHumanTurn}
          style={styles.barGap}
        />
        <View style={styles.passWrap}>
          <Button
            label="Submit"
            variant={submitReady ? 'amber' : 'secondary'}
            size="md"
            disabled={pendingCount === 0 || !isHumanTurn}
            accessibilityLabel={submitReady ? 'Submit word' : 'Submit word, not ready'}
            onPress={handleSubmit}
            style={styles.passButton}
          />
        </View>
        {pendingCount > 0 ? (
          <BarIcon glyph="↺" label="Recall tiles" onPress={handleRecall} disabled={!isHumanTurn} />
        ) : (
          <BarIcon glyph="⤨" label="Shuffle rack" onPress={handleShuffle} disabled={!isHumanTurn} />
        )}
        <BarIcon glyph="" count={bagCount} label="Tiles remaining" onPress={() => setSheet('tiles')} style={styles.barStart} />
      </View>

      {sheet === 'pause' ? (
        <Sheet
          onClose={closeSheet}
          title="Menu"
          subtitle={`${mode === 'online' ? 'Online game' : 'Practice vs Muku'} · Turn ${game.turnNumber} · ${game.players.length} players`}
        >
          <Text style={styles.wordCheckNote}>
            Word check before submit: {game.showValidity === false ? 'Off' : 'On'} · set at game start
          </Text>
          <OptionButton icon="▶" label="Resume" detail={turnLabel(player.name)} onPress={closeSheet} />
          <OptionButton
            icon="◎"
            label="Tiles Remaining"
            detail={`${bagCount} tiles in the bag`}
            onPress={() => setSheet('tiles')}
          />
          <OptionButton
            icon="↺"
            label="Recall tiles"
            detail={pendingCount > 0 ? 'Return placed tiles to your rack' : 'No tiles placed yet'}
            disabled={pendingCount === 0 || player.isBot}
            onPress={() => {
              closeSheet();
              handleRecall();
            }}
          />
          <OptionButton
            icon="⇄"
            label="Exchange tiles"
            detail={pendingCount > 0 ? 'Recall placed tiles first' : `${bagCount} tiles in the bag`}
            disabled={pendingCount > 0 || player.isBot}
            onPress={openExchange}
          />
          <OptionButton
            icon="→"
            label="Pass turn"
            detail={pendingCount > 0 ? 'Recall placed tiles first' : 'Score no points and hand over the turn'}
            disabled={pendingCount > 0 || player.isBot}
            onPress={openPassConfirm}
          />
          <OptionButton
            icon="★"
            label="Wallet & Boosts"
            detail={`${ngodaBalance} Ngoda · boosts are ${boosts ? 'on' : 'off'}`}
            onPress={() => {
              closeSheet();
              router.push('/wallet');
            }}
          />
          <OptionButton
            icon="?"
            label="How to Play"
            onPress={() => {
              closeSheet();
              router.push('/how-to-play');
            }}
          />
          <OptionButton
            icon="⚙"
            label="Settings"
            onPress={() => {
              closeSheet();
              router.push('/settings');
            }}
          />
          <OptionButton
            icon="✕"
            label={isOnlineGame ? 'Leave game' : 'Abandon game'}
            detail={isOnlineGame ? 'The game stays on the server' : 'Discard this game and return Home'}
            destructive
            onPress={() => setSheet('abandonConfirm')}
            style={styles.lastOption}
          />
        </Sheet>
      ) : null}

      {sheet === 'exchange' ? (
        <Sheet
          onClose={closeSheet}
          title="Exchange tiles"
          subtitle={`Bag: ${bagCount} tiles · Choose tiles to swap`}
          footer={
            <View style={styles.sheetFooter}>
              <Button
                label={
                  exchangeSelected.length === 0
                    ? 'Exchange tiles'
                    : `Exchange ${exchangeSelected.length} ${exchangeSelected.length === 1 ? 'tile' : 'tiles'}`
                }
                disabled={exchangeSelected.length === 0 || exchangeSelected.length > bagCount}
                onPress={confirmExchange}
              />
              <Button label="Cancel" variant="ghost" onPress={closeSheet} />
            </View>
          }
        >
          <View style={styles.exchangeGrid}>
            {rackTiles.map((tile) => {
              const isSelected = exchangeSelected.includes(tile.id);
              const points = tile.isBlank ? 0 : tile.token ? TILESET.points[tile.token] : 0;
              return (
                <Pressable
                  key={tile.id}
                  onPress={() => toggleExchangeTile(tile.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={tile.isBlank ? 'Exchange blank tile' : `Exchange ${tile.token} tile`}
                  style={styles.exchangeSlot}
                >
                  <View style={[styles.check, isSelected && styles.checkActive]}>
                    {isSelected ? <Text style={styles.checkTick}>✓</Text> : null}
                  </View>
                  <Tile
                    unit={tile.isBlank ? null : tile.token}
                    points={points}
                    blank={tile.isBlank}
                    size={52}
                    selected={isSelected}
                  />
                </Pressable>
              );
            })}
          </View>
          {exchangeSelected.length > bagCount ? (
            <Text style={[typography.caption, styles.sheetNote]}>The bag does not have that many tiles.</Text>
          ) : null}
          <Text style={[typography.caption, styles.sheetNote]}>
            New tiles are drawn from the bag first, so exchanged tiles cannot come straight back.
          </Text>
        </Sheet>
      ) : null}

      {sheet === 'passConfirm' ? (
        <Sheet
          onClose={closeSheet}
          title="Pass turn"
          subtitle={`Pass to ${nextPlayer.name}?`}
          footer={
            <View style={styles.sheetFooter}>
              <Button label="Pass turn" onPress={confirmPass} />
              <Button label="Cancel" variant="secondary" onPress={closeSheet} />
            </View>
          }
        >
          <Text style={[typography.body, styles.sheetText]}>
            {player.name} scores no points. The turn goes to {nextPlayer.name}.
          </Text>
          {scorelessHint ? <Text style={[typography.caption, styles.sheetNote]}>{scorelessHint}</Text> : null}
        </Sheet>
      ) : null}

      {sheet === 'tiles' ? (
        <Sheet
          onClose={closeSheet}
          title="Tiles Remaining"
          subtitle={isOnlineGame ? `Bag: ${bagCount} tiles` : `Bag: ${bagCount} tiles · Units you cannot see yet`}
          footer={<Button label="Close" variant="secondary" onPress={closeSheet} />}
        >
          {isOnlineGame ? (
            <Text style={[typography.body, styles.sheetText]}>
              The bag has {bagCount} tiles. In online play you see the count only.
            </Text>
          ) : unseenUnits.length === 0 && bagCounts.blanks === 0 ? (
            <Text style={[typography.body, styles.sheetText]}>The bag is empty.</Text>
          ) : (
            <View style={styles.tilesGrid}>
              {unseenUnits.map((unit) => (
                <View key={unit} style={styles.tileCountCell}>
                  <Text style={styles.tileCountUnit}>{unit}</Text>
                  <Text style={styles.tileCountValue}>×{bagCounts.counts[unit]}</Text>
                </View>
              ))}
              {bagCounts.blanks > 0 ? (
                <View style={styles.tileCountCell}>
                  <Text style={styles.tileCountUnit}>Blank</Text>
                  <Text style={styles.tileCountValue}>×{bagCounts.blanks}</Text>
                </View>
              ) : null}
            </View>
          )}
          {!isOnlineGame ? (
            <Text style={[typography.caption, styles.sheetNote]}>
              Counts exclude tiles on the board and tiles in {rackPlayer?.name ?? player.name}&apos;s rack.
            </Text>
          ) : null}
        </Sheet>
      ) : null}

      {sheet === 'abandonConfirm' ? (
        <Sheet
          onClose={closeSheet}
          title={isOnlineGame ? 'Leave game' : 'Abandon game'}
          subtitle={isOnlineGame ? 'The game stays on the server' : 'This cannot be undone'}
          footer={
            <View style={styles.sheetFooter}>
              <Button label="Abandon game" variant="danger" onPress={() => void confirmAbandon()} />
              <Button label="Keep playing" variant="secondary" onPress={closeSheet} />
            </View>
          }
        >
          <Text style={[typography.body, styles.sheetText]}>
            {isOnlineGame
              ? 'Leave this game? It stays on the server. You can open it again later.'
              : 'Discard this game? Scores, moves and the saved game will be lost.'}
          </Text>
        </Sheet>
      ) : null}

      {sheet === 'blank' ? (
        <Sheet
          onClose={closeSheet}
          title="Choose a unit"
          subtitle={
            blankTarget
              ? `Blank at row ${blankTarget.row}, column ${blankTarget.col} · What sound does it stand for?`
              : 'What sound does this blank stand for?'
          }
          footer={
            <View style={styles.sheetFooter}>
              <Button label={`Place blank as "${blankUnit}"`} onPress={confirmBlank} />
              <Button label="Cancel" variant="ghost" onPress={closeSheet} />
            </View>
          }
        >
          <View style={styles.blankPreview}>
            <Tile unit={blankUnit} size={62} blank />
            <Text style={[typography.small, styles.blankPreviewText]}>Blank tiles score 0 points.</Text>
          </View>
          {ALPHABET_GROUPS.map((group) => {
            const units = group.units.filter((unit) => TILESET.points[unit] !== undefined);
            if (units.length === 0) return null;
            return (
              <View key={group.label} style={styles.blankGroup}>
                <Text style={[typography.label, styles.blankGroupLabel]}>{group.label}</Text>
                <View style={styles.blankUnits}>
                  {units.map((unit) => {
                    const active = unit === blankUnit;
                    return (
                      <Pressable
                        key={unit}
                        onPress={() => setBlankUnit(unit)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`Blank as ${unit}`}
                        style={[styles.blankChip, active && styles.blankChipActive]}
                      >
                        <Text style={[styles.blankChipText, active && styles.blankChipTextActive]}>{unit}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })}
        </Sheet>
      ) : null}

      {sheet === 'boostOffer' && offerBoost ? (
        (() => {
          const meta = BOOST_META[offerBoost];
          const cost = boostCost(offerBoost);
          const free = offerFree && freeTrialFor(offerBoost);
          return (
            <Sheet
              onClose={closeSheet}
              title={meta.label}
              subtitle={meta.detail}
              footer={<Button label="Cancel" variant="ghost" onPress={closeSheet} />}
            >
              <View style={styles.boostCard}>
                <Text style={styles.boostCardTitle}>
                  {free ? `Free try: ${meta.label}` : `Cost: ${cost} Ngoda`}
                </Text>
                <View style={styles.ngodaRow}>
                  <Icon name="diamond" size={16} color={colors.zambeziDeep} filled />
                  <Text style={styles.ngodaText}>You have {ngodaBalance} Ngoda</Text>
                </View>
                <Text style={[typography.body, styles.boostCardText]}>
                  {free
                    ? `Your first try of each boost is free. After that, ${meta.label} costs ${cost} Ngoda.`
                    : `${meta.label} costs ${cost} Ngoda. Earn Ngoda from daily games, new words and videos.`}
                </Text>
              </View>
              <View style={styles.boostOfferActions}>
                {free ? (
                  <Button
                    label={`Use free ${meta.label}`}
                    variant="primary"
                    size="lg"
                    onPress={() => void confirmBoost('free')}
                  />
                ) : null}
                <Button
                  label={`Use ${cost} Ngoda (${ngodaBalance} left)`}
                  variant={free ? 'secondary' : 'primary'}
                  size="lg"
                  disabled={ngodaBalance < cost}
                  onPress={() => void confirmBoost('ngoda')}
                />
                <Button label="Watch a video" variant="secondary" size="lg" disabled onPress={() => {}} />
                <Text style={[typography.caption, styles.sheetNote]}>
                  Rewarded videos will come later. For now, Ngoda comes from daily games and new words.
                </Text>
              </View>
            </Sheet>
          );
        })()
      ) : null}

      {sheet === 'hint' && hintReveal ? (
        <Sheet
          onClose={closeSheet}
          title="Hint"
          subtitle="A word you can build from your rack"
          footer={<Button label="Close" variant="secondary" onPress={closeSheet} />}
        >
          <View style={styles.glossTokens}>
            {hintReveal.units.map((unit, index) => (
              <Tile key={`${unit}-${index}`} unit={unit} points={TILESET.points[unit] ?? 0} size={40} />
            ))}
          </View>
          <Text style={styles.glossWord}>{hintReveal.word}</Text>
          <Text style={[typography.body, styles.glossText]}>
            {hintReveal.definitionEnglish ?? 'No English meaning in this draft word list yet.'}
          </Text>
          <Text style={[typography.caption, styles.sheetNote]}>{hintReveal.where}</Text>
          <View style={styles.boostOfferActions}>
            <Button
              label={`Show where · ${boostCost('SHOW_WHERE')} Ngoda`}
              variant="secondary"
              disabled={ngodaBalance < boostCost('SHOW_WHERE') || boostRemaining(game, player.id, 'SHOW_WHERE') <= 0}
              onPress={() => void handleShowWhere()}
            />
            <Button
              label="Add to vocabulary"
              variant="secondary"
              onPress={() => {
                void addVocabularyWord(hintReveal.word)
                  .then(() => setNotice({ message: `${hintReveal.word} added to vocabulary.`, kind: 'success' }))
                  .catch(() => setNotice({ message: 'Could not add the word.', kind: 'error' }));
              }}
            />
            <Button
              label="Open word detail"
              variant="secondary"
              onPress={() => {
                const word = hintReveal.word;
                closeSheet();
                router.push(`/word/${encodeURIComponent(word)}`);
              }}
            />
          </View>
        </Sheet>
      ) : null}

      {sheet === 'spy' && game.spyReveal && game.spyReveal.turnNumber === game.turnNumber ? (
        <Sheet
          onClose={closeSheet}
          title="Word Spy"
          subtitle={`Tiles from ${
            game.players.find((item) => item.id === game.spyReveal?.targetPlayerId)?.name ?? 'the opponent'
          }'s rack`}
          footer={<Button label="Close" variant="secondary" onPress={closeSheet} />}
        >
          <View style={styles.glossTokens}>
            {game.spyReveal.tiles.map((tile) => (
              <Tile
                key={tile.id}
                unit={tile.isBlank ? null : tile.token}
                points={tile.isBlank || !tile.token ? 0 : (TILESET.points[tile.token] ?? 0)}
                blank={tile.isBlank}
                size={44}
              />
            ))}
          </View>
          <Text style={[typography.body, styles.sheetText]}>
            These tiles stay visible above the board until your turn ends.
          </Text>
          <Text style={[typography.caption, styles.sheetNote]}>
            Picked at random from the opponent rack. The other tiles stay hidden.
          </Text>
        </Sheet>
      ) : null}

      {sheet === 'swapPick' ? (
        <Sheet
          onClose={closeSheet}
          title="Swap a Tile"
          subtitle={`Bag: ${bagCount} ${bagCount === 1 ? 'tile' : 'tiles'} · Pick 1 tile to swap`}
          footer={<Button label="Cancel" variant="ghost" onPress={closeSheet} />}
        >
          <View style={styles.exchangeGrid}>
            {rackTiles.map((tile) => {
              const points = tile.isBlank ? 0 : tile.token ? TILESET.points[tile.token] : 0;
              return (
                <Pressable
                  key={tile.id}
                  onPress={() => void confirmSwap(tile.id)}
                  accessibilityRole="button"
                  accessibilityLabel={tile.isBlank ? 'Swap blank tile' : `Swap ${tile.token} tile`}
                  style={[styles.exchangeSlot, swapTileId === tile.id && styles.exchangeSlotActive]}
                >
                  <Tile unit={tile.isBlank ? null : tile.token} points={points} blank={tile.isBlank} size={52} />
                </Pressable>
              );
            })}
          </View>
          <Text style={[typography.caption, styles.sheetNote]}>
            The tile goes back into the bag and you draw a new tile.{' '}
            {swapFree && freeTrialFor('SWAP_TILE')
              ? 'Uses your free try.'
              : `Costs ${boostCost('SWAP_TILE')} Ngoda.`}{' '}
            Your turn does not end.
          </Text>
        </Sheet>
      ) : null}

      {sheet === 'quick' && quickMove ? (
        <Sheet
          onClose={declineQuickWord}
          title="Quick Word"
          subtitle="A word you can play from your rack"
          footer={<Button label="Don't play" variant="ghost" onPress={declineQuickWord} />}
        >
          <View style={styles.glossTokens}>
            {(tokeniseWord(quickMove.mainWord) ?? [quickMove.mainWord]).map((unit, index) => (
              <Tile key={`${unit}-${index}`} unit={unit} points={TILESET.points[unit] ?? 0} size={40} />
            ))}
          </View>
          <Text style={styles.glossWord}>{quickMove.mainWord}</Text>
          <Text style={[typography.body, styles.glossText]}>
            {getGloss(quickMove.mainWord)?.definitionEnglish ?? 'No English meaning in this draft word list yet.'}
          </Text>
          <Text style={[typography.caption, styles.sheetNote]}>
            The green outline on the board shows where it fits. It scores {quickMove.score}{' '}
            {quickMove.score === 1 ? 'point' : 'points'}.{' '}
            {quickFree
              ? 'Quick Word used your free try when the word was shown.'
              : `Quick Word used ${boostCost('QUICK_WORD')} Ngoda when the word was shown.`}{' '}
            Press Play it to place the word. If you close it, it will not come back.
          </Text>
          <View style={styles.boostOfferActions}>
            <Button label="Play it" size="lg" onPress={() => void confirmQuickWord()} />
          </View>
        </Sheet>
      ) : null}

      {sheet === 'gloss' && gloss ? (
        <Sheet
          onClose={closeSheet}
          title="Word on the board"
          subtitle="Tap any committed tile to see the word it belongs to."
          footer={
            <View style={styles.sheetFooter}>
              <Button
                label="Open word detail"
                onPress={() => {
                  closeSheet();
                  router.push(`/word/${encodeURIComponent(gloss.word)}`);
                }}
              />
              <Button
                label="Add to vocabulary"
                variant="secondary"
                onPress={() => {
                  void addVocabularyWord(gloss.word)
                    .then(() => setNotice({ message: `${gloss.word} added to vocabulary.`, kind: 'success' }))
                    .catch(() => setNotice({ message: 'Could not add the word.', kind: 'error' }));
                }}
              />
              <Button label="Close" variant="ghost" onPress={closeSheet} />
            </View>
          }
        >
          <View style={styles.glossTokens}>
            {gloss.units.map((unit, index) => (
              <Tile
                key={`${unit}-${index}`}
                unit={unit}
                points={TILESET.points[unit] ?? 0}
                size={40}
                blank={false}
              />
            ))}
          </View>
          <Text style={styles.glossWord}>{gloss.word}</Text>
          {gloss.partOfSpeech ? <Text style={[typography.caption, styles.glossPos]}>{gloss.partOfSpeech}</Text> : null}
          <Text style={[typography.body, styles.glossText]}>
            {gloss.definitionEnglish ?? 'No English meaning in this draft word list yet.'}
          </Text>
          {gloss.exampleSentence ? (
            <Text style={[typography.small, styles.glossText]}>{gloss.exampleSentence}</Text>
          ) : null}
        </Sheet>
      ) : null}

      {guestWarning ? (
        <Sheet
          onClose={() => {
            setGuestWarning(false);
            void markGuestWarningSeen().catch(() => undefined);
          }}
          title="Playing as a guest"
          subtitle="Keep your online games"
          footer={
            <Button
              label="Got it"
              onPress={() => {
                setGuestWarning(false);
                void markGuestWarningSeen().catch(() => undefined);
              }}
            />
          }
        >
          <Text style={[typography.body, styles.sheetText]}>
            You play online as a guest. If you delete the app or lose this phone, your online games and progress are
            gone.
          </Text>
          <Text style={[typography.caption, styles.sheetNote]}>
            Add an email later to keep your games. Practice with Muku never needs an account.
          </Text>
        </Sheet>
      ) : null}

      {sheet === 'version' && versionWarning.length > 0 ? (
        <Sheet
          onClose={closeSheet}
          title="Saved game uses older versions"
          subtitle="You can keep playing this game."
          footer={<Button label="Continue game" onPress={closeSheet} />}
        >
          {versionWarning.map((warning) => (
            <Text key={warning} style={[typography.small, styles.sheetText]}>
              • {warning}
            </Text>
          ))}
          <Text style={[typography.small, styles.sheetNote]}>
            Tiles and words already on the board stay as they are. New plays use the current word list. If the
            tile set changed, start a new game instead.
          </Text>
        </Sheet>
      ) : null}

      {drag && draggedTile ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.dragGhost,
            {
              width: ghostSize,
              height: ghostSize,
              transform: [{ translateX: ghostPos.x }, { translateY: ghostPos.y }],
            },
          ]}
        >
          <View style={reduceMotion ? null : styles.dragGhostLift}>
            <Tile
              unit={draggedTile.isBlank ? null : draggedTile.token}
              points={draggedTile.isBlank || !draggedTile.token ? 0 : TILESET.points[draggedTile.token]}
              blank={draggedTile.isBlank}
              size={ghostSize}
              selected
            />
          </View>
        </Animated.View>
      ) : null}

      {notice ? (
        <Toast
          kind={notice.kind}
          message={notice.message}
          actionLabel={notice.actionLabel}
          onAction={notice.onAction}
          onDismiss={() => setNotice(null)}
          style={styles.notice}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.felt,
  },
  flightLayer: {
    zIndex: 300,
    overflow: 'visible',
  },
  flightTile: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  scoreBubble: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.surface,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
  },
  scoreBubbleText: {
    color: colors.white,
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
    textAlign: 'center',
  },
  wordCheckNote: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  loadingText: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
  },
  loadErrorButton: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xl,
  },
  matchHeader: {
    backgroundColor: colors.zambezi,
    paddingBottom: spacing.xs,
    position: 'relative',
  },
  headerRibbon: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  topCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.zambeziDeep,
    borderWidth: 2,
    borderColor: colors.inversePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  turnPill: {
    flex: 1,
    marginHorizontal: spacing.sm,
    minHeight: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.zambeziDeep,
    borderWidth: 1.5,
    borderColor: colors.marigold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  turnPillValid: {
    backgroundColor: colors.success,
    borderColor: colors.successDeep,
  },
  turnText: {
    color: colors.marigold,
    fontFamily: fonts.display,
    fontSize: 15,
    lineHeight: 19,
    letterSpacing: 0.3,
    paddingHorizontal: spacing.sm,
    textAlign: 'center',
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  scoreChip: {
    flex: 1,
  },
  compactScoreRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: 6,
  },
  compactChip: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    borderRadius: radii.button,
    borderWidth: 1.5,
    borderColor: colors.inversePrimary,
    backgroundColor: colors.zambeziDeep,
    paddingVertical: 5,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactChipActive: {
    backgroundColor: colors.marigoldSoft,
    borderColor: colors.marigold,
    borderWidth: 2,
  },
  compactName: {
    maxWidth: '100%',
    color: colors.zambeziSoft,
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 14,
  },
  compactNameActive: {
    color: colors.onMarigold,
  },
  compactScore: {
    color: colors.onZambezi,
    fontFamily: fonts.mono,
    fontSize: 20,
    lineHeight: 24,
  },
  compactScoreActive: {
    color: colors.onMarigold,
  },
  boardZone: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.page,
    marginHorizontal: 0,
    paddingTop: 2,
    paddingBottom: 2,
    overflow: 'hidden',
  },
  rackArea: {
    paddingHorizontal: 4,
    paddingTop: 2,
    paddingBottom: 2,
  },
  rackTray: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceHigh,
    borderRadius: radii.card,
    padding: 9,
    borderWidth: 2,
    borderColor: colors.border,
    ...shadows.card,
  },
  rackSlot: {
    marginHorizontal: 2,
    flex: 1,
    alignItems: 'center',
  },
  emptySlot: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.surfaceLow,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.zambezi,
    borderTopWidth: 2,
    borderTopColor: colors.zambeziDeep,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
  },
  barButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 4,
    borderBottomColor: '#BFAE94',
    alignItems: 'center',
    justifyContent: 'center',
  },
  barButtonCount: {
    backgroundColor: colors.zambeziDeep,
    borderColor: colors.inversePrimary,
    borderBottomWidth: 2,
  },
  barButtonDisabled: {
    opacity: 0.4,
  },
  barGap: {
    marginLeft: spacing.sm,
  },
  barStart: {
    marginLeft: spacing.xs,
  },
  barGlyph: {
    color: colors.ink,
    fontSize: 20,
    lineHeight: 24,
  },
  barCount: {
    color: colors.marigold,
    fontFamily: fonts.mono,
    fontSize: 13,
    lineHeight: 16,
  },
  passWrap: {
    flex: 1,
    marginHorizontal: spacing.sm,
  },
  passButton: {
    minHeight: 46,
    borderRadius: radii.pill,
    paddingVertical: 4,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.95 }],
  },
  notice: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: 128,
    zIndex: 80,
  },
  lastOption: {
    marginBottom: 0,
  },
  sheetFooter: {
    gap: spacing.sm,
  },
  sheetText: {
    color: colors.ink,
  },
  sheetNote: {
    marginTop: spacing.md,
  },
  exchangeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  exchangeSlot: {
    width: 62,
    alignItems: 'center',
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  checkActive: {
    backgroundColor: colors.zambezi,
    borderColor: colors.zambezi,
  },
  checkTick: {
    color: colors.white,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 15,
  },
  tilesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tileCountCell: {
    width: '22%',
    flexGrow: 1,
    minHeight: 56,
    borderRadius: radii.tile,
    backgroundColor: colors.tileFace,
    borderWidth: 2,
    borderColor: colors.tileBorder,
    borderBottomWidth: 4,
    borderBottomColor: colors.tileLip,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  tileCountUnit: {
    color: colors.tileInk,
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
  },
  tileCountValue: {
    color: colors.inkSoft,
    fontFamily: fonts.mono,
    fontSize: 12,
    lineHeight: 14,
    marginTop: 1,
  },
  blankPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  blankPreviewText: {
    marginLeft: spacing.md,
  },
  blankGroup: {
    marginBottom: spacing.md,
  },
  blankGroupLabel: {
    color: colors.zambezi,
    marginBottom: spacing.xs,
    letterSpacing: 0.6,
  },
  blankUnits: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  blankChip: {
    minWidth: 44,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: radii.tile,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blankChipActive: {
    backgroundColor: colors.zambezi,
    borderColor: colors.zambezi,
  },
  blankChipText: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 20,
  },
  blankChipTextActive: {
    color: colors.white,
  },
  zoomViewport: {
    flex: 1,
    alignSelf: 'stretch',
    position: 'relative',
  },
  fitChip: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    zIndex: 70,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fitChipText: {
    color: colors.zambezi,
    fontFamily: fonts.display,
    fontSize: 15,
    lineHeight: 19,
  },
  zoomVertical: {
    flex: 1,
  },
  zoomVerticalContent: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  zoomHorizontal: {
    width: '100%',
  },
  zoomHorizontalContent: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  offlineWrap: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.xs,
  },
  boardWrap: {
    alignSelf: 'center',
  },
  zoomBoardWrap: {
    alignSelf: 'flex-start',
    alignItems: 'center',
  },
  dragGhost: {
    position: 'absolute',
    width: GHOST_SIZE,
    height: GHOST_SIZE,
    zIndex: 220,
    pointerEvents: 'none',
  },
  dragGhostLift: {
    transform: [{ scale: 1.06 }],
  },
  glossTokens: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginBottom: spacing.sm,
  },
  glossWord: {
    color: colors.zambezi,
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
    marginBottom: 2,
  },
  glossPos: {
    fontStyle: 'italic',
    marginBottom: spacing.xs,
  },
  glossText: {
    marginTop: spacing.xs,
  },
  turnZone: {
    minHeight: 46,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
    justifyContent: 'center',
  },
  opponentRack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    minHeight: 42,
  },
  opponentLabel: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
  tileBacks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  tileBack: {
    width: 17,
    height: 24,
    borderRadius: 5,
    backgroundColor: colors.zambezi,
    borderWidth: 1.5,
    borderColor: colors.inversePrimary,
  },
  boostZone: {
    gap: 2,
  },
  spyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    justifyContent: 'center',
  },
  spyLabel: {
    fontFamily: fonts.body,
    color: colors.zambezi,
    fontSize: 12,
    lineHeight: 16,
  },
  boostRow: {
    flexDirection: 'row',
    gap: 4,
  },
  boostButton: {
    flex: 1,
    minHeight: 42,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderBottomWidth: 3,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    position: 'relative',
  },
  boostButtonFree: {
    backgroundColor: colors.marigoldSoft,
    borderColor: colors.marigold,
  },
  boostButtonEmpty: {
    opacity: 0.5,
  },
  boostCountBadge: {
    position: 'absolute',
    top: 1,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.marigold,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  boostCountBadgeEmpty: {
    backgroundColor: colors.border,
  },
  boostCountText: {
    fontFamily: fonts.mono,
    color: colors.onMarigold,
    fontSize: 11,
    lineHeight: 14,
  },
  boostOffRow: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boostOffText: {
    fontFamily: fonts.body,
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  boostCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 2,
    borderColor: colors.border,
  },
  boostCardTitle: {
    fontFamily: fonts.display,
    color: colors.zambezi,
    fontSize: 22,
    lineHeight: 26,
    marginBottom: spacing.xs,
  },
  ngodaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  ngodaText: {
    fontFamily: fonts.body,
    color: colors.zambeziDeep,
    fontSize: 14,
    lineHeight: 20,
  },
  boostCardText: {
    color: colors.inkSoft,
  },
  boostOfferActions: {
    gap: spacing.sm + 2,
  },
  exchangeSlotActive: {
    borderColor: colors.zambezi,
  },
});

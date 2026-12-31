import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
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
import { HandoffOverlay } from '@/components/game/HandoffOverlay';
import { PostPlayCard, type PostPlayData } from '@/components/game/PostPlayCard';
import { ALPHABET_GROUPS } from '@/constants/alphabet';
import { CURRENT_VERSIONS, getGloss, getLexicon, TILESET } from '@/engine/lexicon';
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
  checkResumeCompatibility,
  type GameState,
  type Move,
  type Player,
} from '../../../../packages/engine/src/index.ts';
import { cellKey } from '../../../../packages/core/src/board.ts';
import { computeScore } from '../../../../packages/core/src/score.ts';
import { validatePlacement } from '../../../../packages/core/src/validate.ts';
import { extractWords } from '../../../../packages/core/src/words.ts';
import { addPlayedWords, addVocabularyWord } from '@/lib/vocabulary';
import { recordFinishedGame } from '@/lib/stats';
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
  type LoadedOnlineGame,
  type OnlineFailure,
  type OnlineSubmitData,
} from '@/lib/online';
import { loadFlags, markGuestWarningSeen } from '@/lib/flags';
import { syncPushToken } from '@/lib/push';
import { colors, fonts, layout, radii, shadows, spacing, type as typography } from '@/theme/theme';

type SheetName =
  | 'pause'
  | 'exchangeMenu'
  | 'exchange'
  | 'passConfirm'
  | 'tiles'
  | 'abandonConfirm'
  | 'blank'
  | 'gloss'
  | 'placeAt'
  | 'version'
  | null;

interface Notice {
  message: string;
  kind: ToastKind;
  actionLabel?: string;
  onAction?: () => void;
}

interface DragState {
  tileId: string;
  x: number;
  y: number;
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

interface HandoffState {
  name: string;
  playerNumber: number;
  turnNumber: number;
}

const ALPHABET_UNITS = ALPHABET_GROUPS.flatMap((group) => group.units);
const RACK_SLOTS = 7;
const GHOST_SIZE = 44;
const ZOOM_MIN_SCALE = 1;
const ZOOM_MAX_SCALE = 2.4;
const ZOOM_DOUBLE_TAP_MS = 320;
const ZOOM_EMPTY_TAP_DELAY_MS = 280;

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
      return `'${word ?? ''}' isn't in our word list`;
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
    default:
      return 'That action is not possible now.';
  }
}

const BAR_ICONS: Record<string, string> = {
  '↺': 'replay',
  '⇄': 'swap_horiz',
  '⤨': 'open_in_full',
};

function BarIcon({
  glyph,
  count,
  label,
  onPress,
  disabled = false,
}: {
  glyph: string;
  count?: number;
  label: string;
  onPress: () => void;
  disabled?: boolean;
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

function CoordStepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const lower = label.toLowerCase();
  return (
    <View style={styles.stepperRow}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable
          onPress={() => onChange(Math.max(1, value - 1))}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${lower}`}
          style={({ pressed }) => [styles.stepperButton, pressed && styles.pressed]}
        >
          <Text style={styles.stepperButtonText}>−</Text>
        </Pressable>
        <Text style={styles.stepperValue} accessibilityLabel={`${label} ${value}`}>
          {value}
        </Text>
        <Pressable
          onPress={() => onChange(Math.min(15, value + 1))}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${lower}`}
          style={({ pressed }) => [styles.stepperButton, pressed && styles.pressed]}
        >
          <Text style={styles.stepperButtonText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** S-11 Game Board: local loop with tap placement, drag, zoom, bots, post-play, handoff and saving. */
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
  const boosts = false;
  const [mode, setMode] = useState<GameMode>('pass');
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [loading, setLoading] = useState(true);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [exchangeSelected, setExchangeSelected] = useState<string[]>([]);
  const [blankTarget, setBlankTarget] = useState<{ row: number; col: number } | null>(null);
  const [blankUnit, setBlankUnit] = useState('a');
  const [invalidCells, setInvalidCells] = useState<string[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [zoomFocus, setZoomFocus] = useState<{ row: number; col: number } | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [enterCells, setEnterCells] = useState<string[]>([]);
  const [enterRackIds, setEnterRackIds] = useState<string[]>([]);
  const [postPlay, setPostPlay] = useState<PostPlayData | null>(null);
  const [handoff, setHandoff] = useState<HandoffState | null>(null);
  const [botThinking, setBotThinking] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [gloss, setGloss] = useState<GlossInfo | null>(null);
  const [placeAt, setPlaceAt] = useState<{ row: number; col: number }>({ row: 8, col: 8 });
  const [versionWarning, setVersionWarning] = useState<string[]>([]);
  const [onlineBagCount, setOnlineBagCount] = useState(0);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [sendingOnline, setSendingOnline] = useState(false);
  const [pendingOnlineMove, setPendingOnlineMove] = useState<OnlinePendingMove | null>(null);
  const [onlineLoadError, setOnlineLoadError] = useState<string | null>(null);
  const [guestWarning, setGuestWarning] = useState(false);
  const pendingOnlineRef = useRef<OnlinePendingMove | null>(null);
  const sendingOnlineRef = useRef(false);
  const zoomHRef = useRef<ScrollViewInstance>(null);
  const zoomVRef = useRef<ScrollViewInstance>(null);
  const boardWrapRef = useRef<ComponentRef<typeof View>>(null);
  const zoomBoardWrapRef = useRef<ComponentRef<typeof View>>(null);
  const dragBoxRef = useRef<DragBox | null>(null);
  const dragPointRef = useRef<{ x: number; y: number } | null>(null);
  const zoomScrollRef = useRef({ x: 0, y: 0 });
  const zoomScaleRef = useRef(1);
  const pinchRef = useRef({ active: false, startDistance: 0, startScale: 1 });
  const lastZoomTapRef = useRef<{ key: string; time: number } | null>(null);
  const zoomTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastBotKeyRef = useRef<string | null>(null);
  const finishingRef = useRef(false);

  const ctx = useMemo(() => ({ lexicon: getLexicon(), tileSet: TILESET }), []);
  const trayWidth = Math.max(280, Math.min(layout.maxAppWidth - 28, window.width - 28));
  const tileSize = Math.floor((trayWidth - 18 - RACK_SLOTS * 4) / RACK_SLOTS);
  const boardMax = Math.max(250, Math.min(420, window.width - 28, window.height - 334));
  // Keep each zoomed cell at least 44 px: 44 * 15 + gaps/padding/border = 700.
  const zoomBaseWidth = Math.max(700, Math.round(boardMax * 2.2));
  const zoomWidth = Math.round(zoomBaseWidth * zoomScale);
  const zoomOffsetX = Math.max(0, Math.round((zoomWidth - window.width) / 2));
  const zoomOffsetY = Math.max(0, Math.round((zoomWidth - Math.max(200, window.height - 230)) / 2));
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
      const savedMode: GameMode = saved.mode ?? (saved.state.players.some((p) => p.isBot) ? 'bot' : 'pass');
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
        const viewHeight = Math.max(220, window.height - 230);
        const centerX = (zoomFocus.col - 0.5) * cell;
        const centerY = (zoomFocus.row - 0.5) * cell;
        offsetX = Math.max(0, Math.min(zoomWidth - window.width, Math.round(centerX - window.width / 2)));
        offsetY = Math.max(0, Math.min(Math.max(0, zoomWidth - viewHeight), Math.round(centerY - viewHeight / 2)));
      }
      zoomScrollRef.current = { x: offsetX, y: offsetY };
      zoomVRef.current?.scrollTo({ y: offsetY, animated: !reduceMotion });
      zoomHRef.current?.scrollTo({ x: offsetX, animated: !reduceMotion });
    }, 80);
    return () => clearTimeout(timer);
  }, [zoomed, zoomFocus, zoomOffsetX, zoomOffsetY, zoomWidth, window.width, window.height, reduceMotion]);

  const boardTiles = useMemo(() => {
    const tiles: Record<string, BoardTileView> = {};
    if (!game) return tiles;
    const invalid = new Set(invalidCells);
    for (const tile of game.board) {
      const key = cellKey(tile.row, tile.col);
      tiles[key] = {
        unit: tile.token,
        points: tile.isBlank ? 0 : TILESET.points[tile.token],
        blank: tile.isBlank,
        invalid: invalid.has(key),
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
      };
    }
    return tiles;
  }, [game, invalidCells]);

  // Preview points without the word list check, so the setting never reveals validity.
  const previewPoints = useMemo(() => {
    if (!game || game.pending.length === 0) return null;
    try {
      const words = extractWords(game.pending, game.board);
      return computeScore(words, game.pending, TILESET);
    } catch {
      // Tiles are not in one line yet. Show a rough tile value, not a validity hint.
      let total = 0;
      for (const tile of game.pending) {
        total += tile.isBlank ? 0 : (TILESET.points[tile.token] ?? 0);
      }
      if (game.pending.length === 7) total += 50;
      return total;
    }
  }, [game]);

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

  function needsHandoff(state: GameState): boolean {
    if (isOnlineGame) return false;
    const next = state.players[state.currentPlayerIndex];
    if (!next || next.isBot) return false;
    const humans = state.players.filter((item) => !item.isBot).length;
    return state.players.some((item) => item.isBot) ? humans > 1 : true;
  }

  function finishAndShowResults(state: GameState, boostsOn: boolean): void {
    if (finishingRef.current) return;
    finishingRef.current = true;
    void (async () => {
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

  function acceptState(next: GameState): void {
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
      setPostPlay({
        playerName: 'You',
        isBot: false,
        words: data.move.words,
        score: data.move.score,
        bingo: data.move.placed.length === 7 || data.move.bingo,
        finished: false,
      });
    } else if (requestType === 'exchange') {
      sfx('success');
      const count = data.move && data.move.type === 'EXCHANGE' ? data.move.count : 0;
      setNotice({ message: `You exchanged ${count} ${count === 1 ? 'tile' : 'tiles'}.`, kind: 'success' });
    } else {
      sfx('success');
      const nextPlayer = nextState.players[nextState.currentPlayerIndex];
      setNotice({ message: `You passed. ${nextPlayer.name}'s turn.`, kind: 'info' });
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

  function closeSheet(): void {
    setSheet(null);
    setBlankTarget(null);
    setExchangeSelected([]);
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
    if (!game) return false;
    if (isOnlineGame) {
      if (game.status === 'FINISHED') {
        setNotice({ message: 'This game has ended.', kind: 'info' });
        return false;
      }
      const current = game.players[game.currentPlayerIndex];
      if (!myUserId || !current || current.id !== myUserId) {
        setNotice({ message: 'Wait for the other player to move.', kind: 'info' });
        return false;
      }
      if (sendingOnline || pendingOnlineMove) {
        setNotice({ message: sendingOnline ? 'Sending your move…' : onlineErrorCopy('NETWORK'), kind: 'info' });
        return false;
      }
      return true;
    }
    if (game.players[game.currentPlayerIndex]?.isBot) {
      setNotice({ message: 'Wait for the bot to play.', kind: 'info' });
      return false;
    }
    return true;
  }

  function handleCellPress(row: number, col: number): void {
    if (!game || !player) return;
    if (zoomed) {
      const tapKey = `${row},${col}`;
      const now = Date.now();
      const last = lastZoomTapRef.current;
      if (last && last.key === tapKey && now - last.time <= ZOOM_DOUBLE_TAP_MS) {
        fitZoom();
        return;
      }
      lastZoomTapRef.current = { key: tapKey, time: now };
    }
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
    if (!zoomed) {
      openZoomAt(row, col);
      if (selectedTileId) {
        setNotice({ message: 'Tap the square again to place your tile.', kind: 'info' });
      }
      return;
    }
    if (!selectedTileId) {
      clearZoomTapTimer();
      zoomTapTimerRef.current = setTimeout(() => {
        zoomTapTimerRef.current = null;
        setNotice({ message: 'Tap a tile from your rack first.', kind: 'info' });
      }, ZOOM_EMPTY_TAP_DELAY_MS);
      return;
    }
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
      if (zoomed) setZoomFocus({ row, col });
      sfx('place');
    } else {
      sfx('error');
      setNotice({ message: engineErrorCopy(result.error), kind: 'error' });
    }
  }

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
    setNotice({ message: 'Tiles returned to your rack.', kind: 'info' });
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

  function openPlaceAt(): void {
    if (!game || !player) return;
    if (!guardHumanTurn()) return;
    const start = pendingFocus() ?? zoomFocus ?? { row: 8, col: 8 };
    setPlaceAt({ row: start.row, col: start.col });
    setSheet('placeAt');
  }

  function pendingFocus(): { row: number; col: number } | null {
    if (!game || game.pending.length === 0) return null;
    const first = game.pending[0];
    return { row: first.row, col: first.col };
  }

  function handlePlaceAt(): void {
    if (!game || !player) return;
    if (!guardHumanTurn()) return;
    if (!selectedTileId) {
      setNotice({ message: 'Select a rack tile first.', kind: 'info' });
      return;
    }
    const tile = player.rack.find((item) => item.id === selectedTileId);
    if (!tile) {
      setSelectedTileId(null);
      return;
    }
    const occupied =
      game.board.some((item) => item.row === placeAt.row && item.col === placeAt.col) ||
      game.pending.some((item) => item.row === placeAt.row && item.col === placeAt.col);
    if (occupied) {
      sfx('error');
      setNotice({ message: 'That square already has a tile.', kind: 'error' });
      return;
    }
    if (tile.isBlank) {
      setBlankTarget({ row: placeAt.row, col: placeAt.col });
      setBlankUnit('a');
      setSheet('blank');
      return;
    }
    const result = applyAction(
      game,
      { type: 'PLACE_TILE', tileId: tile.id, row: placeAt.row, col: placeAt.col },
      ctx,
    );
    if (!result.ok) {
      sfx('error');
      setNotice({ message: engineErrorCopy(result.error), kind: 'error' });
      return;
    }
    markEnterCells([{ row: placeAt.row, col: placeAt.col }]);
    acceptState(result.state);
    setSelectedTileId(null);
    setInvalidCells([]);
    setSheet(null);
    if (zoomed) setZoomFocus({ row: placeAt.row, col: placeAt.col });
    sfx('place');
  }

  function handleSubmit(): void {
    if (!game || !player) return;
    if (!guardHumanTurn()) return;
    if (game.pending.length === 0) {
      setSheet('exchangeMenu');
      return;
    }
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
    const tileCount = game.pending.length;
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
      if (move && move.type === 'PLAY') {
        setPostPlay({
          playerName: player.name,
          isBot: false,
          words: move.words,
          score: move.score,
          bingo: tileCount === 7 || move.bingo,
          finished: false,
        });
      }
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
    const count = exchangeSelected.length;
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
    if (result.state.status !== 'FINISHED') {
      setNotice({ message: `${player.name} exchanged ${count} ${count === 1 ? 'tile' : 'tiles'}.`, kind: 'success' });
      queueHandoff(result.state);
    }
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
    const nextPlayer = game.players[(game.currentPlayerIndex + 1) % game.players.length];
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
    if (result.state.status !== 'FINISHED') {
      setNotice({ message: `${player.name} passed. ${nextPlayer.name}'s turn.`, kind: 'info' });
      queueHandoff(result.state);
    }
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
    if (zoomed && blankTarget) setZoomFocus({ row: blankTarget.row, col: blankTarget.col });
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

  function queueHandoff(state: GameState): void {
    if (settings.quickPass) return;
    if (state.status !== 'IN_PROGRESS' || !needsHandoff(state)) return;
    const next = state.players[state.currentPlayerIndex];
    if (!next) return;
    setHandoff({ name: next.name, playerNumber: state.currentPlayerIndex + 1, turnNumber: state.turnNumber });
  }

  function continueAfterPostPlay(): void {
    setPostPlay(null);
    if (!game || game.status !== 'IN_PROGRESS') return;
    queueHandoff(game);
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
        finishAndShowResults(next, boosts);
        return;
      }
      if (move && move.type === 'PLAY') {
        markEnterCells(move.placed);
        rememberNewRackTiles(state, next);
        acceptState(next);
        const nextActive = next.players[next.currentPlayerIndex];
        if (!nextActive?.isBot) {
          setPostPlay({
            playerName: botPlayer.name,
            isBot: true,
            words: move.words,
            score: move.score,
            bingo: move.placed.length === 7 || move.bingo,
            finished: false,
          });
        }
        sfx('place');
      } else {
        if (move && move.type === 'EXCHANGE') rememberNewRackTiles(state, next);
        acceptState(next);
        if (move && move.type === 'EXCHANGE') {
          setNotice({
            message: `${botPlayer.name} exchanged ${move.count} ${move.count === 1 ? 'tile' : 'tiles'}.`,
            kind: 'info',
          });
        } else {
          setNotice({ message: `${botPlayer.name} passed.`, kind: 'info' });
        }
        queueHandoff(next);
      }
    } catch {
      setBotThinking(false);
      const passed = applyAction(state, { type: 'PASS' }, ctx);
      if (passed.ok) {
        setNotice({ message: `${botPlayer.name} could not move and passed.`, kind: 'info' });
        acceptState(passed.state);
      }
    }
  }

  const botKey =
    game &&
    player?.isBot &&
    game.status === 'IN_PROGRESS' &&
    !postPlay &&
    !handoff &&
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

  useEffect(() => {
    if (!postPlay || !settings.quickPass) return;
    const timer = setTimeout(() => continueAfterPostPlay(), 3000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postPlay, settings.quickPass]);

  useEffect(() => {
    if (!handoff || !settings.quickPass) return;
    const timer = setTimeout(() => setHandoff(null), 3000);
    return () => clearTimeout(timer);
  }, [handoff, settings.quickPass]);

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
        setNotice({ message: 'Your turn.', kind: 'info' });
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
  }

  function cellAtPoint(x: number, y: number): { row: number; col: number } | null {
    const box = dragBoxRef.current;
    if (!box) return null;
    const offsetX = box.x - (zoomScrollRef.current.x - box.scrollX);
    const offsetY = box.y - (zoomScrollRef.current.y - box.scrollY);
    const cell = box.size / 15;
    const col = Math.floor((x - offsetX) / cell) + 1;
    const row = Math.floor((y - offsetY) / cell) + 1;
    if (row < 1 || row > 15 || col < 1 || col > 15) return null;
    return { row, col };
  }

  function handleDragStart(tileId: string, x: number, y: number): void {
    if (!game || postPlay || handoff || sheet || !guardHumanTurn()) return;
    measureDragBox();
    dragPointRef.current = { x, y };
    setSelectedTileId(tileId);
    setDrag({ tileId, x, y, target: null });
    sfx('pickup');
  }

  function handleDragMove(tileId: string, x: number, y: number): void {
    dragPointRef.current = { x, y };
    const target = cellAtPoint(x, y);
    setDrag((previous) => {
      if (!previous || previous.tileId !== tileId) return previous;
      if (
        previous.x === x &&
        previous.y === y &&
        previous.target?.row === target?.row &&
        previous.target?.col === target?.col
      ) {
        return previous;
      }
      return { ...previous, x, y, target };
    });
  }

  function handleDragCancel(): void {
    dragPointRef.current = null;
    dragBoxRef.current = null;
    setDrag(null);
  }

  function handleDragEnd(tileId: string, x: number, y: number): void {
    const target = cellAtPoint(x, y);
    dragPointRef.current = null;
    dragBoxRef.current = null;
    setDrag(null);
    if (!game || postPlay || handoff) return;
    if (!guardHumanTurn()) return;
    if (!target) {
      setNotice({ message: 'Drop the tile on a square.', kind: 'info' });
      return;
    }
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
      if (zoomed) setZoomFocus({ row: target.row, col: target.col });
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
      setDrag((previous) =>
        previous && (previous.target?.row !== target?.row || previous.target?.col !== target?.col)
          ? { ...previous, target }
          : previous,
      );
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
  const selectedTile = rackTiles.find((tile) => tile.id === selectedTileId) ?? null;
  const pendingCount = game.pending.length;
  const nextPlayer = game.players[(game.currentPlayerIndex + 1) % game.players.length];
  const isMyOnlineTurn = isOnlineGame && Boolean(myUserId && player.id === myUserId);
  const isHumanTurn =
    game.status === 'IN_PROGRESS' &&
    (isOnlineGame ? isMyOnlineTurn : !player.isBot) &&
    !sendingOnline &&
    !pendingOnlineMove;
  const submitLabel =
    pendingCount === 0
      ? 'Pass ▾'
      : settings.scorePreview && previewPoints !== null
        ? `Submit · ${previewPoints}`
        : 'Submit';
  const rackHint = isOnlineGame && pendingOnlineMove
    ? 'Your move is kept. It will be sent when you are back online.'
    : isOnlineGame && !isMyOnlineTurn
      ? `Waiting for ${player.name} to move…`
      : player.isBot
        ? `${player.name} is thinking…`
        : selectedTile && selectedTile.isBlank
      ? 'Tap a square, then choose the blank unit.'
      : selectedTile
        ? 'Tap a square on the board to place it, or drag the tile.'
        : pendingCount > 0
          ? 'Tap a placed tile to pick it up, or recall all.'
          : 'Tap a tile, then tap a square.';

  let scorelessHint: string | null = null;
  if (game.consecutiveScorelessTurns >= 3) {
    const remaining = Math.max(0, 6 - (game.consecutiveScorelessTurns + 1));
    scorelessHint =
      remaining === 0
        ? 'This turn would be the sixth scoreless turn and end the game.'
        : `${remaining} more scoreless ${remaining === 1 ? 'turn ends' : 'turns end'} the game.`;
  }

  const unseenUnits = ALPHABET_UNITS.filter((unit) => (bagCounts.counts[unit] ?? 0) > 0);
  const draggedTile = drag ? player.rack.find((tile) => tile.id === drag.tileId) ?? null : null;
  const postNextLabel = player
    ? player.isBot
      ? `Watch ${player.name}`
      : needsHandoff(game)
        ? `Pass to ${player.name}`
        : 'Continue'
    : 'Continue';
  const dragEnabled = isHumanTurn && !postPlay && !handoff && !sheet && !botThinking;
  const placePreviewOccupied =
    game.board.some((tile) => tile.row === placeAt.row && tile.col === placeAt.col) ||
    game.pending.some((tile) => tile.row === placeAt.row && tile.col === placeAt.col);

  const renderRack = () => (
    <View style={styles.rackTray}>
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

      <View style={[styles.matchHeader, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => setSheet('pause')}
            accessibilityRole="button"
            accessibilityLabel="Open game menu"
            hitSlop={8}
            style={({ pressed }) => [styles.topCircle, pressed && styles.pressed]}
          >
            <Icon name="arrow_back_ios_new" size={17} color={colors.onZambezi} />
          </Pressable>
          <View style={styles.turnPill}>
            <Text style={styles.turnText} numberOfLines={1}>
              {player.isBot
                ? `${player.name} is thinking…`
                : isOnlineGame
                  ? isMyOnlineTurn
                    ? 'Your turn'
                    : `${player.name}'s turn`
                  : turnLabel(player.name)}
            </Text>
          </View>
          <Pressable
            onPress={() => setSheet('pause')}
            accessibilityRole="button"
            accessibilityLabel="Pause menu"
            hitSlop={8}
            style={({ pressed }) => [styles.topCircle, pressed && styles.pressed]}
          >
            <Icon name="pause" size={20} color={colors.onZambezi} />
          </Pressable>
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

      <View style={styles.boardZone}>
        <View ref={boardWrapRef} style={styles.boardWrap} collapsable={false}>
          <Board
            tiles={boardTiles}
            maxWidth={boardMax}
            onCellPress={handleCellPress}
            onCellLongPress={handleCellLongPress}
            dragTarget={drag?.target ?? null}
            enterCells={enterCells}
            reduceMotion={reduceMotion}
          />
        </View>
      </View>

      <View style={styles.rackArea}>
        <View style={styles.rackHintRow}>
          <Text style={styles.rackHint} numberOfLines={2}>
            {rackHint}
            {botThinking && player.isBot ? ' Bot is choosing a move…' : ''}
          </Text>
          <View style={styles.hintLinks}>
            <Pressable
              onPress={openPlaceAt}
              accessibilityRole="button"
              accessibilityLabel="Place selected tile at a row and column"
              hitSlop={6}
              style={({ pressed }) => [styles.zoomLink, pressed && styles.pressed]}
            >
              <Text style={styles.zoomLinkText}>Place at…</Text>
            </Pressable>
            <Pressable
              onPress={() => openZoomAt(zoomFocus?.row ?? 8, zoomFocus?.col ?? 8)}
              accessibilityRole="button"
              accessibilityLabel="Zoom board two times"
              hitSlop={6}
              style={({ pressed }) => [styles.zoomLink, pressed && styles.pressed]}
            >
              <Text style={styles.zoomLinkText}>Zoom 2×</Text>
            </Pressable>
          </View>
        </View>
        {renderRack()}
      </View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        <BarIcon glyph="↺" label="Recall tiles" onPress={handleRecall} />
        <BarIcon glyph="⇄" label="Exchange tiles" onPress={openExchange} disabled={pendingCount > 0 || !isHumanTurn} />
        <View style={styles.passWrap}>
          <Button
            label={submitLabel}
            variant="primary"
            size="md"
            accessibilityLabel={
              pendingCount > 0
                ? settings.scorePreview && previewPoints !== null
                  ? `Submit word, preview ${previewPoints} points`
                  : 'Submit word'
                : 'Exchange tiles or pass turn'
            }
            onPress={handleSubmit}
            style={styles.passButton}
          />
        </View>
        <BarIcon glyph="⤨" label="Shuffle rack" onPress={handleShuffle} />
        <BarIcon glyph="" count={bagCount} label="Tiles remaining" onPress={() => setSheet('tiles')} />
      </View>

      {sheet === 'pause' ? (
        <Sheet
          onClose={closeSheet}
          title="Paused"
          subtitle={`${mode === 'bot' ? 'vs Muku' : mode === 'online' ? 'Online game' : 'Pass & Play'} · Turn ${game.turnNumber} · ${game.players.length} players`}
        >
          <OptionButton icon="▶" label="Resume" detail={turnLabel(player.name)} onPress={closeSheet} />
          <OptionButton
            icon="◎"
            label="Tiles Remaining"
            detail={`${bagCount} tiles in the bag`}
            onPress={() => setSheet('tiles')}
          />
          <OptionButton
            icon="#"
            label="Place at…"
            detail={
              player.isBot
                ? 'Wait for the bot'
                : selectedTileId
                  ? `Row ${placeAt.row}, column ${placeAt.col}`
                  : 'Select a rack tile first'
            }
            disabled={player.isBot}
            onPress={openPlaceAt}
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

      {sheet === 'exchangeMenu' ? (
        <Sheet
          onClose={closeSheet}
          title="Exchange or Pass"
          subtitle={`Bag: ${bagCount} tiles · ${player.name}`}
          footer={<Button label="Cancel" variant="ghost" onPress={closeSheet} />}
        >
          <OptionButton
            icon="⇄"
            label="Exchange tiles"
            detail={`Swap tiles with the ${bagCount} tiles in the bag`}
            onPress={openExchange}
          />
          <OptionButton
            icon="→"
            label="Pass turn"
            detail="Score no points and hand over the turn"
            onPress={openPassConfirm}
            style={scorelessHint ? undefined : styles.lastOption}
          />
          {scorelessHint ? <Text style={[typography.caption, styles.sheetNote]}>{scorelessHint}</Text> : null}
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

      {sheet === 'placeAt' ? (
        <Sheet
          onClose={closeSheet}
          title="Place at…"
          subtitle={
            selectedTile
              ? `Selected tile: ${selectedTile.isBlank ? 'Blank' : selectedTile.token}. Choose a square.`
              : 'Select a rack tile first, then choose a square.'
          }
          footer={
            <View style={styles.sheetFooter}>
              <Button
                label={
                  selectedTile?.isBlank
                    ? `Choose blank unit at row ${placeAt.row}, column ${placeAt.col}`
                    : `Place at row ${placeAt.row}, column ${placeAt.col}`
                }
                disabled={!selectedTile || placePreviewOccupied || player.isBot}
                onPress={handlePlaceAt}
              />
              <Button label="Close" variant="ghost" onPress={closeSheet} />
            </View>
          }
        >
          <View style={styles.placePreview}>
            <Text style={styles.placePreviewText}>
              Cell {placeAt.row}, {placeAt.col}
            </Text>
            <Text style={[typography.caption, styles.placeAtNote]}>
              {placePreviewOccupied
                ? 'That square already has a tile.'
                : 'Use the minus and plus buttons to set the row and column.'}
            </Text>
          </View>
          <CoordStepper label="Row" value={placeAt.row} onChange={(row) => setPlaceAt((prev) => ({ ...prev, row }))} />
          <CoordStepper label="Column" value={placeAt.col} onChange={(col) => setPlaceAt((prev) => ({ ...prev, col }))} />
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
            Add an email later to keep your games. Local Pass &amp; Play and Practice with Muku never need an account.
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

      {zoomed ? (
        <View style={styles.zoomOverlay}>
          <FeltBackground />
          <View style={[styles.zoomHeader, { paddingTop: insets.top + spacing.xs }]}>
            <View style={styles.zoomHeaderText}>
              <Text style={styles.zoomTitle}>Board</Text>
              <Text style={styles.zoomSubtitle} numberOfLines={1}>
                {player.isBot ? `${player.name} is thinking…` : turnLabel(player.name)} · Pinch to zoom · Double-tap to fit
              </Text>
            </View>
            <Pressable
              onPress={fitZoom}
              accessibilityRole="button"
              accessibilityLabel="Fit board to screen"
              hitSlop={8}
              style={({ pressed }) => [styles.fitButton, pressed && styles.pressed]}
            >
              <Text style={styles.fitText}>Fit</Text>
            </Pressable>
            <ChevronRibbon style={styles.zoomRibbon} height={10} opacity={0.34} />
          </View>
          <View
            style={styles.zoomViewport}
            testID="zoom-viewport"
            accessibilityLabel="Zoomed board. Pinch to zoom. Double-tap to fit."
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
                  />
                </View>
              </ScrollView>
            </ScrollView>
          </View>
          <View style={[styles.zoomRack, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
            <View style={styles.zoomRackHintRow}>
              <Text style={styles.rackHint} numberOfLines={1}>
                {rackHint}
              </Text>
            </View>
            {renderRack()}
          </View>
        </View>
      ) : null}

      {drag && draggedTile ? (
        <View
          pointerEvents="none"
          style={[
            styles.dragGhost,
            reduceMotion ? null : styles.dragGhostLift,
            {
              left: Math.max(4, Math.min(window.width - GHOST_SIZE - 4, drag.x - GHOST_SIZE / 2)),
              top: Math.max(4, drag.y - 48 - GHOST_SIZE / 2),
            },
          ]}
        >
          <Tile
            unit={draggedTile.isBlank ? null : draggedTile.token}
            points={draggedTile.isBlank || !draggedTile.token ? 0 : TILESET.points[draggedTile.token]}
            blank={draggedTile.isBlank}
            size={GHOST_SIZE}
            selected
          />
        </View>
      ) : null}

      {postPlay ? (
        <PostPlayCard
          play={postPlay}
          nextLabel={postNextLabel}
          onNext={continueAfterPostPlay}
          onAddWord={(word) => {
            void addVocabularyWord(word).catch(() => undefined);
          }}
        />
      ) : null}

      {handoff && !postPlay ? (
        <HandoffOverlay
          name={handoff.name}
          playerNumber={handoff.playerNumber}
          turnNumber={handoff.turnNumber}
          reduceMotion={reduceMotion}
          onReady={() => {
            setHandoff(null);
            sfx('pickup');
          }}
        />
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
  backGlyph: {
    color: colors.white,
    fontSize: 28,
    lineHeight: 30,
    fontWeight: '700',
    marginTop: -2,
  },
  pauseGlyph: {
    color: colors.white,
    fontSize: 15,
    lineHeight: 19,
  },
  turnPill: {
    flex: 1,
    marginHorizontal: spacing.md,
    minHeight: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.zambeziDeep,
    borderWidth: 1.5,
    borderColor: colors.marigold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    maxWidth: 240,
    alignSelf: 'center',
  },
  turnText: {
    color: colors.marigold,
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: 0.4,
    paddingHorizontal: spacing.sm,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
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
    marginHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    overflow: 'hidden',
  },
  rackArea: {
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  rackHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    paddingBottom: 4,
  },
  rackHint: {
    flex: 1,
    color: colors.inkSoft,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
  },
  zoomLink: {
    marginLeft: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
  },
  zoomLinkText: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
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
  zoomOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 60,
    backgroundColor: colors.page,
  },
  zoomHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.zambezi,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg + 4,
    position: 'relative',
  },
  zoomRibbon: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  zoomHeaderText: {
    flex: 1,
    minWidth: 0,
    paddingRight: spacing.sm,
  },
  zoomTitle: {
    color: colors.onZambezi,
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
  },
  zoomSubtitle: {
    color: colors.zambeziSoft,
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  fitButton: {
    flexShrink: 0,
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fitText: {
    color: colors.zambezi,
    fontFamily: fonts.display,
    fontSize: 16,
    lineHeight: 20,
  },
  zoomViewport: {
    flex: 1,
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
  zoomRack: {
    paddingHorizontal: 10,
    paddingTop: spacing.xs,
    backgroundColor: colors.page,
    borderTopWidth: 2,
    borderTopColor: colors.border,
  },
  zoomRackHintRow: {
    paddingHorizontal: spacing.xs,
    paddingBottom: 4,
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
  hintLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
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
  placePreview: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  placePreviewText: {
    color: colors.zambezi,
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 24,
  },
  placeAtNote: {
    marginTop: 2,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  stepperLabel: {
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepperButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.zambeziSoft,
    borderWidth: 2,
    borderColor: colors.border,
  },
  stepperButtonText: {
    color: colors.zambeziDeep,
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
  },
  stepperValue: {
    minWidth: 34,
    textAlign: 'center',
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 18,
    lineHeight: 22,
  },
});

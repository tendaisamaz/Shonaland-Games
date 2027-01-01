import { useRef } from 'react';
import { PanResponder, View } from 'react-native';
import { PopIn, Tile } from '@/components/ui';

export interface DraggableRackTileProps {
  tileId: string;
  unit: string | null;
  points: number;
  blank: boolean;
  size: number;
  selected: boolean;
  testID?: string;
  accessibilityLabel?: string;
  dragEnabled: boolean;
  /** Hide the tile in its slot while it is being dragged, so only the ghost shows. */
  hidden?: boolean;
  /** Play the rack refill entrance animation for a newly drawn tile. */
  animateIn?: boolean;
  reduceMotion?: boolean;
  onPress: () => void;
  onDragStart: (tileId: string, x: number, y: number) => void;
  onDragMove: (tileId: string, x: number, y: number) => void;
  onDragEnd: (tileId: string, x: number, y: number) => void;
  onDragCancel: () => void;
}

/**
 * Rack tile that supports tap selection and drag-to-board. A drag starts only
 * after the finger moves more than 6 px, so normal taps still select the tile.
 */
export function DraggableRackTile(props: DraggableRackTileProps) {
  const latest = useRef(props);
  latest.current = props;
  const lastPoint = useRef({ x: 0, y: 0 });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_event, gesture) =>
        latest.current.dragEnabled && (Math.abs(gesture.dx) > 6 || Math.abs(gesture.dy) > 6),
      onPanResponderGrant: (_event, gesture) => {
        lastPoint.current = { x: gesture.x0, y: gesture.y0 };
        latest.current.onDragStart(latest.current.tileId, gesture.x0, gesture.y0);
      },
      onPanResponderMove: (_event, gesture) => {
        lastPoint.current = { x: gesture.moveX, y: gesture.moveY };
        latest.current.onDragMove(latest.current.tileId, gesture.moveX, gesture.moveY);
      },
      onPanResponderRelease: (_event, gesture) => {
        const point = lastPoint.current.x || lastPoint.current.y ? lastPoint.current : { x: gesture.moveX, y: gesture.moveY };
        latest.current.onDragEnd(latest.current.tileId, point.x, point.y);
      },
      onPanResponderTerminate: () => {
        latest.current.onDragCancel();
      },
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  const tile = (
    <PopIn animate={Boolean(props.animateIn)} reduceMotion={props.reduceMotion} kind="refill">
      <Tile
        testID={props.testID}
        unit={props.unit}
        points={props.points}
        blank={props.blank}
        size={props.size}
        selected={props.selected}
        onPress={props.onPress}
        accessibilityLabel={props.accessibilityLabel}
      />
    </PopIn>
  );

  if (!props.dragEnabled) return tile;

  return (
    <View
      style={{ width: props.size, height: props.size, opacity: props.hidden ? 0 : 1 }}
      {...panResponder.panHandlers}
    >
      {tile}
    </View>
  );
}

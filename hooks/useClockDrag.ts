import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { PanResponder, View } from 'react-native';
import { draggedClockValue } from '@/context/todo-picker';

type Mode = 'hour' | 'minute';
type Drag = {
  mode: Mode; point: { x: number; y: number }; released: boolean;
  frame?: { x: number; y: number; size: number };
};

/** Capture the whole face, including numbers, so a finger can rotate the hand without scrolling. */
export function useClockDrag(options: {
  mode: Mode; disabled?: boolean;
  onHour: (hour: number) => void; onMinute: (minute: number) => void; onHourEnd: () => void;
}) {
  const faceRef = useRef<ComponentRef<typeof View>>(null);
  const current = useRef(options);
  current.current = options;
  const drag = useRef<Drag | null>(null);

  useEffect(() => () => { drag.current = null; }, []);
  const responder = useMemo(() => {
    const update = (session: Drag) => {
      if (drag.current !== session || !session.frame || current.current.disabled) return;
      const value = draggedClockValue(session.point.x, session.point.y, session.frame, session.mode);
      if (value !== null) {
        if (session.mode === 'hour') current.current.onHour(value);
        else current.current.onMinute(value);
      }
      if (session.released) {
        drag.current = null;
        if (value !== null && session.mode === 'hour') current.current.onHourEnd();
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !current.current.disabled,
      onStartShouldSetPanResponderCapture: () => !current.current.disabled,
      onMoveShouldSetPanResponderCapture: () => !current.current.disabled,
      onPanResponderGrant: (event) => {
        event.preventDefault();
        const session: Drag = {
          mode: current.current.mode, released: false,
          point: { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY },
        };
        drag.current = session;
        // Do not use locationX/Y: when touching a number they can be relative to that child.
        faceRef.current?.measure((_x, _y, width, height, pageX, pageY) => {
          if (drag.current !== session || width <= 0 || height <= 0) return;
          session.frame = { x: pageX, y: pageY, size: Math.min(width, height) };
          update(session);
        });
      },
      onPanResponderMove: (event) => {
        const session = drag.current;
        if (!session) return;
        session.point = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
        update(session);
      },
      onPanResponderRelease: (event) => {
        const session = drag.current;
        if (!session) return;
        session.point = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
        session.released = true;
        update(session);
      },
      onPanResponderTerminate: () => { drag.current = null; },
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
    });
  }, []);

  return { faceRef, panHandlers: responder.panHandlers };
}

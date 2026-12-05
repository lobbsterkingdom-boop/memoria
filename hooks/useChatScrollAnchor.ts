import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { FlatList } from 'react-native';
import type { ChatMessage } from '@/context/MemoriaContext';

export const CHAT_CONTENT_PADDING = 12;
export const CHAT_MESSAGE_MARGIN = 6;

// In an inverted list, offset 0 shows the END of the newest message.
// Move back by its overflow to show its beginning instead. Keep a little
// space above the text and include the row's margins in the measurement.
export function replyStartOffset(messageHeight: number, viewportHeight: number) {
  return Math.max(0, messageHeight + CHAT_MESSAGE_MARGIN * 2 + CHAT_CONTENT_PADDING * 2 - viewportHeight);
}

export function useChatScrollAnchor(latest: ChatMessage | undefined) {
  const list = useRef<FlatList<ChatMessage>>(null);
  const viewportHeight = useRef(0);
  const contentHeight = useRef(0);
  const measured = useRef<{ id: string; height: number } | null>(null);
  const pending = useRef<{ id: string; role: ChatMessage['role'] } | null>(null);
  const frame = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);

  const cancelFrame = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  const schedule = useCallback(() => {
    cancelFrame();
    if (!pending.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const target = pending.current;
      if (!target || !list.current || viewportHeight.current <= 0) return;
      if (target.role === 'assistant' && measured.current?.id !== target.id) return;
      const offset = target.role === 'assistant'
        ? replyStartOffset(measured.current!.height, viewportHeight.current)
        : 0;
      list.current.scrollToOffset({ offset, animated: false });
      pending.current = null;
    });
  }, [cancelFrame]);

  useLayoutEffect(() => {
    pending.current = latest ? { id: latest.id, role: latest.role } : null;
    schedule();
  }, [latest?.id, latest?.role, schedule]);

  useEffect(() => cancelFrame, [cancelFrame]);

  return {
    list,
    onViewportLayout: (height: number) => {
      viewportHeight.current = height;
      schedule();
    },
    onMessageLayout: (id: string, height: number) => {
      if (id !== pending.current?.id) return;
      measured.current = { id, height };
      schedule();
    },
    onContentSizeChange: (_width = 0, height = contentHeight.current) => {
      contentHeight.current = height;
      schedule();
    },
    scrollToBeginning: (animated: boolean) => {
      pending.current = null;
      cancelFrame();
      // The chronological beginning is the visual top, which is the maximum
      // offset of this inverted list (not offset 0 / the newest message).
      list.current?.scrollToOffset({
        offset: Math.max(0, contentHeight.current - viewportHeight.current),
        animated,
      });
    },
    onScrollBeginDrag: () => {
      // Once the user starts reading/scrolling, don't pull them back on
      // subsequent layout changes (e.g. read-aloud controls or the keyboard).
      pending.current = null;
      cancelFrame();
    },
  };
}

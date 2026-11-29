import { useRef, useState, useCallback } from 'react';

/**
 * Hook to enable smooth mouse click-and-drag horizontal scrolling
 * Automatically cancels click events if mouse has moved more than 6px
 */
export function useDragScroll() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragInfo = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (!ref.current) return;
    dragInfo.current.isDown = true;
    dragInfo.current.startX = e.pageX - ref.current.offsetLeft;
    dragInfo.current.scrollLeft = ref.current.scrollLeft;
    dragInfo.current.moved = false;
    setIsDragging(true);
  }, []);

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragInfo.current.isDown || !ref.current) return;
    e.preventDefault();
    const x = e.pageX - ref.current.offsetLeft;
    const walk = (x - dragInfo.current.startX) * 1.5; // Drag speed multiplier
    if (Math.abs(walk) > 6) {
      dragInfo.current.moved = true;
    }
    ref.current.scrollLeft = dragInfo.current.scrollLeft - walk;
  }, []);

  const stopDragging = useCallback(() => {
    dragInfo.current.isDown = false;
    setIsDragging(false);
  }, []);

  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if (dragInfo.current.moved) {
      e.stopPropagation();
      e.preventDefault();
      dragInfo.current.moved = false;
    }
  }, []);

  const scrollLeftBy = useCallback((distance: number = 600) => {
    if (!ref.current) return;
    ref.current.scrollBy({ left: -distance, behavior: 'smooth' });
  }, []);

  const scrollRightBy = useCallback((distance: number = 600) => {
    if (!ref.current) return;
    ref.current.scrollBy({ left: distance, behavior: 'smooth' });
  }, []);

  return {
    ref,
    isDragging,
    scrollLeftBy,
    scrollRightBy,
    events: {
      onMouseDown,
      onMouseMove,
      onMouseUp: stopDragging,
      onMouseLeave: stopDragging,
      onClickCapture,
    },
  };
}

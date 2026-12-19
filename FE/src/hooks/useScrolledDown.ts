import { useEffect, useState } from 'react';

/** Scroll this far one way before it counts, so small wobbles don't flip it. */
const DOWN_PX = 24;
const UP_PX = 12;
/** Always false this close to the top. */
const TOP_PX = 24;
/** Pages that barely scroll never count. */
const MIN_SCROLL = 120;

/** True while the user is scrolling down the page; false again after a short scroll up, at the top, or when `key` changes. */
export function useScrolledDown(key: string): boolean {
  const [down, setDown] = useState(false);

  useEffect(() => {
    setDown(false);
    // Clamped, because iOS lets the page bounce past both ends
    const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;
    const position = () => Math.min(Math.max(window.scrollY, 0), Math.max(maxScroll(), 0));
    /** Where the current direction started: the highest or lowest point since the last change */
    let turn = position();
    let isDown = false;
    const onScroll = () => {
      const y = position();
      turn = isDown ? Math.max(turn, y) : Math.min(turn, y);
      const next = y > TOP_PX && maxScroll() >= MIN_SCROLL && (isDown ? turn - y < UP_PX : y - turn > DOWN_PX);
      if (next === isDown) return;
      isDown = next;
      turn = y;
      setDown(next);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [key]);

  return down;
}

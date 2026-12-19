import { Button } from '@mui/material';

/** How many items long lists start with, and add per tap. */
export const PAGE = 10;

/** "Show 10 more" under a long list; nothing once it's all shown. */
export function ShowMore({ total, shown, onMore }: { total: number; shown: number; onMore: () => void }) {
  if (total <= shown) return null;
  return (
    <Button onClick={onMore} sx={{ alignSelf: 'flex-start' }}>
      Show {Math.min(PAGE, total - shown)} more
    </Button>
  );
}

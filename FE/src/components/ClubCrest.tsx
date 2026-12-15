import { Avatar } from '@mui/material';
import { crestUrl } from '../utils/clubs';

/** Club crest; falls back to the club's initial if the image doesn't load. */
export function ClubCrest({ id, name, size = 24 }: { id: string; name: string; size?: number }) {
  return (
    <Avatar
      src={crestUrl(id, size * 2)}
      alt=""
      variant="square"
      sx={{ width: size, height: size, bgcolor: 'transparent', color: 'text.secondary', fontSize: size * 0.5 }}
      slotProps={{ img: { loading: 'lazy' } }}
    >
      {name.charAt(0)}
    </Avatar>
  );
}

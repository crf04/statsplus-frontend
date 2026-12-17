import { formatAge } from '../freshness';

export const formatPrice = (price) => (price > 0 ? `+${price}` : `−${Math.abs(price)}`);

export const staleLabel = (updatedAt) => `stale, ${formatAge(updatedAt)}`;

import { User } from '../types';

export function hasPermission(user: User | null | undefined, slug: string): boolean {
  if (!user) return false;
  if (user.isProtected) return true;
  return user.permissions?.includes(slug) ?? false;
}

export function hasAnyPermission(
  user: User | null | undefined,
  slugs: string[],
): boolean {
  if (!user) return false;
  if (user.isProtected) return true;
  return slugs.some((slug) => user.permissions?.includes(slug) ?? false);
}

export interface User {
  id: string;
  role: 'user' | 'admin' | 'moderator';
}

export function canDeletePost(user: User): boolean {
  return user.role === 'admin' || user.role === 'moderator';
}

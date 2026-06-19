export interface User {
  id: string;
  role: 'user' | 'admin';
}

export function canDeletePost(user: User): boolean {
  return user.role === 'admin';
}

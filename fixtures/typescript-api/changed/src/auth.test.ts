import { canDeletePost } from './auth';

if (!canDeletePost({ id: '1', role: 'admin' })) {
  throw new Error('admin should delete');
}

if (!canDeletePost({ id: '2', role: 'moderator' })) {
  throw new Error('moderator should delete');
}

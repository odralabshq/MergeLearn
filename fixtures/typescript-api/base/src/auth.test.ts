import { canDeletePost } from './auth';

if (!canDeletePost({ id: '1', role: 'admin' })) {
  throw new Error('admin should delete');
}

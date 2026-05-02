import api from './client';

const normalizePostsResponse = (data) => {
  if (Array.isArray(data)) return { posts: data };
  const posts = Array.isArray(data?.posts) ? data.posts : [];
  const meta = {
    total: typeof data?.total === 'number' ? data.total : posts.length,
    limit: typeof data?.limit === 'number' ? data.limit : undefined,
    offset: typeof data?.offset === 'number' ? data.offset : undefined,
  };
  return { posts, ...meta };
};

export const getPosts = async (limit = 20, offset = 0) => {
  const data = await api.get(`/posts?limit=${limit}&offset=${offset}`);
  return normalizePostsResponse(data);
};

export const getPost = (id) => api.get(`/posts/${id}`);
export const deletePost = (id) => api.delete(`/posts/${id}`);
export const updatePost = (id, data) => api.put(`/posts/${id}`, data);
export const getStats = () => api.get('/posts/stats');
export const publishPost = (id) => api.post(`/posts/publish/${id}`);
export const schedulePost = (id, scheduledAt) => api.post(`/posts/schedule/${id}`, { scheduled_at: scheduledAt });

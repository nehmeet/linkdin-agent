import api from './client';

export const startAgent = (userIdea, threadId) => api.post('/agent/start', { user_idea: userIdea, thread_id: threadId });
export const sendFeedback = (threadId, feedback) => api.post('/agent/feedback', { thread_id: threadId, feedback });
export const selectDraft = async (threadId, draftIndex, customText = null) => {
  const payload = { thread_id: threadId, draft_index: draftIndex };
  if (customText !== null) {
    payload.custom_text = customText;
  }
  const res = await api.post('/agent/select-draft', payload);
  return res.data;
};
export const approvePost = (threadId, scheduledAt) => api.post('/agent/approve', { thread_id: threadId, scheduled_at: scheduledAt });
export const resetSession = () => api.post('/agent/reset');
export const getAgentState = (threadId) => api.get(`/agent/state/${threadId}`);

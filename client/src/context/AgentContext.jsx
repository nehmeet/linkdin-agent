import { createContext, useContext, useState, useCallback } from 'react';
import { resetSession } from '../api/agent';

const AgentContext = createContext(null);

export function AgentProvider({ children }) {
  const [threadId, setThreadId] = useState(null);
  const [agentState, setAgentState] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const startNewSession = useCallback(async () => {
    const { thread_id } = await resetSession();
    setThreadId(thread_id);
    setAgentState(null);
    setError(null);
    return thread_id;
  }, []);

  const updateState = useCallback((newState) => {
    setAgentState(newState);
  }, []);

  return (
    <AgentContext.Provider value={{
      threadId, setThreadId,
      agentState, updateState,
      loading, setLoading,
      error, setError,
      startNewSession
    }}>
      {children}
    </AgentContext.Provider>
  );
}

export const useAgent = () => {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error('useAgent must be used within AgentProvider');
  return ctx;
};

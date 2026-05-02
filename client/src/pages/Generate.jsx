import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Send, ArrowRight, Sparkles, Wand2, Brain, AlertTriangle, RotateCcw, CheckCircle } from 'lucide-react';
import { useAgent } from '../context/AgentContext';
import { startAgent, sendFeedback, selectDraft, getAgentState } from '../api/agent';
import LoadingSpinner from '../components/LoadingSpinner';
import DraftCard from '../components/DraftCard';
import ProgressStepper from '../components/ProgressStepper';

export default function Generate() {
  const navigate = useNavigate();
  const { threadId, agentState, updateState, loading, setLoading, startNewSession } = useAgent();
  
  const [ideaInput, setIdeaInput] = useState('');
  const [feedbackInput, setFeedbackInput] = useState('');
  const [selectedDraftIndex, setSelectedDraftIndex] = useState(null);
  const pollIntervalRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    document.title = "Writer Studio | LinkedIn Agent";
    if (!threadId) {
      startNewSession().catch(err => {
        toast.error('Failed to initialize session');
      });
    }
    
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [threadId, startNewSession]);

  // Auto-scroll chat to bottom when feedback history changes
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [agentState?.feedback_history]);

  const pollAgentState = (targetStatuses) => {
    return new Promise((resolve, reject) => {
      let attempts = 0;
      const MAX_ATTEMPTS = 30; // 60 seconds

      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);

      pollIntervalRef.current = setInterval(async () => {
        attempts++;
        try {
          const currentState = await getAgentState(threadId);
          updateState(currentState);

          if (targetStatuses.includes(currentState.status)) {
            clearInterval(pollIntervalRef.current);
            resolve(currentState);
          } else if (currentState.status === 'error') {
            clearInterval(pollIntervalRef.current);
            reject(new Error(currentState.error_message || 'Agent error during execution.'));
          } else if (attempts >= MAX_ATTEMPTS) {
            clearInterval(pollIntervalRef.current);
            reject(new Error('Timed out waiting for agent pipeline (Exceeded 60 seconds).'));
          }
        } catch (err) {
          if (attempts >= MAX_ATTEMPTS) {
            clearInterval(pollIntervalRef.current);
            reject(new Error('Network failure polling agent state.'));
          }
        }
      }, 2000);
    });
  };

  const handleStart = async () => {
    if (!ideaInput.trim()) return;
    setLoading(true);
    try {
      // Pass the context threadId so Express + Python use the SAME thread
      const result = await startAgent(ideaInput, threadId);
      // The response contains { thread_id, state } — update context immediately
      if (result?.state) {
        updateState(result.state);
      }
      // If the graph already reached awaiting_feedback synchronously, we're done
      if (result?.state?.status === 'awaiting_feedback') {
        toast.success('Drafts generated successfully!');
      } else {
        // Otherwise poll until the graph reaches the interrupt
        await pollAgentState(['awaiting_feedback']);
        toast.success('Drafts generated successfully!');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to generate drafts');
    } finally {
      setLoading(false);
    }
  };

  const handleFeedback = async () => {
    if (!feedbackInput.trim()) return;
    setLoading(true);
    try {
      const result = await sendFeedback(threadId, feedbackInput);
      setFeedbackInput('');
      if (result) updateState(result);
      if (result?.status === 'awaiting_feedback') {
        toast.success('Drafts refined!');
      } else {
        await pollAgentState(['awaiting_feedback']);
        toast.success('Drafts refined!');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to send feedback');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectDraft = async (index, customText = null) => {
    setSelectedDraftIndex(index);
    setLoading(true);
    try {
      const result = await selectDraft(threadId, index, customText);
      if (result) updateState(result);
      if (result?.status === 'awaiting_approval') {
        toast.success('Draft selected! Ready for approval.');
      } else {
        await pollAgentState(['awaiting_approval']);
        toast.success('Draft selected! Ready for approval.');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to select draft');
      setSelectedDraftIndex(null);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    const statusText = agentState?.status === 'generating' 
        ? "Generating drafts..." 
        : agentState?.status === 'retrieving' 
            ? "Retrieving style memory..." 
            : "Processing with AI Engine...";
            
    return (
      <div className="h-[80vh] flex items-center justify-center">
        <LoadingSpinner text={statusText} />
      </div>
    );
  }

  if (agentState?.status === 'error') {
    return (
      <div className="max-w-2xl mx-auto mt-24 p-8 bg-red-50 border border-red-200 rounded-2xl animate-in fade-in shadow-sm">
        <h2 className="text-xl font-bold text-red-800 flex items-center gap-2 mb-3">
          <AlertTriangle size={24} />
          Generation Error
        </h2>
        <p className="text-red-700 bg-white/60 p-4 rounded-xl font-mono text-sm mb-6 border border-red-100 shadow-inner">
          {agentState.error_message || "An unknown error occurred during State Graph execution."}
        </p>
        <button
          onClick={() => startNewSession()}
          className="flex flex-row items-center justify-center gap-2 px-6 py-3 bg-red-600 text-white font-medium rounded-xl hover:bg-red-700 transition w-full shadow-sm"
        >
          <RotateCcw size={18} /> Start Over
        </button>
      </div>
    );
  }

  const hasDrafts = agentState?.drafts && agentState.drafts.length === 3;
  
  return (
    <div className="max-w-5xl mx-auto p-8 space-y-12 animate-in fade-in duration-500 pb-32">
      <div className="mb-8 border-b border-gray-200 pb-6">
        <h1 className="text-3xl font-extrabold text-gray-900 flex items-center gap-3 tracking-tight">
          <Sparkles className="text-linkedin" size={28} />
          Writer Studio
        </h1>
        <p className="text-gray-500 mt-2 text-lg">Ideate, generate, and iteratively refine your next viral post.</p>
      </div>

      <ProgressStepper currentStep={hasDrafts ? 'Draft Review' : 'Idea Input'} />

      {/* SECTION 1 - Idea Input */}
      {(!agentState || !hasDrafts) && (
        <section className="bg-white p-8 rounded-2xl border border-gray-200 shadow-sm transition-all focus-within:ring-2 focus-within:ring-linkedin/50 focus-within:border-linkedin">
          <label className="block text-xl font-bold text-gray-900 mb-4">
            What do you want to write about today?
          </label>
          <textarea
            value={ideaInput}
            onChange={(e) => setIdeaInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') handleStart();
            }}
            className="w-full h-48 p-5 text-gray-800 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-0 focus:bg-white resize-none text-lg leading-relaxed placeholder-gray-400"
            placeholder="E.g., Share 3 lessons I learned from migrating our monolith to microservices. Emphasize the importance of domain-driven design and decoupled deployments..."
          />
          <div className="flex justify-between items-center mt-4 pt-2">
            <span className="text-sm text-gray-400 font-medium bg-gray-100 px-3 py-1 rounded-full">
              {ideaInput.length} chars
            </span>
            <button
              onClick={handleStart}
              disabled={ideaInput.trim().length === 0}
              className="px-8 py-3.5 bg-linkedin text-white font-bold rounded-xl hover:bg-linkedin-dark disabled:bg-gray-300 disabled:cursor-not-allowed transition-all shadow-md flex items-center gap-2 hover:-translate-y-0.5"
            >
              <Wand2 size={18} />
              Generate 3 Drafts
            </button>
          </div>
        </section>
      )}

      {/* SECTION 2 - Draft Display */}
      {hasDrafts && (
        <section className="space-y-6">
          <div className="flex flex-col gap-3">
            <h2 className="text-2xl font-bold text-gray-900">Your 3 Drafts</h2>
            {agentState.style_summary && (
              <div className="p-4 bg-linkedin/5 border border-linkedin/20 rounded-xl flex items-start gap-3">
                <Brain className="text-linkedin flex-shrink-0 mt-0.5" size={18} />
                <div>
                  <p className="text-sm font-bold text-linkedin mb-0.5">Internal Style Map Applied</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{agentState.style_summary}</p>
                </div>
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {agentState.drafts.map((draft, idx) => (
              <DraftCard
                key={idx}
                index={idx}
                draft={draft}
                isSelected={selectedDraftIndex === idx || agentState.selected_draft === draft}
                onSelect={handleSelectDraft}
              />
            ))}
          </div>
        </section>
      )}

      {/* SECTION 3 - Feedback Chat */}
      {hasDrafts && !agentState?.selected_draft && (
        <section className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm mt-8 flex flex-col">
          <div className="flex justify-between items-center mb-6 pb-4 border-b border-gray-100">
            <h3 className="text-xl font-bold text-gray-900 border-b-2 border-linkedin pb-1 inline-block">Refine Your Drafts</h3>
            <span className={`text-sm font-semibold px-4 py-1.5 rounded-full ${agentState?.iteration_count >= 7 ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>
              Iteration {agentState?.iteration_count || 0} / 8
            </span>
          </div>

          {agentState?.iteration_count >= 7 && (
            <div className="mb-4 p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-sm text-amber-800 shadow-sm animate-in fade-in">
              <AlertTriangle size={18} className="mt-0.5 flex-shrink-0" />
              <p className="leading-relaxed">Approaching maximum refinement iterations ({agentState.iteration_count}/8). Consider selecting a draft before the graph forcefully terminates.</p>
            </div>
          )}
          
          <div className="overflow-y-auto space-y-4 mb-6 pr-4 custom-scrollbar min-h-[150px] max-h-[400px]">
            {(!agentState.feedback_history || agentState.feedback_history.length === 0) ? (
              <div className="h-full min-h-[150px] flex flex-col items-center justify-center text-gray-400 space-y-3 py-6">
                <Send size={32} className="opacity-20" />
                <p className="text-sm font-medium">Tell the agent how to adjust tone, length, or structure.</p>
              </div>
            ) : (
              (agentState.feedback_history || []).map((msg, i) => {
                const isUser = typeof msg === 'string' || msg.role === 'user';
                const text = typeof msg === 'string' ? msg : msg.content;
                
                return (
                  <div key={i} className={`flex w-full ${isUser ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] rounded-2xl px-5 py-3.5 text-sm leading-relaxed shadow-sm ${
                      isUser 
                        ? 'bg-linkedin text-white rounded-br-sm' 
                        : 'bg-gray-100 text-gray-800 rounded-bl-sm border border-gray-200'
                    }`}>
                      {text}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="flex gap-3 pt-2">
            <input
              type="text"
              value={feedbackInput}
              onChange={(e) => setFeedbackInput(e.target.value)}
              onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && handleFeedback()}
              placeholder="E.g., 'Combine the intro of Draft 1 with the body of Draft 2' (Cmd/Ctrl + Enter to send)..."
              className="flex-1 px-5 py-4 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-linkedin/50 focus:bg-white text-base shadow-inner"
            />
            <button
              onClick={handleFeedback}
              disabled={!feedbackInput.trim()}
              className="px-6 py-4 bg-gray-900 text-white font-bold rounded-xl hover:bg-black disabled:opacity-50 transition-colors shadow-md flex items-center gap-2"
            >
              Send <Send size={18} />
            </button>
          </div>
        </section>
      )}

      {/* SECTION 4 - Proceed Button */}
      {(selectedDraftIndex !== null || agentState?.selected_draft) && (
        <section className="fixed bottom-0 left-64 right-0 p-5 bg-white/95 backdrop-blur-md border-t border-gray-200 shadow-[0_-10px_15px_-3px_rgba(0,0,0,0.05)] z-20 transition-all duration-300 transform translate-y-0 animate-in slide-in-from-bottom-10">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <div className="flex flex-col">
              <span className="text-sm font-bold text-emerald-600 mb-1 flex items-center gap-2">
                <CheckCircle size={14} />
                Variant {selectedDraftIndex !== null ? selectedDraftIndex + 1 : 'Selected'} Locked In
              </span>
              <span className="text-xs text-gray-500 max-w-xl truncate font-medium">
                {agentState?.selected_draft?.slice(0, 100) || 'Selection securely saved to thread context...'}
              </span>
            </div>
            <button
              onClick={() => navigate('/approve')}
              className="px-8 py-3.5 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 shadow-md flex items-center gap-2 hover:translate-x-1 transition-all"
            >
              Proceed to Approval Gate
              <ArrowRight size={20} />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

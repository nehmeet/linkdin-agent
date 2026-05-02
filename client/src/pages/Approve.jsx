import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CheckCircle, AlertTriangle, Calendar, Clock, ArrowLeft, Rocket, ExternalLink, X } from 'lucide-react';
import { useAgent } from '../context/AgentContext';
import { getAuthStatus } from '../api/auth';
import { getAgentState, approvePost } from '../api/agent';
import LoadingSpinner from '../components/LoadingSpinner';
import ProgressStepper from '../components/ProgressStepper';

export default function Approve() {
  const navigate = useNavigate();
  const { threadId, agentState, updateState, startNewSession } = useAgent();
  
  const [authStatus, setAuthStatus] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  
  const [postNow, setPostNow] = useState(true);
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [showDemoBanner, setShowDemoBanner] = useState(true);
  const pollIntervalRef = useRef(null);
  
  const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

  useEffect(() => {
    document.title = "Launch Gate | LinkedIn Agent";
    async function loadData() {
      setLoadingAuth(true);
      try {
        const [authRes, stateRes] = await Promise.all([
          getAuthStatus().catch(() => null),
          threadId ? getAgentState(threadId).catch(() => null) : null
        ]);
        
        if (authRes) setAuthStatus(authRes);
        if (stateRes) updateState(stateRes);
        
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        setScheduledDate(tomorrow.toISOString().split('T')[0]);
        setScheduledTime('09:00');
        
      } catch (err) {
        console.error('Failed to sync state:', err);
      } finally {
        setLoadingAuth(false);
      }
    }
    loadData();
    
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId]);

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
            reject(new Error(currentState.error_message || 'Agent error during generation'));
          } else if (attempts >= MAX_ATTEMPTS) {
            clearInterval(pollIntervalRef.current);
            reject(new Error('Timed out waiting for agent to finish'));
          }
        } catch (err) {
          if (attempts >= MAX_ATTEMPTS) {
            clearInterval(pollIntervalRef.current);
            reject(new Error('Failed to retrieve state after multiple attempts'));
          }
        }
      }, 2000);
    });
  };

  if (loadingAuth) {
    return (
      <div className="h-[80vh] flex items-center justify-center">
        <LoadingSpinner text="Connecting to HITL gate constraints..." />
      </div>
    );
  }

  // GUARD
  if (!agentState || !agentState.selected_draft) {
    return (
      <div className="max-w-3xl mx-auto p-12 mt-12 text-center bg-gray-50 border border-gray-200 rounded-2xl animate-in fade-in">
        <div className="flex justify-center mb-4 text-gray-400">
          <AlertTriangle size={64} />
        </div>
        <h2 className="text-2xl font-bold text-gray-800 mb-2">No Draft Selected</h2>
        <p className="text-gray-500 mb-8 max-w-md mx-auto">
          You haven't finalized a draft iteration inside the Writer Studio state machine yet!
        </p>
        <button
          onClick={() => navigate('/generate')}
          className="px-6 py-3 bg-linkedin text-white font-medium rounded-lg hover:bg-linkedin-dark transition-colors inline-flex items-center gap-2"
        >
          <ArrowLeft size={18} />
          Go Back to Writer Studio
        </button>
      </div>
    );
  }

  // SUCCESS STATE
  if (agentState.status === 'posted' || agentState.status === 'scheduled') {
    return (
      <div className="max-w-3xl mx-auto p-12 mt-12 text-center bg-emerald-50 border border-emerald-100 rounded-2xl animate-in fade-in duration-500">
        <div className="flex justify-center mb-6">
          <Rocket size={72} className="text-emerald-500 animate-bounce" />
        </div>
        <h1 className="text-3xl font-extrabold text-emerald-900 mb-3">Your post has been {agentState.status}!</h1>
        <p className="text-lg text-emerald-700/80 mb-8">
          The HITL gate has been breached. {agentState.status === 'scheduled' ? 'The job has explicitly been bound into APScheduler.' : 'Live transmission payload sent!'}
        </p>
        <button
          onClick={async () => {
            await startNewSession();
            navigate('/generate');
          }}
          className="px-8 py-3.5 bg-emerald-600 text-white font-bold rounded-xl hover:bg-emerald-700 shadow-sm transition-all text-lg"
        >
          Start New Post
        </button>
      </div>
    );
  }

  // MAIN APPROVAL UI
  const handleApprove = async () => {
    let isoString;
    if (postNow) {
      isoString = new Date().toISOString();
    } else {
      if (!scheduledDate || !scheduledTime) {
        toast.error('Please select both a date and time.');
        return;
      }
      isoString = new Date(`${scheduledDate}T${scheduledTime}:00`).toISOString();
    }

    setSubmitting(true);
    try {
      if (DEMO_MODE) {
        const mockRes = await approvePost(threadId, isoString);
        updateState({ ...agentState, ...mockRes, status: postNow ? 'posted' : 'scheduled' });
        toast.success(postNow ? 'Successfully posted (Demo)!' : 'Successfully scheduled (Demo)!');
        return;
      }

      approvePost(threadId, isoString).catch(console.error);
      const res = await pollAgentState(['scheduled', 'posted']);
      toast.success(res.status === 'posted' ? 'Successfully posted!' : 'Successfully scheduled!');
    } catch (err) {
      toast.error(err.message || 'Failed to approve post');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedDraftLength = agentState.selected_draft.length;
  const isOverLimit = selectedDraftLength > 3000;
  const isConnected = authStatus?.connected === true; // Assume DEMO_MODE logic can be bypassed if strictly required, but usually backend explicitly returns `connected: true`.

  return (
    <div className="max-w-4xl mx-auto p-8 pb-32 space-y-10 animate-in fade-in duration-500">
      <div className="mb-8 border-b border-gray-200 pb-6">
        <h1 className="text-3xl font-extrabold text-gray-900 flex items-center gap-3 tracking-tight">
          <CheckCircle className="text-violet-600" size={32} />
          Approval Gate
        </h1>
        <p className="text-gray-500 mt-2 text-lg">Human-in-the-loop payload inspection. Finalize routing mappings.</p>
      </div>

      {DEMO_MODE && showDemoBanner && (
        <div className="bg-amber-100 border border-amber-300 text-amber-900 px-5 py-3.5 rounded-xl mb-8 flex justify-between items-center shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2.5 font-bold">
            <AlertTriangle size={20} className="text-amber-600 flex-shrink-0" />
            Demo Mode — Post approval simulated, not actually posted to LinkedIn.
          </div>
          <button onClick={() => setShowDemoBanner(false)} className="text-amber-700 hover:text-amber-900 hover:bg-amber-200 p-1.5 rounded-lg transition-colors">
            <X size={18} />
          </button>
        </div>
      )}

      <ProgressStepper currentStep={(agentState.status === 'posted' || agentState.status === 'scheduled') ? 'Scheduled' : 'Approval'} />

      {/* 1. Selected Draft Preview */}
      <section className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold text-gray-800">Selected Draft</h2>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${isOverLimit ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
            {selectedDraftLength} / 3000 chars
          </span>
        </div>
        <div className="p-6 bg-gray-50 border border-gray-200 rounded-xl">
          <p className="text-gray-800 whitespace-pre-wrap leading-relaxed text-[15px]">
            {agentState.selected_draft}
          </p>
        </div>
        {isOverLimit && (
          <p className="text-red-500 text-sm mt-3 font-medium flex items-center gap-1.5">
            <AlertTriangle size={16} /> Exceeds LinkedIn's 3,000 character limit. The API payload will reject this!
          </p>
        )}
      </section>

      {/* 2. LinkedIn Connection */}
      <section className={`p-6 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${isConnected ? 'bg-blue-50 border-blue-100' : 'bg-amber-50 border-amber-200'}`}>
        <div>
          <h2 className={`text-lg font-bold mb-1 ${isConnected ? 'text-blue-900' : 'text-amber-900'}`}>
            LinkedIn Connection Status
          </h2>
          <p className={`text-sm ${isConnected ? 'text-blue-700/80' : 'text-amber-800/80'} flex items-center gap-2`}>
            {isConnected ? (
              <>Authenticated via {authStatus?.method || 'Cookie'}. Ready to transmit.</>
            ) : (
              <><AlertTriangle size={15}/> Warning: LinkedIn not connected. Cannot bypass gate.</>
            )}
          </p>
        </div>
        {!isConnected && (
          <Link to="/settings" className="px-5 py-2.5 bg-amber-500 text-white font-semibold rounded-lg hover:bg-amber-600 transition-colors shadow-sm flex items-center gap-2 whitespace-nowrap">
            Connect in Settings <ExternalLink size={16} />
          </Link>
        )}
      </section>

      {/* 3. Scheduling */}
      <section className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
        <h2 className="text-xl font-bold text-gray-800 mb-6">Dispatach Configuration</h2>
        
        <div className="flex gap-4 mb-8 p-1 bg-gray-100 rounded-xl inline-flex w-full sm:w-auto">
          <button
            onClick={() => setPostNow(true)}
            className={`flex-1 sm:flex-none px-6 py-2.5 text-sm font-semibold rounded-lg transition-all ${postNow ? 'bg-white text-gray-900 shadow-sm border border-gray-200/50' : 'text-gray-500 hover:text-gray-700'}`}
          >
            Post Now
          </button>
          <button
            onClick={() => setPostNow(false)}
            className={`flex-1 sm:flex-none px-6 py-2.5 text-sm font-semibold rounded-lg transition-all ${!postNow ? 'bg-white text-gray-900 shadow-sm border border-gray-200/50' : 'text-gray-500 hover:text-gray-700'}`}
          >
            Schedule for Later
          </button>
        </div>

        {!postNow && (
          <div className="flex flex-col sm:flex-row gap-6 p-5 bg-gray-50 rounded-xl border border-gray-200 animate-in slide-in-from-top-2">
            <div className="flex-1">
              <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                <Calendar size={16} className="text-linkedin" /> Date
              </label>
              <input
                type="date"
                min={new Date().toISOString().split('T')[0]}
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-linkedin/50"
              />
            </div>
            <div className="flex-1">
              <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                <Clock size={16} className="text-linkedin" /> Time
              </label>
              <input
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full px-4 py-2.5 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-linkedin/50"
              />
            </div>
          </div>
        )}
      </section>

      {/* 4. Finalize & Approve */}
      <section className="pt-4">
        <button
          onClick={handleApprove}
          disabled={submitting || !isConnected || isOverLimit}
          className="w-full py-5 bg-violet-600 text-white font-bold rounded-2xl hover:bg-violet-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-all shadow-lg shadow-violet-600/20 text-xl flex items-center justify-center gap-3 hover:-translate-y-0.5"
        >
          {submitting ? (
            <LoadingSpinner text="" />
          ) : (
            <>
              Finalize & Approve — Cannot be undone
              <Rocket size={24} />
            </>
          )}
        </button>
      </section>
    </div>
  );
}

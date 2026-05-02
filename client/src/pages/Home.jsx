import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getStats } from '../api/posts';
import { getMemoryStatus } from '../api/memory';
import { getAuthStatus } from '../api/auth';
import LoadingSpinner from '../components/LoadingSpinner';

export default function Home() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [memory, setMemory] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = "Agent Dashboard | LinkedIn Agent";
    Promise.all([
      getStats().catch(() => null),
      getMemoryStatus().catch(() => null),
      getAuthStatus().catch(() => null)
    ]).then(([statsRes, memoryRes]) => {
      setStats(statsRes);
      setMemory(memoryRes);
      setLoading(false);
    });
  }, []);

  if (loading) return <LoadingSpinner text="Fetching agent health..." />;

  return (
    <div className="max-w-5xl mx-auto p-8 space-y-12 animate-in fade-in duration-500">
      {/* 1. Hero */}
      <section className="text-center space-y-6 mt-8">
        <h1 className="text-4xl font-extrabold text-gray-900 tracking-tight">AI-Powered LinkedIn Content Agent</h1>
        <p className="text-xl text-gray-500 max-w-2xl mx-auto leading-relaxed">
          Built with an explicit Human-in-the-loop (HITL) approval gate and strict style memory bounds ensuring absolutely zero blind posts to your professional network.
        </p>
        <div className="flex justify-center gap-4 pt-4">
          <button 
            onClick={() => navigate('/generate')} 
            className="px-6 py-3 bg-linkedin text-white font-medium rounded-lg hover:bg-linkedin-dark transition-colors shadow-sm"
          >
            Start Writing
          </button>
          <button 
            onClick={() => navigate('/onboarding')} 
            className="px-6 py-3 bg-white text-gray-700 border border-gray-300 font-medium rounded-lg hover:bg-gray-50 transition-colors shadow-sm"
          >
            Setup Style Memory
          </button>
        </div>
      </section>

      {/* 2. Metrics Row */}
      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { label: 'Approval Gate', value: '100%' },
          { label: 'Style Memory', value: memory?.count ? `${memory.count} Posts` : 'Not configured' },
          { label: 'Budget', value: '$0' },
          { label: 'Posts Created', value: stats?.posted ?? '—' },
        ].map((metric, i) => (
          <div key={i} className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-linkedin mb-1">{metric.value}</span>
            <span className="text-sm font-medium text-gray-500 uppercase tracking-wide">{metric.label}</span>
          </div>
        ))}
      </section>

      {/* 3. Three Feature Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-blue-50 p-6 rounded-xl border border-blue-100">
          <h3 className="text-lg font-bold text-blue-900 mb-2">Style Memory</h3>
          <p className="text-sm text-blue-800">Powered by localized FAISS RAG bindings incorporating explicit structural cross-encoder reranking parameters matching your historical posts.</p>
        </div>
        <div className="bg-violet-50 p-6 rounded-xl border border-violet-100">
          <h3 className="text-lg font-bold text-violet-900 mb-2">HITL Approval Gate</h3>
          <p className="text-sm text-violet-800">Strict LangGraph <code className="bg-violet-100 px-1 rounded">interrupt_before</code> state machine pause explicitly blocking execution. The agent is hard-coded to require manual API approval.</p>
        </div>
        <div className="bg-emerald-50 p-6 rounded-xl border border-emerald-100">
          <h3 className="text-lg font-bold text-emerald-900 mb-2">Smart Scheduler</h3>
          <p className="text-sm text-emerald-800">Backend Express triggers Python <code className="bg-emerald-100 px-1 rounded">APScheduler</code> tracking local SQLite job arrays for precision Cron scheduling and timezone-aware dispatches.</p>
        </div>
      </section>

      {/* 4. How It Works */}
      <section className="bg-white p-8 rounded-2xl border border-gray-200 shadow-sm">
        <h2 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
          How It Works
        </h2>
        <div className="space-y-4">
          {[
            'Initial Topic Ideation & Outline Provision',
            'Context Memory Inject via Vector Search',
            'Concurrent Multi-Draft Generation (3 Variants)',
            'Iterative Tone & Nuance Refinement',
            'Final Approval & Scheduled Publishing'
          ].map((step, i) => (
            <div key={i} className="flex flex-row items-center gap-4 p-3 bg-gray-50 rounded-lg">
              <span className="flex-shrink-0 w-8 h-8 rounded-full bg-linkedin text-white flex items-center justify-center font-bold text-sm">
                {i + 1}
              </span>
              <span className="font-medium text-gray-700">{step}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Tech Stack */}
      <section className="text-center pb-8 border-t border-gray-200 pt-8 mt-12">
        <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">Underlying Engine Core</h3>
        <div className="flex flex-wrap justify-center gap-2">
          {['LangGraph', 'FAISS', 'Groq / Ollama', 'React', 'Express', 'MongoDB', 'SQLite'].map(tech => (
            <span key={tech} className="px-4 py-1.5 bg-gray-50 border border-gray-200 text-gray-600 rounded-full text-xs font-semibold tracking-wide">
              {tech}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}

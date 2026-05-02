import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Brain, CheckCircle, Trash2, Plus, Loader2, AlertCircle } from 'lucide-react';
import { getMemoryStatus, buildIndex } from '../api/memory';
import LoadingSpinner from '../components/LoadingSpinner';

export default function Onboarding() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState(['', '']);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [memoryStatus, setMemoryStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [warnings, setWarnings] = useState({});

  useEffect(() => {
    document.title = "Knowledge Sync | LinkedIn Agent";
    fetchMemoryStatus();
  }, []);

  const fetchMemoryStatus = async () => {
    try {
      const res = await getMemoryStatus();
      setMemoryStatus(res);
      if (res.indexed) {
        setDone(true);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handlePostChange = (index, value) => {
    const newPosts = [...posts];
    newPosts[index] = value;
    setPosts(newPosts);
  };

  const addPost = () => {
    if (posts.length < 10) {
      setPosts([...posts, '']);
    }
  };

  const handleBlur = (index) => {
    const post = posts[index];
    const newWarnings = { ...warnings };
    
    let warningMsg = null;
    if (post && post.trim().length > 0 && post.trim().length < 80) {
      warningMsg = "Post is too short (< 80 chars). It won't be indexed.";
    } else if (post && post.trim().length > 80) {
      const prefix = post.trim().substring(0, 20).toLowerCase();
      const isTemplate = posts.some((p, i) => i !== index && p.length > 20 && p.trim().substring(0, 20).toLowerCase() === prefix);
      if (isTemplate) {
        warningMsg = "Multiple posts start identical. Avoid templates for better style learning.";
      }
    }
    
    newWarnings[index] = warningMsg;
    setWarnings(newWarnings);
  };

  const removePost = (index) => {
    if (posts.length > 2) {
      const newPosts = posts.filter((_, i) => i !== index);
      setPosts(newPosts);
    }
  };

  const handleRetrain = () => {
    setDone(false);
    setPosts(['', '']);
  };

  const handleSubmit = async () => {
    const validPosts = posts.filter(p => p.trim().length > 80);
    if (validPosts.length < 5) return;

    setSubmitting(true);
    try {
      await buildIndex(validPosts);
      toast.success('Style memory updated!');
      await fetchMemoryStatus(); // Will set done=true if indexed
    } catch (err) {
      toast.error(err.message || 'Failed to build style index');
    } finally {
      setSubmitting(false);
    }
  };

  const validPostsCount = posts.filter(p => p.trim().length > 80).length;
  const progressPercent = Math.min((validPostsCount / 5) * 100, 100);

  if (loading) return <LoadingSpinner text="Checking memory status..." />;

  if (done) {
    return (
      <div className="max-w-3xl mx-auto p-8 mt-12 text-center space-y-6 animate-in fade-in duration-500">
        <div className="flex justify-center">
          <CheckCircle className="w-20 h-20 text-emerald-500" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900">Style Memory Ready!</h1>
        <p className="text-lg text-gray-600">
          The agent has successfully indexed <strong>{memoryStatus?.post_count || 0}</strong> of your past posts. It can now write in your exact voice.
        </p>
        <div className="flex justify-center gap-4 pt-6">
          <button
            onClick={() => navigate('/generate')}
            className="px-6 py-3 bg-linkedin text-white font-medium rounded-lg hover:bg-linkedin-dark transition-colors shadow-sm"
          >
            Start Writing
          </button>
          <button
            onClick={handleRetrain}
            className="px-6 py-3 bg-white text-gray-700 border border-gray-300 font-medium rounded-lg hover:bg-gray-50 transition-colors shadow-sm"
          >
            Re-train Memory
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto relative p-8 pb-32 animate-in fade-in duration-500">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-3">Knowledge Sync — Teach Your Writing Style</h1>
        <p className="text-gray-600 text-lg">
          Paste 5-10 of your best LinkedIn posts. The agent learns your unique voice, formatting, and cadence from these examples.
        </p>
      </div>

      <div className="space-y-6">
        {posts.map((post, i) => (
          <div key={i} className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm relative transition-all focus-within:ring-2 focus-within:ring-linkedin/50 focus-within:border-linkedin">
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-semibold text-gray-700">Example Post #{i + 1}</label>
              <button
                onClick={() => removePost(i)}
                disabled={posts.length <= 2}
                className="p-1.5 text-gray-400 hover:text-red-500 disabled:opacity-30 disabled:hover:text-gray-400 transition-colors rounded-md hover:bg-red-50 disabled:hover:bg-transparent"
                title="Remove Post"
              >
                <Trash2 size={16} />
              </button>
            </div>
            <textarea
              className={`w-full h-32 p-3 text-sm text-gray-800 bg-gray-50 border rounded-lg focus:outline-none focus:ring-1 resize-none transition-colors ${warnings[i] ? 'border-amber-300 focus:ring-amber-400 bg-amber-50/30' : 'border-gray-200 focus:ring-linkedin/30 focus:bg-white'}`}
              placeholder={`Paste post #${i + 1} here...`}
              value={post}
              onChange={(e) => {
                handlePostChange(i, e.target.value);
                if (warnings[i]) {
                  const newWarnings = { ...warnings };
                  delete newWarnings[i];
                  setWarnings(newWarnings);
                }
              }}
              onBlur={() => handleBlur(i)}
            />
            {warnings[i] && (
              <div className="flex items-center gap-1.5 mt-2 text-xs font-semibold text-amber-600 bg-amber-50 px-2.5 py-1.5 rounded-md border border-amber-100 mb-1">
                <AlertCircle size={14} />
                {warnings[i]}
              </div>
            )}
            <div className="flex justify-end mt-2">
              <span className={`text-xs ${post.length > 80 ? 'text-emerald-600 font-medium' : 'text-gray-400'}`}>
                {post.length} chars {post.length > 0 && post.length <= 80 && '(need >80)'}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-6 flex justify-center">
        <button
          onClick={addPost}
          disabled={posts.length >= 10}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-linkedin bg-linkedin/10 rounded-lg hover:bg-linkedin/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <Plus size={16} />
          Add Another Post
        </button>
      </div>

      <div className="fixed bottom-0 left-64 right-0 p-6 bg-white/80 backdrop-blur-md border-t border-gray-200 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-10">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex-1 mr-8">
            <div className="flex justify-between text-sm font-medium mb-1.5">
              <span className="text-gray-700">Memory Sync Progress</span>
              <span className={validPostsCount >= 5 ? 'text-emerald-600' : 'text-gray-500'}>
                {validPostsCount} / 5 valid posts added
              </span>
            </div>
            <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
              <div 
                className={`h-full transition-all duration-500 ${validPostsCount >= 5 ? 'bg-emerald-500' : 'bg-linkedin'}`} 
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
          <button
            onClick={handleSubmit}
            disabled={validPostsCount < 5 || submitting}
            className="flex items-center gap-2 px-6 py-3 bg-linkedin text-white font-medium rounded-lg hover:bg-linkedin-dark disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            {submitting ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Brain size={18} />
                Build Style Memory
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

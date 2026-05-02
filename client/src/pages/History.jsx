import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { Clock, Trash2, Eye, EyeOff, Calendar, FileText, ArrowRight, Rocket, Send, Edit2, Check, X } from 'lucide-react';
import { getPosts, deletePost, getStats, publishPost, schedulePost, updatePost } from '../api/posts';
import { useAgent } from '../context/AgentContext';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusBadge from '../components/StatusBadge';

export default function History() {
  const [posts, setPosts] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState('All');
  const [expandedId, setExpandedId] = useState(null);
  const [hasMore, setHasMore] = useState(true);

  // Inline scheduling state per post
  const [scheduleData, setScheduleData] = useState({});  // { [postId]: { date, time } }
  const [scheduling, setScheduling] = useState(null);    // postId being scheduled
  
  // Inline editing state
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');
  
  const navigate = useNavigate();
  const { setThreadId } = useAgent();
  
  const LIMIT = 10;

  useEffect(() => {
    document.title = "Post History | LinkedIn Agent";
    loadData(true);
  }, []);

  // Default IST date/time for tomorrow 9:00 AM
  const getDefaultSchedule = () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return {
      date: tomorrow.toISOString().split('T')[0],
      time: '09:00'
    };
  };

  const loadData = async (reset = false) => {
    if (reset) {
      setLoading(true);
      setOffset(0);
    } else {
      setLoadingMore(true);
    }
    
    try {
      const currentOffset = reset ? 0 : offset;
      const [postsRes, statsRes] = await Promise.all([
        getPosts(LIMIT, currentOffset),
        getStats()
      ]);
      
      const newPosts = postsRes.posts || [];

      if (reset) {
        setPosts(newPosts);
      } else {
        setPosts(prev => [...prev, ...newPosts]);
      }
      
      if (newPosts.length < LIMIT) {
        setHasMore(false);
      } else {
        setHasMore(true);
        setOffset(currentOffset + LIMIT);
      }
      
      setStats(statsRes);
    } catch (err) {
      toast.error(err.message || 'Failed to load history');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this post?")) {
      try {
        await deletePost(id);
        setPosts(prev => prev.filter(p => p._id !== id));
        toast.success("Post deleted");
        const newStats = await getStats();
        setStats(newStats);
      } catch (err) {
        toast.error(err.message || "Failed to delete post");
      }
    }
  };

  const handleResumeWorkflow = (post) => {
    const tid = post.threadId || post.thread_id;
    if (!tid) {
      toast.error("Missing thread ID. Cannot resume.");
      return;
    }
    setThreadId(tid);
    if (post.status === 'awaiting_approval') {
      navigate('/approve');
    } else {
      navigate('/generate');
    }
  };

  const handleSchedulePost = async (post) => {
    const sched = scheduleData[post._id] || getDefaultSchedule();
    if (!sched.date || !sched.time) {
      toast.error("Please select both date and time.");
      return;
    }

    const isoString = new Date(`${sched.date}T${sched.time}:00`).toISOString();
    
    setScheduling(post._id);
    try {
      await schedulePost(post._id, isoString);
      toast.success(`Post scheduled for ${new Date(isoString).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST!`);
      setPosts(prev => prev.map(p => 
        p._id === post._id ? { ...p, status: 'scheduled', scheduledAt: isoString } : p
      ));
      const newStats = await getStats();
      setStats(newStats);
    } catch (err) {
      toast.error(err.message || "Failed to schedule post.");
    } finally {
      setScheduling(null);
    }
  };

  const handlePostNow = async (post) => {
    setScheduling(post._id);
    try {
      await publishPost(post._id);
      toast.success("Post published!");
      setPosts(prev => prev.map(p => 
        p._id === post._id ? { ...p, status: 'posted', postedAt: new Date().toISOString() } : p
      ));
      const newStats = await getStats();
      setStats(newStats);
    } catch (err) {
      toast.error(err.message || "Failed to post.");
    } finally {
      setScheduling(null);
    }
  };

  const updateScheduleField = (postId, field, value) => {
    setScheduleData(prev => ({
      ...prev,
      [postId]: {
        ...(prev[postId] || getDefaultSchedule()),
        [field]: value
      }
    }));
  };

  const handleSaveEdit = async (post) => {
    try {
      await updatePost(post._id, { approvedText: editContent });
      toast.success("Draft updated successfully");
      
      // Update local state
      setPosts(prev => prev.map(p => 
        p._id === post._id ? { ...p, approvedText: editContent } : p
      ));
      
      setEditingId(null);
    } catch (err) {
      toast.error(err.message || "Failed to update draft");
    }
  };

  const filteredPosts = posts.filter(post => {
    if (filter === 'All') return true;
    if (filter === 'Posted') return post.status === 'posted';
    if (filter === 'Scheduled') return post.status === 'scheduled';
    if (filter === 'Drafts') return !['posted', 'scheduled'].includes(post.status);
    return true;
  });

  if (loading) {
    return (
      <div className="h-[80vh] flex items-center justify-center">
        <LoadingSpinner text="Fetching post history..." />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-8 animate-in fade-in duration-500 pb-32">
      <div className="mb-8 border-b border-gray-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900 flex items-center gap-3 tracking-tight">
            <Clock className="text-linkedin" size={32} />
            Post History
          </h1>
          <p className="text-gray-500 mt-2 text-lg">Track, manage, and review your historical thread data.</p>
        </div>
        
        {stats && (
          <div className="flex gap-4">
            <div className="bg-white px-4 py-2 rounded-xl border border-gray-200 shadow-sm text-center min-w-[90px]">
              <span className="block text-2xl font-bold text-gray-900">{stats.total || 0}</span>
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">Total</span>
            </div>
            <div className="bg-emerald-50 px-4 py-2 rounded-xl border border-emerald-200 shadow-sm text-center min-w-[90px]">
              <span className="block text-2xl font-bold text-emerald-700">{stats.posted || 0}</span>
              <span className="text-xs font-bold text-emerald-600 uppercase tracking-wide">Posted</span>
            </div>
            <div className="bg-violet-50 px-4 py-2 rounded-xl border border-violet-200 shadow-sm text-center min-w-[90px]">
              <span className="block text-2xl font-bold text-violet-700">{stats.scheduled || 0}</span>
              <span className="text-xs font-bold text-violet-600 uppercase tracking-wide">Scheduled</span>
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2 mb-6 border-b border-gray-200 pb-4 overflow-x-auto">
        {['All', 'Posted', 'Scheduled', 'Drafts'].map(tab => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-6 py-2.5 rounded-full text-sm font-bold whitespace-nowrap transition-all ${filter === tab ? 'bg-gray-900 text-white shadow-md' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {filteredPosts.length === 0 ? (
        <div className="text-center py-24 bg-white rounded-2xl border border-gray-200 shadow-sm">
          <FileText className="mx-auto text-gray-300 mb-4" size={56} />
          <h3 className="text-xl font-bold text-gray-700">No posts yet</h3>
          <p className="text-gray-500 mt-2">Start writing your first post in the Writer Studio.</p>
        </div>
      ) : (
        <div className="space-y-4 relative">
          {filteredPosts.map(post => {
            const isExpanded = expandedId === post._id;
            const draftToShow = post.approvedText || post.selectedDraft || (post.drafts && post.drafts[0]) || post.draft1 || post.draft2 || post.draft3 || null;
            const title = post.userIdea || post.approvedText?.slice(0, 60) || post.selectedDraft?.slice(0, 60) || 'Untitled Thread';
            const scheduledAt = post.scheduled_at || post.scheduledAt;
            const postedAt = post.posted_at || post.postedAt;
            const tid = post.threadId || post.thread_id || '';
            const canSchedule = ['awaiting_approval', 'awaiting_feedback'].includes(post.status);
            const sched = scheduleData[post._id] || getDefaultSchedule();
            const isScheduling = scheduling === post._id;
            
            return (
              <div key={post._id} className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                <div className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-3 flex-wrap">
                      <StatusBadge status={post.status} />
                      <span className="text-xs text-gray-500 font-semibold flex items-center gap-1.5 bg-gray-50 px-2.5 py-1 rounded-md border border-gray-100">
                        <Calendar size={12} />
                        {new Date(post.created_at || post.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST
                      </span>
                    </div>
                    <h4 className="text-lg font-bold text-gray-900 truncate pr-4">
                       {title}
                    </h4>
                    <div className="text-sm font-medium text-gray-500 mt-1.5 flex items-center gap-4 flex-wrap">
                      <span>{(post.drafts?.length) || 0} Drafts</span>
                      <span className="text-gray-300">•</span>
                      <span>Thread: {tid.slice(0, 8)}...</span>
                      {scheduledAt && (
                        <>
                          <span className="text-gray-300">•</span>
                          <span className="text-violet-600 font-semibold">📅 Scheduled: {new Date(scheduledAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</span>
                        </>
                      )}
                      {postedAt && (
                        <>
                          <span className="text-gray-300">•</span>
                          <span className="text-emerald-600 font-semibold">✅ Posted: {new Date(postedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</span>
                        </>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    {draftToShow && (
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : post._id)}
                        className={`px-5 py-2.5 font-bold text-sm rounded-lg transition-colors flex items-center gap-2 ${isExpanded ? 'bg-linkedin/10 text-linkedin' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                      >
                        {isExpanded ? <><EyeOff size={16} /> Hide</> : <><Eye size={16} /> View Draft</>}
                      </button>
                    )}
                    <button
                      onClick={() => handleDelete(post._id)}
                      className="p-2.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Delete Thread"
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                </div>
                
                {isExpanded && draftToShow && (
                  <div className="bg-gray-50 border-t border-gray-100 p-6 animate-in slide-in-from-top-2">
                    <div className="relative group">
                      {editingId === post._id ? (
                        <div className="bg-white p-4 rounded-xl border-2 border-linkedin shadow-sm">
                          <textarea
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className="w-full h-48 text-sm text-gray-800 focus:outline-none resize-none"
                          />
                          <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-gray-100">
                            <button
                              onClick={() => setEditingId(null)}
                              className="px-4 py-2 text-sm font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors flex items-center gap-2"
                            >
                              <X size={16} /> Cancel
                            </button>
                            <button
                              onClick={() => handleSaveEdit(post)}
                              className="px-4 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-2"
                            >
                              <Check size={16} /> Save Changes
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-white px-6 py-5 rounded-xl border border-gray-200 whitespace-pre-wrap text-sm text-gray-800 leading-relaxed shadow-sm relative pr-12">
                          {draftToShow}
                          <button
                            onClick={() => {
                              setEditingId(post._id);
                              setEditContent(draftToShow);
                            }}
                            className="absolute top-4 right-4 p-2 text-gray-400 hover:text-linkedin hover:bg-linkedin/10 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                            title="Edit draft"
                          >
                            <Edit2 size={16} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Inline Schedule Controls for posts awaiting action */}
                    {canSchedule && (
                      <div className="mt-5 bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                        <h4 className="text-sm font-bold text-gray-800 mb-4 flex items-center gap-2">
                          <Rocket size={16} className="text-violet-600" />
                          Schedule or Post Now (IST)
                        </h4>
                        
                        <div className="flex flex-col sm:flex-row gap-4 items-end">
                          <div className="flex-1">
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
                              <Calendar size={13} className="text-linkedin" /> Date
                            </label>
                            <input
                              type="date"
                              min={new Date().toISOString().split('T')[0]}
                              value={sched.date}
                              onChange={(e) => updateScheduleField(post._id, 'date', e.target.value)}
                              className="w-full px-3 py-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-linkedin/50 text-sm"
                            />
                          </div>
                          <div className="flex-1">
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
                              <Clock size={13} className="text-linkedin" /> Time (IST)
                            </label>
                            <input
                              type="time"
                              value={sched.time}
                              onChange={(e) => updateScheduleField(post._id, 'time', e.target.value)}
                              className="w-full px-3 py-2.5 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-linkedin/50 text-sm"
                            />
                          </div>
                          <button
                            onClick={() => handleSchedulePost(post)}
                            disabled={isScheduling}
                            className="px-5 py-2.5 bg-violet-600 text-white font-bold rounded-lg hover:bg-violet-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors shadow-sm flex items-center gap-2 text-sm whitespace-nowrap"
                          >
                            {isScheduling ? 'Scheduling...' : <><Calendar size={15} /> Schedule</>}
                          </button>
                          <button
                            onClick={() => handlePostNow(post)}
                            disabled={isScheduling}
                            className="px-5 py-2.5 bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors shadow-sm flex items-center gap-2 text-sm whitespace-nowrap"
                          >
                            {isScheduling ? 'Posting...' : <><Send size={15} /> Post Now</>}
                          </button>
                        </div>
                        <p className="text-xs text-gray-400 mt-3">All times are in Indian Standard Time (IST / UTC+5:30)</p>
                      </div>
                    )}

                    {/* Resume buttons for other statuses */}
                    {post.status === 'generating' && (
                      <div className="mt-4 flex justify-end">
                        <button
                          onClick={() => handleResumeWorkflow(post)}
                          className="px-6 py-2.5 bg-violet-600 text-white font-bold rounded-xl hover:bg-violet-700 transition-colors shadow-sm flex items-center gap-2"
                        >
                          Resume in Writer Studio
                          <ArrowRight size={18} />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {hasMore && filteredPosts.length > 0 && filter === 'All' && (
        <div className="mt-10 flex justify-center">
          <button
            onClick={() => loadData(false)}
            disabled={loadingMore}
            className="px-8 py-3 bg-white border-2 border-gray-200 text-gray-700 font-bold rounded-xl hover:bg-gray-50 transition-colors shadow-sm disabled:opacity-50"
          >
            {loadingMore ? 'Loading...' : 'Load More Posts'}
          </button>
        </div>
      )}
    </div>
  );
}

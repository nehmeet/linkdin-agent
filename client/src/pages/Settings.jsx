import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { Shield, Key, CheckCircle, AlertCircle, Link as LinkIcon, Trash2, ChevronDown, ChevronUp, AlertTriangle, HelpCircle, ExternalLink } from 'lucide-react';
import { getAuthStatus, saveWebhookAuth, disconnect } from '../api/auth';
import LoadingSpinner from '../components/LoadingSpinner';

export default function Settings() {
  const [authStatus, setAuthStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [showTroubleshooting, setShowTroubleshooting] = useState(false);

  useEffect(() => {
    document.title = "LinkedIn Settings | LinkedIn Agent";
    fetchStatus();
  }, []);

  const fetchStatus = async () => {
    setLoading(true);
    try {
      const res = await getAuthStatus();
      setAuthStatus(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await disconnect();
      toast.success('Disconnected from Webhook.');
      await fetchStatus();
    } catch (err) {
      toast.error('Failed to disconnect: ' + err.message);
    }
  };

  const handleSaveWebhook = async () => {
    if (!webhookUrl || !webhookUrl.startsWith('http')) {
      toast.error('Please enter a valid Webhook URL starting with http.');
      return;
    }
    setSavingWebhook(true);
    try {
      await saveWebhookAuth({ webhook_url: webhookUrl });
      toast.success('Connected to Make.com Webhook!');
      setWebhookUrl('');
      await fetchStatus();
    } catch (err) {
      toast.error(err.message || 'Failed to save Webhook URL');
    } finally {
      setSavingWebhook(false);
    }
  };

  if (loading) {
    return (
      <div className="h-[80vh] flex items-center justify-center">
        <LoadingSpinner text="Fetching connection configuration..." />
      </div>
    );
  }

  const isConnected = authStatus?.connected === true || authStatus?.status === 'connected';

  return (
    <div className="max-w-4xl mx-auto p-8 animate-in fade-in duration-500 pb-32">
      <div className="mb-8 border-b border-gray-200 pb-6">
        <h1 className="text-3xl font-extrabold text-gray-900 flex items-center gap-3 tracking-tight">
          <Shield className="text-linkedin" size={32} />
          LinkedIn Connection
        </h1>
        <p className="text-gray-500 mt-2 text-lg">Securely connect your local agent to your LinkedIn profile via Make.com.</p>
        <p className="text-sm font-semibold text-emerald-600 mt-2 flex items-center gap-1.5 bg-emerald-50 w-max px-3 py-1 rounded-md">
          <Key size={14} /> Safe & Secure — No cookies to expire, 100% compliant with LinkedIn via Make.com.
        </p>
      </div>

      {/* Connection Status Banner */}
      <section className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm transition-all mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={`p-4 rounded-full ${isConnected ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
              {isConnected ? <CheckCircle size={28} /> : <AlertCircle size={28} />}
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">
                {isConnected ? 'Connection Active' : 'Not Connected'}
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                {isConnected 
                  ? `Authenticated via Make.com Webhook` 
                  : 'You must configure a Make.com webhook before you can publish posts.'}
              </p>
            </div>
          </div>
          {isConnected && (
            <button
              onClick={handleDisconnect}
              className="px-5 py-2.5 bg-red-50 text-red-600 font-semibold border border-red-200 rounded-lg hover:bg-red-100 transition-colors shadow-sm flex items-center gap-2"
            >
              <Trash2 size={16} /> Disconnect
            </button>
          )}
        </div>
      </section>

      {/* Configuration Section */}
      {!isConnected && (
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-8">
          <div className="p-8">
            <div className="space-y-6 animate-in slide-in-from-bottom-2 fade-in">
              <div className="space-y-5">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Make.com Webhook URL</label>
                  <input
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://hook.eu1.make.com/..."
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-linkedin/50 focus:bg-white transition-colors"
                  />
                </div>
                
                <button
                  onClick={handleSaveWebhook}
                  disabled={savingWebhook || !webhookUrl}
                  className="w-full py-3.5 bg-linkedin text-white font-bold rounded-xl hover:bg-linkedin-dark disabled:bg-gray-300 disabled:cursor-not-allowed transition-all shadow-md flex items-center justify-center gap-2 mt-4"
                >
                  {savingWebhook ? <LoadingSpinner text="" /> : <><LinkIcon size={18} /> Connect Make.com Webhook</>}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Step-by-Step Setup Guide */}
      <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-8">
        <button
          onClick={() => setShowGuide(!showGuide)}
          className="w-full p-6 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-100 text-blue-600 rounded-lg">
              <HelpCircle size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">Complete Setup Guide</h3>
              <p className="text-sm text-gray-500">Step-by-step instructions to connect Make.com with LinkedIn</p>
            </div>
          </div>
          {showGuide ? <ChevronUp size={20} className="text-gray-400" /> : <ChevronDown size={20} className="text-gray-400" />}
        </button>

        {showGuide && (
          <div className="px-6 pb-6 border-t border-gray-100 pt-6 space-y-6">
            {/* Step 1 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 bg-linkedin text-white rounded-full flex items-center justify-center font-bold text-sm">1</div>
              <div className="flex-1">
                <h4 className="font-bold text-gray-900 mb-1">Create a Make.com Account</h4>
                <p className="text-sm text-gray-600 leading-relaxed">
                  Go to <a href="https://www.make.com/en/register" target="_blank" rel="noopener noreferrer" className="text-linkedin font-semibold hover:underline inline-flex items-center gap-1">make.com <ExternalLink size={12} /></a> and 
                  sign up for a free account. The free plan gives you 1,000 operations/month, which is more than enough for posting.
                </p>
              </div>
            </div>

            {/* Step 2 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 bg-linkedin text-white rounded-full flex items-center justify-center font-bold text-sm">2</div>
              <div className="flex-1">
                <h4 className="font-bold text-gray-900 mb-1">Create a New Scenario</h4>
                <p className="text-sm text-gray-600 leading-relaxed">
                  Click <strong>"Create a new scenario"</strong> from the dashboard. A scenario is a workflow that connects two or more apps together.
                </p>
              </div>
            </div>

            {/* Step 3 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 bg-linkedin text-white rounded-full flex items-center justify-center font-bold text-sm">3</div>
              <div className="flex-1">
                <h4 className="font-bold text-gray-900 mb-1">Add a Webhook Module (Trigger)</h4>
                <p className="text-sm text-gray-600 leading-relaxed mb-2">
                  Click the <strong>"+"</strong> button → Search for <strong>"Webhooks"</strong> → Select <strong>"Custom webhook"</strong>.
                </p>
                <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-700 border border-gray-200">
                  <p>• Click <strong>"Add"</strong> to create a new webhook</p>
                  <p>• Name it something like <strong>"LinkedIn Agent"</strong></p>
                  <p>• Click <strong>"Save"</strong></p>
                  <p>• A URL will appear — <strong>copy it!</strong> This is what you'll paste above.</p>
                </div>
              </div>
            </div>

            {/* Step 4 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 bg-linkedin text-white rounded-full flex items-center justify-center font-bold text-sm">4</div>
              <div className="flex-1">
                <h4 className="font-bold text-gray-900 mb-1">Add the LinkedIn Module (Action)</h4>
                <p className="text-sm text-gray-600 leading-relaxed mb-2">
                  Click the <strong>"+"</strong> after the Webhook module → Search for <strong>"LinkedIn"</strong> → Select <strong>"Create a User Text Post"</strong>.
                </p>
                <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-700 border border-gray-200 space-y-1">
                  <p>• <strong>Connection:</strong> Click "Add" and sign in with your LinkedIn account</p>
                  <p>• <strong>Content:</strong> Click in the field → Select <code className="bg-gray-200 px-1.5 py-0.5 rounded text-xs font-mono">text</code> from the Webhook data panel on the left</p>
                  <p>• <strong>Visibility:</strong> Select "Anyone" (public post)</p>
                  <p>• Click <strong>"OK"</strong> or <strong>"Save"</strong></p>
                </div>
              </div>
            </div>

            {/* Step 5 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 bg-linkedin text-white rounded-full flex items-center justify-center font-bold text-sm">5</div>
              <div className="flex-1">
                <h4 className="font-bold text-gray-900 mb-1">Activate the Scenario</h4>
                <p className="text-sm text-gray-600 leading-relaxed mb-2">
                  This is the most important step! Without this, posts will queue up but never actually get posted.
                </p>
                <div className="bg-amber-50 rounded-lg p-3 text-sm text-amber-800 border border-amber-200 space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5"><AlertTriangle size={14} /> Critical Steps:</p>
                  <p>1. Click <strong>"Run once"</strong> (green play button at bottom-left) to test</p>
                  <p>2. Set scheduling to <strong>"Immediately as data arrives"</strong> (toggle at the bottom)</p>
                  <p>3. Turn <strong>ON the main scenario toggle</strong> — this is the big switch at the bottom-left of the scenario editor. Without this, incoming data gets queued but never processed!</p>
                </div>
              </div>
            </div>

            {/* Step 6 */}
            <div className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 bg-emerald-600 text-white rounded-full flex items-center justify-center font-bold text-sm">✓</div>
              <div className="flex-1">
                <h4 className="font-bold text-gray-900 mb-1">Paste the Webhook URL Here</h4>
                <p className="text-sm text-gray-600 leading-relaxed">
                  Come back to this page, paste the webhook URL in the input above, and click <strong>"Connect"</strong>. 
                  Your agent will now automatically publish posts to your LinkedIn through Make.com!
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Troubleshooting Section */}
      <section className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-8">
        <button
          onClick={() => setShowTroubleshooting(!showTroubleshooting)}
          className="w-full p-6 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-100 text-amber-600 rounded-lg">
              <AlertTriangle size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">Troubleshooting</h3>
              <p className="text-sm text-gray-500">Common issues and how to fix them</p>
            </div>
          </div>
          {showTroubleshooting ? <ChevronUp size={20} className="text-gray-400" /> : <ChevronDown size={20} className="text-gray-400" />}
        </button>

        {showTroubleshooting && (
          <div className="px-6 pb-6 border-t border-gray-100 pt-6 space-y-5">
            {/* Issue 1 */}
            <div className="bg-red-50 border border-red-100 rounded-xl p-5">
              <h4 className="font-bold text-red-900 mb-2">❌ "Posts show as Posted but don't appear on LinkedIn"</h4>
              <p className="text-sm text-red-800 mb-3">
                This is the most common issue. It means our app successfully sent the post to Make.com (which returns 200 OK), 
                but Make.com didn't forward it to LinkedIn.
              </p>
              <div className="text-sm text-red-800 space-y-1.5 bg-white/60 p-3 rounded-lg">
                <p className="font-semibold">Fix:</p>
                <p>1. Open your Make.com scenario</p>
                <p>2. Check if the <strong>scenario toggle is ON</strong> (bottom-left of the editor)</p>
                <p>3. If it's OFF, messages are being queued but not processed — turn it ON</p>
                <p>4. Set scheduling to <strong>"Immediately as data arrives"</strong></p>
                <p>5. Click <strong>"Run once"</strong> to process any queued messages</p>
              </div>
            </div>

            {/* Issue 2 */}
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-5">
              <h4 className="font-bold text-amber-900 mb-2">⚠️ "Posts are stuck in queue on Make.com"</h4>
              <p className="text-sm text-amber-800 mb-3">
                When the scenario toggle is OFF, Make.com accepts webhook data into a queue but never processes it. 
                Your posts pile up without being sent to LinkedIn.
              </p>
              <div className="text-sm text-amber-800 space-y-1.5 bg-white/60 p-3 rounded-lg">
                <p className="font-semibold">Fix:</p>
                <p>1. Turn ON the scenario toggle</p>
                <p>2. Click <strong>"Run once"</strong> — this processes one queued item</p>
                <p>3. If many items are queued, keep clicking "Run once" or wait — the scenario will process them automatically once active</p>
                <p>4. To clear the queue: Click the Webhook module → three dots (⋯) → <strong>"Reset queue"</strong></p>
              </div>
            </div>

            {/* Issue 3 */}
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-5">
              <h4 className="font-bold text-blue-900 mb-2">🔑 "LinkedIn connection expired on Make.com"</h4>
              <p className="text-sm text-blue-800 mb-3">
                LinkedIn OAuth tokens can expire after a few months. If the LinkedIn module shows a red error, your connection may need re-authorization.
              </p>
              <div className="text-sm text-blue-800 space-y-1.5 bg-white/60 p-3 rounded-lg">
                <p className="font-semibold">Fix:</p>
                <p>1. Go to Make.com → <strong>Connections</strong> (left sidebar)</p>
                <p>2. Find your LinkedIn connection</p>
                <p>3. Click <strong>"Reauthorize"</strong> and sign in again</p>
                <p>4. Go back to your scenario and run it again</p>
              </div>
            </div>

            {/* Issue 4 */}
            <div className="bg-violet-50 border border-violet-100 rounded-xl p-5">
              <h4 className="font-bold text-violet-900 mb-2">🚫 "Webhook error 404: Not found"</h4>
              <p className="text-sm text-violet-800 mb-3">
                This means the webhook URL saved here is invalid or has been deleted from Make.com.
              </p>
              <div className="text-sm text-violet-800 space-y-1.5 bg-white/60 p-3 rounded-lg">
                <p className="font-semibold">Fix:</p>
                <p>1. Go to Make.com and open your scenario</p>
                <p>2. Click on the Webhook module and copy the URL</p>
                <p>3. Come back here, click <strong>"Disconnect"</strong>, then paste the correct URL and reconnect</p>
              </div>
            </div>

            {/* Issue 5 */}
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-5">
              <h4 className="font-bold text-gray-900 mb-2">⏱️ "Scheduled post didn't publish at the right time"</h4>
              <p className="text-sm text-gray-700 mb-3">
                Our scheduler checks for due posts every 15 seconds. Ensure the background worker is running.
              </p>
              <div className="text-sm text-gray-700 space-y-1.5 bg-white/60 p-3 rounded-lg">
                <p className="font-semibold">Fix:</p>
                <p>1. Check your terminal — you should see a yellow <strong>[WORKER]</strong> label in the logs</p>
                <p>2. If there's no WORKER, restart the app with <code className="bg-gray-200 px-1.5 py-0.5 rounded text-xs font-mono">./start.sh</code></p>
                <p>3. The worker polls every 15 seconds — your post will be published within 15 seconds of the scheduled time</p>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

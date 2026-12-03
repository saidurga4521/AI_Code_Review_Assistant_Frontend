import { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { extractErrorDetail, isRateLimitError } from '../api/client';
import { repoService } from '../api/repoService';
import { reviewService } from '../api/reviewService';
import { feedbackService } from '../api/feedbackService';
import { setActiveRepo, triggerIndexRepository, deleteRepository, syncRepoItem } from '../store/repoSlice';
import {
  SeverityBadge,
  StatusBadge,
  ConnectionBadge,
  VisibilityBadge,
} from '../components/common/Badge';
import DiffViewer from '../components/code/DiffViewer';
import FeedbackWidget from '../components/common/FeedbackWidget';
import Modal from '../components/common/Modal';
import MarkdownMessage from '../components/common/MarkdownMessage';
import {
  ArrowLeft,
  GitBranch,
  ExternalLink,
  Cpu,
  MessageSquare,
  ShieldAlert,
  Layers,
  BarChart3,
  Send,
  Sparkles,
  CheckCircle2,
  Loader2,
  FileCode2,
  Clock,
  RefreshCw,
  Copy,
  Check,
  Trash2,
} from 'lucide-react';
import GitHubIcon from '../components/common/GitHubIcon';

const INITIAL_WELCOME_MESSAGE = {
  role: 'assistant',
  text: 'Hello! I have indexed your repository AST. Ask me anything about your architecture, authentication, API routes, or database models.',
  evidence: [],
};

export default function RepoDetail() {
  const { repoId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { repositories } = useSelector((state) => state.repos);

  // Current repo state
  const [repo, setRepo] = useState(null);
  const [loadingRepo, setLoadingRepo] = useState(true);
  const [activeTab, setActiveTab] = useState('qa'); // 'qa' | 'review' | 'chunks' | 'stats'
  const [isDeleting, setIsDeleting] = useState(false);

  // Index Modal
  const [isIndexOpen, setIsIndexOpen] = useState(false);
  const [repoPathInput, setRepoPathInput] = useState('');
  const [showLocalPathOverride, setShowLocalPathOverride] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [pollingTimedOut, setPollingTimedOut] = useState(false);

  // --- TAB 1: CODEBASE Q&A STATE ---
  const [qaQuery, setQaQuery] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaMessages, setQaMessages] = useState([INITIAL_WELCOME_MESSAGE]);
  const [activeEvidenceModal, setActiveEvidenceModal] = useState(null);
  const [copiedMsgIdx, setCopiedMsgIdx] = useState(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const messagesEndRef = useRef(null);

  // --- TAB 2: PR REVIEW STATE ---
  const [reviewForm, setReviewForm] = useState({
    diff_text: '',
    pr_number: 42,
    commit_sha: 'a1b2c3d4',
  });
  const [submittingReview, setSubmittingReview] = useState(false);
  const [currentReview, setCurrentReview] = useState(null);
  const [reviewHistory, setReviewHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // --- TAB 3: CHUNKS STATE ---
  const [chunks, setChunks] = useState([]);
  const [loadingChunks, setLoadingChunks] = useState(false);

  // --- TAB 4: FEEDBACK STATS ---
  const [stats, setStats] = useState(null);

  // 1. Fetch Repository Details
  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      setLoadingRepo(true);
      setPollingTimedOut(false);
      setCurrentReview(null);
      setReviewHistory([]);
      setChunks([]);
      try {
        const repoData = await repoService.getRepositoryById(repoId);
        if (!cancelled) {
          setRepo(repoData);
          dispatch(setActiveRepo(repoData));
        }
      } catch {
        const matched = repositories.find((r) => String(r.id) === String(repoId));
        if (matched && !cancelled) {
          setRepo(matched);
          dispatch(setActiveRepo(matched));
        }
      } finally {
        if (!cancelled) setLoadingRepo(false);
      }

      try {
        const statsData = await feedbackService.getFeedbackStats(repoId);
        if (!cancelled) setStats(statsData);
      } catch {
        // stats might not exist yet
      }
    }
    loadData();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repoId, dispatch]);

  // 2. Poll live indexing status every 5 seconds while INDEXING (max 12 attempts = 60s)
  useEffect(() => {
    if (repo?.status !== 'INDEXING') return;

    let attempts = 0;
    const maxAttempts = 12;

    const intervalId = setInterval(async () => {
      attempts += 1;
      try {
        const freshRepo = await repoService.getRepositoryById(repoId);
        setRepo(freshRepo);
        dispatch(syncRepoItem(freshRepo));
        if (freshRepo.status !== 'INDEXING') {
          setPollingTimedOut(false);
          clearInterval(intervalId);
          return;
        }
      } catch (err) {
        console.warn('Failed to poll indexing status:', err);
      }

      if (attempts >= maxAttempts) {
        clearInterval(intervalId);
        setPollingTimedOut(true);
      }
    }, 5000);

    return () => clearInterval(intervalId);
  }, [repo?.status, repoId, dispatch]);

  // 3. Auto-scroll chat thread when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [qaMessages, qaLoading]);

  const handleSelectReview = async (rev) => {
    setCurrentReview(rev);
    if (!Array.isArray(rev?.findings) && rev?.id) {
      try {
        const fullReview = await reviewService.getReviewById(rev.id);
        setCurrentReview(fullReview);
      } catch (err) {
        console.warn('Failed to load full review details:', err);
      }
    }
  };

  // Load Review History
  const loadReviewHistory = async () => {
    setLoadingHistory(true);
    try {
      const data = await reviewService.getReviewsByRepo(repoId);
      setReviewHistory(data || []);
      if (data && data.length > 0) {
        await handleSelectReview(data[0]);
      }
    } catch (err) {
      console.warn('Failed to fetch review history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  // Load Chunks
  const loadChunks = async () => {
    setLoadingChunks(true);
    try {
      const data = await repoService.getRepositoryChunks(repoId);
      setChunks(data || []);
    } catch (err) {
      console.warn('Failed to load chunks:', err);
    } finally {
      setLoadingChunks(false);
    }
  };

  // Load Stats
  const loadStats = async () => {
    try {
      const data = await feedbackService.getFeedbackStats(repoId);
      setStats(data);
    } catch {
      // stats might not exist yet
    }
  };

  // Switch tabs
  const handleTabChange = (tab) => {
    setActiveTab(tab);
    if (tab === 'review' && reviewHistory.length === 0) {
      loadReviewHistory();
    } else if (tab === 'chunks' && chunks.length === 0) {
      loadChunks();
    } else if (tab === 'stats') {
      loadStats();
    }
  };

  const handleOpenIndexModal = () => {
    setRepoPathInput('');
    setShowLocalPathOverride(!(repo?.connection_status === 'CONNECTED' || repo?.clone_url));
    setIsIndexOpen(true);
  };

  // Trigger Index
  const handleTriggerIndex = async (e) => {
    e.preventDefault();
    if (!repo) return;

    setIsIndexing(true);
    setPollingTimedOut(false);
    try {
      const result = await dispatch(triggerIndexRepository({
        repoId: repo.id,
        repoPath: repoPathInput.trim(),
      })).unwrap();
      const nextStatus = result?.data?.status || 'INDEXING';
      setIsIndexOpen(false);
      setRepo((prev) => (prev ? { ...prev, status: nextStatus } : prev));
    } catch (err) {
      if (!isRateLimitError(err)) {
        toast.error(typeof err === 'string' ? err : 'Indexing failed. Please try again.');
      }
    } finally {
      setIsIndexing(false);
    }
  };

  const handleCheckStatus = async () => {
    try {
      const freshRepo = await repoService.getRepositoryById(repoId);
      setRepo(freshRepo);
      dispatch(syncRepoItem(freshRepo));
      if (freshRepo.status !== 'INDEXING') {
        setPollingTimedOut(false);
      }
    } catch (err) {
      console.warn('Failed to check repository status:', err);
    }
  };

  const handleDeleteRepo = async () => {
    if (!repo) return;
    if (!window.confirm(`Delete repository "${repo.name}"? This cannot be undone.`)) {
      return;
    }

    setIsDeleting(true);
    try {
      await dispatch(deleteRepository(repo.id)).unwrap();
      toast.success(`Deleted "${repo.name}".`);
      navigate('/');
    } catch (err) {
      if (!isRateLimitError(err)) {
        toast.error(typeof err === 'string' ? err : 'Failed to delete repository.');
      }
      setIsDeleting(false);
    }
  };

  // Shared Q&A submit helper (used by both form and Suggested Inquiries)
  const submitQuery = async (queryText) => {
    const trimmed = queryText?.trim();
    if (!trimmed || qaLoading) return;

    const userMessage = { role: 'user', text: trimmed };
    setQaMessages((prev) => [...prev, userMessage]);
    setQaQuery('');
    setQaLoading(true);

    try {
      const res = await repoService.askRepository(repoId, trimmed);
      setQaMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer || 'No direct answer returned.',
          evidence: res.evidence || [],
        },
      ]);
    } catch (err) {
      const detailText = extractErrorDetail(err);
      const friendlyMessage = isRateLimitError(err)
        ? 'API rate limit reached (429). Please wait a moment before asking another question.'
        : detailText && !detailText.trim().startsWith('{')
        ? `Error processing query: ${detailText}`
        : `Error processing query: ${err.message || 'Request failed.'}`;

      setQaMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: friendlyMessage,
          isError: true,
        },
      ]);
    } finally {
      setQaLoading(false);
    }
  };

  // Handle Q&A Form Submit
  const handleSendQuery = async (e) => {
    e.preventDefault();
    await submitQuery(qaQuery);
  };

  const handleClearChat = () => {
    setQaMessages([INITIAL_WELCOME_MESSAGE]);
    setCopiedMsgIdx(null);
  };

  const handleCopyAnswer = (text, idx) => {
    navigator.clipboard.writeText(text || '');
    setCopiedMsgIdx(idx);
    setTimeout(() => setCopiedMsgIdx(null), 2000);
  };

  const handleCopySnippet = (text) => {
    navigator.clipboard.writeText(text || '');
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2000);
  };

  // Handle PR Review Submission
  const handleSubmitPRReview = async (e) => {
    e.preventDefault();
    if (!reviewForm.diff_text.trim()) return;

    setSubmittingReview(true);
    try {
      const res = await reviewService.submitReview(repoId, {
        diff_text: reviewForm.diff_text,
        pr_number: Number(reviewForm.pr_number) || 1,
        commit_sha: reviewForm.commit_sha || 'main',
      });
      setCurrentReview(res);
      setReviewHistory((prev) => [res, ...prev]);
    } catch (err) {
      if (!isRateLimitError(err)) {
        const detailText = extractErrorDetail(err);
        const msg =
          detailText && !detailText.trim().startsWith('{')
            ? detailText
            : err.message || 'Review submission failed.';
        toast.error(`Review submission failed: ${msg}`);
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  // Quick Sample Diff Loader
  const handleLoadSampleDiff = () => {
    setReviewForm({
      pr_number: 42,
      commit_sha: 'e4d8a1c',
      diff_text: `diff --git a/src/auth/token_service.py b/src/auth/token_service.py
index 4a12b3..9f88e2 100644
--- a/src/auth/token_service.py
+++ b/src/auth/token_service.py
@@ -25,5 +25,5 @@ def verify_jwt(token: str):
-    token_cache.set(token, True)
+    token_cache.set(token, True, ex=TOKEN_TTL_SECONDS)
     return jwt.decode(token, SECRET_KEY, algorithms=["HS256"])`,
    });
  };

  if (loadingRepo && !repo) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
      </div>
    );
  }

  const currentStatus = repo?.status || 'UNINDEXED';

  return (
    <div className="space-y-6">
      
      {/* Top Breadcrumb & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-surface-border">
        <div className="space-y-1">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Dashboard</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-white tracking-tight">
              {repo?.name || `Repository #${repoId}`}
            </h1>
            <StatusBadge status={currentStatus} />
            {repo?.connection_status && (
              <ConnectionBadge status={repo.connection_status} />
            )}
            {(repo?.github_repo_id || typeof repo?.is_private === 'boolean') && (
              <VisibilityBadge isPrivate={Boolean(repo?.is_private)} />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 font-mono pt-1">
            <span className="flex items-center gap-1">
              <GitBranch className="h-3.5 w-3.5 text-slate-500" />
              {repo?.default_branch || 'main'}
            </span>
            {repo?.connection_status === 'CONNECTED' && (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <GitHubIcon className="h-3.5 w-3.5" />
                Auto-Review Enabled (PR &amp; Push)
              </span>
            )}
            {repo?.clone_url && (
              <a
                href={repo.clone_url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-indigo-400 hover:underline"
              >
                <span>GitHub Source</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          {stats && (
            <div className="hidden lg:flex items-center gap-2 rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs font-mono">
              <span className="text-slate-400">Precision:</span>
              <span className="text-emerald-400 font-bold">{stats.precision_rate_percentage || 0}%</span>
            </div>
          )}

          <button
            onClick={handleOpenIndexModal}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900 border border-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-indigo-500/50 hover:text-white transition-colors"
          >
            {currentStatus === 'INDEXING' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
            ) : (
              <Cpu className="h-3.5 w-3.5 text-indigo-400" />
            )}
            <span>
              {currentStatus === 'INDEXING'
                ? 'Retry Indexing'
                : currentStatus === 'READY'
                ? 'Re-index AST'
                : 'Trigger Indexing'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDeleteRepo}
            disabled={isDeleting}
            title="Delete repository"
            className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50 transition-colors"
          >
            {isDeleting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Live Indexing Progress Banner */}
      {currentStatus === 'INDEXING' && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <div className="flex items-center gap-2.5">
            <Loader2 className="h-4 w-4 animate-spin text-amber-400 shrink-0" />
            {pollingTimedOut ? (
              <span>
                <strong className="text-white">Indexing check paused after 60s.</strong>{' '}
                If background indexing is still stalled, click <strong>Retry Indexing</strong> or refresh status manually.
              </span>
            ) : (
              <span>
                <strong className="text-white">Indexing &amp; generating embeddings...</strong>{' '}
                Auto-checking status every 5 seconds (up to 60s).
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCheckStatus}
              className="rounded-lg border border-amber-500/30 bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:text-white transition-colors"
            >
              Check Status
            </button>
            <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 font-mono text-[10px] text-amber-300 animate-pulse">
              INDEXING
            </span>
          </div>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="flex items-center gap-1 border-b border-surface-border overflow-x-auto pb-px">
        <button
          onClick={() => handleTabChange('qa')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-all ${
            activeTab === 'qa'
              ? 'border-indigo-500 text-indigo-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          <span>Codebase Q&A (RAG)</span>
        </button>

        <button
          onClick={() => handleTabChange('review')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-all ${
            activeTab === 'review'
              ? 'border-indigo-500 text-indigo-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          <span>PR Review & Security Audit</span>
        </button>

        <button
          onClick={() => handleTabChange('chunks')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-all ${
            activeTab === 'chunks'
              ? 'border-indigo-500 text-indigo-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>AST Chunks</span>
        </button>

        <button
          onClick={() => handleTabChange('stats')}
          className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-all ${
            activeTab === 'stats'
              ? 'border-indigo-500 text-indigo-400 font-semibold'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>Model Telemetry</span>
        </button>
      </div>

      {/* ================= TAB 1: CODEBASE Q&A (RAG) ================= */}
      {activeTab === 'qa' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          
          {/* Main Chat Thread */}
          <div className="lg:col-span-3 flex flex-col h-[620px] rounded-2xl border border-surface-border bg-surface-card/60 backdrop-blur-md overflow-hidden">

            {/* Chat Header */}
            <div className="flex items-center justify-between border-b border-surface-border bg-slate-900/60 px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                <span className="font-semibold text-white">Codebase RAG Assistant</span>
                <span className="hidden sm:inline text-[11px] font-mono text-slate-500">
                  • {currentStatus === 'READY' ? 'AST Grounded' : currentStatus}
                </span>
              </div>

              <button
                type="button"
                onClick={handleClearChat}
                disabled={qaMessages.length <= 1 && !qaLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-[11px] text-slate-400 hover:text-rose-300 hover:border-rose-500/30 disabled:opacity-40 transition-colors"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear Chat</span>
              </button>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {qaMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl p-4 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white shadow-md'
                        : msg.isError
                        ? 'bg-rose-950/40 border border-rose-900/50 text-rose-300'
                        : 'bg-slate-900/80 border border-slate-800 text-slate-200 shadow-md'
                    }`}
                  >
                    {/* Assistant Header + Copy Answer */}
                    {msg.role === 'assistant' && (
                      <div className="flex items-center justify-between gap-4 mb-2.5 pb-2 border-b border-slate-800/80">
                        <div className="flex items-center gap-1.5 text-indigo-400 font-semibold text-[11px] font-mono">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Codebase Intelligence</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyAnswer(msg.text, idx)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950/70 px-2 py-0.5 text-[10px] font-mono text-slate-400 hover:text-white hover:border-slate-700 transition-colors"
                        >
                          {copiedMsgIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              <span className="text-emerald-400">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copy Answer</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {msg.role === 'assistant' && !msg.isError ? (
                      <MarkdownMessage content={msg.text} />
                    ) : (
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    )}

                    {/* Citations / Evidence Badges */}
                    {msg.evidence && msg.evidence.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-800 space-y-1.5">
                        <div className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                          Grounding Evidence (AST Chunks):
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.evidence.map((ev, evIdx) => (
                            <button
                              key={evIdx}
                              onClick={() => {
                                setCopiedSnippet(false);
                                setActiveEvidenceModal(ev);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[11px] font-mono text-indigo-300 hover:bg-indigo-500/20 transition-colors"
                            >
                              <FileCode2 className="h-3 w-3" />
                              <span className="truncate max-w-[150px]">{ev.file_path}</span>
                              <span className="text-slate-400">
                                L{ev.start_line}-L{ev.end_line}
                              </span>
                              {ev.similarity_score && (
                                <span className="rounded bg-indigo-900/60 px-1 text-[9px] text-emerald-400">
                                  {Math.round(ev.similarity_score * 100)}%
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {qaLoading && (
                <div className="flex items-center gap-2 rounded-xl bg-slate-900/80 border border-slate-800 p-3 text-xs text-indigo-400 w-fit animate-pulse">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Scanning AST semantic embeddings...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Input Bar */}
            <form onSubmit={handleSendQuery} className="p-3 border-t border-surface-border bg-slate-900/60 flex items-center gap-2">
              <input
                type="text"
                placeholder={
                  currentStatus === 'READY'
                    ? 'Ask questions about codebase architecture, auth, or functions...'
                    : currentStatus === 'INDEXING'
                    ? 'Indexing & generating embeddings... Q&A will be ready shortly.'
                    : 'Warning: Repo is not indexed yet. Index it first for grounded answers.'
                }
                value={qaQuery}
                onChange={(e) => setQaQuery(e.target.value)}
                className="flex-1 rounded-xl border border-surface-border bg-slate-950 px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={qaLoading || !qaQuery.trim()}
                className="flex items-center justify-center h-10 w-10 rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-500 disabled:opacity-50 transition-colors"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>

          </div>

          {/* Right Sidebar: Quick Prompts & Grounding Info */}
          <div className="space-y-4">
            
            <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider">
                  Suggested Inquiries
                </h3>
                <span className="text-[10px] font-mono text-indigo-400">1-Click Ask</span>
              </div>
              <div className="space-y-1.5">
                {[
                  'How does authentication and token verification work?',
                  'Where are database models and migrations defined?',
                  'Explain the data flow from routes to services.',
                  'Are there any exposed credentials or hardcoded keys?',
                ].map((promptText, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={qaLoading}
                    onClick={() => submitQuery(promptText)}
                    className="w-full text-left rounded-xl border border-slate-800/80 bg-slate-900/40 p-2.5 text-xs text-slate-300 hover:border-indigo-500/40 hover:bg-slate-900 hover:text-white disabled:opacity-50 transition-colors leading-relaxed"
                  >
                    {promptText}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-4 text-xs space-y-2 text-slate-400">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>Zero Hallucination Guarantee</span>
              </div>
              <p className="leading-relaxed">
                Answers are synthesized strictly from retrieved AST chunks. Every answer provides source line ranges that point directly to your files.
              </p>
            </div>

          </div>

        </div>
      )}

      {/* ================= TAB 2: PR REVIEW & AUDIT ================= */}
      {activeTab === 'review' && (
        <div className="space-y-6">

          {/* Automatic GitHub Webhook Reviews Banner */}
          {repo?.connection_status === 'CONNECTED' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs">
              <div className="flex items-start sm:items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                  <GitHubIcon className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-semibold text-emerald-300">
                    Automatic Background PR &amp; Push Reviews Active
                  </div>
                  <p className="text-slate-300/90 mt-0.5">
                    New pull requests and commits pushed to <span className="font-mono text-white">{repo.name}</span> are automatically audited and saved to Review History below.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={loadReviewHistory}
                disabled={loadingHistory}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-slate-900 disabled:opacity-50 shrink-0 self-start sm:self-auto"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
                <span>{loadingHistory ? 'Refreshing...' : 'Refresh Reviews'}</span>
              </button>
            </div>
          )}

          {/* Submission Box */}
          <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-5 backdrop-blur-md space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Submit Pull Request Diff for Security Audit</h3>
                <p className="text-xs text-slate-400">Runs AST pattern checks, detects CWE vulnerabilities, and stages suggested patches.</p>
              </div>

              <button
                type="button"
                onClick={handleLoadSampleDiff}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-mono underline underline-offset-4 self-start sm:self-auto"
              >
                Load Sample Vulnerable Diff
              </button>
            </div>

            <form onSubmit={handleSubmitPRReview} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">PR Number</label>
                  <input
                    type="number"
                    value={reviewForm.pr_number}
                    onChange={(e) => setReviewForm({ ...reviewForm, pr_number: e.target.value })}
                    className="w-full rounded-xl border border-surface-border bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Commit SHA</label>
                  <input
                    type="text"
                    value={reviewForm.commit_sha}
                    onChange={(e) => setReviewForm({ ...reviewForm, commit_sha: e.target.value })}
                    className="w-full rounded-xl border border-surface-border bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Git Unified Diff Text</label>
                <textarea
                  rows={6}
                  required
                  placeholder="Paste git diff output here (diff --git a/... b/...)"
                  value={reviewForm.diff_text}
                  onChange={(e) => setReviewForm({ ...reviewForm, diff_text: e.target.value })}
                  className="w-full rounded-xl border border-surface-border bg-slate-950 p-3 text-xs text-white font-mono focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-500 disabled:opacity-50"
              >
                {submittingReview ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Auditing Diff with AI...</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="h-4 w-4" />
                    <span>Run PR Review & Security Audit</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Active Review Results */}
          {currentReview && (
            <div className="space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between p-4 rounded-xl border border-surface-border bg-slate-900/60">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">Review Summary</span>
                    <SeverityBadge level={currentReview.risk_level || 'LOW'} />
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                    {currentReview.summary || 'Audit completed without summary.'}
                  </p>
                </div>
                <div className="text-right text-xs text-slate-400 font-mono">
                  <div>Findings: {currentReview.findings?.length || 0}</div>
                  <div className="text-[10px] text-slate-500">ID: #{currentReview.id}</div>
                </div>
              </div>

              {/* Findings List */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Categorized Findings ({currentReview.findings?.length || 0})
                </h4>

                {(!currentReview.findings || currentReview.findings.length === 0) && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-8 text-center text-xs text-emerald-400">
                    <CheckCircle2 className="mx-auto h-6 w-6 mb-2" />
                    <span>No vulnerabilities or bugs detected in this diff. Clean code!</span>
                  </div>
                )}

                {currentReview.findings?.map((finding, idx) => (
                  <div
                    key={finding.id || idx}
                    className="rounded-2xl border border-surface-border bg-surface-card/80 p-5 shadow-lg space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                      <div className="flex items-center gap-2">
                        <SeverityBadge level={finding.severity || finding.risk_level} />
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-mono text-indigo-300">
                          {finding.category || 'SECURITY'}
                        </span>
                        <span className="text-xs font-medium text-white truncate max-w-md">
                          {finding.title || finding.description}
                        </span>
                      </div>

                      {finding.file_path && (
                        <span className="text-xs font-mono text-slate-400">
                          {finding.file_path}:{finding.line_number || '1'}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {finding.explanation || finding.description}
                    </p>

                    {/* Suggested Diff Patch */}
                    {finding.suggested_diff && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                          Suggested Remediation Diff:
                        </span>
                        <DiffViewer diffText={finding.suggested_diff} title="Suggested Patch" />
                      </div>
                    )}

                    {/* Developer Feedback Loop */}
                    <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                      <FeedbackWidget
                        findingId={finding.id || idx + 1}
                        onFeedbackSubmitted={loadStats}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Review History List */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Review History ({reviewHistory.length})
              </h4>
              <button
                type="button"
                onClick={loadReviewHistory}
                disabled={loadingHistory}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${loadingHistory ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {reviewHistory.length === 0 && !loadingHistory ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-6 text-center text-xs text-slate-400">
                No reviews recorded yet. {repo?.connection_status === 'CONNECTED'
                  ? 'Open a PR or push a commit on GitHub, or run a manual diff audit above.'
                  : 'Run a manual diff audit above to inspect AI findings.'}
              </div>
            ) : (
              <div className="space-y-2">
                {reviewHistory.map((rev) => (
                  <button
                    key={rev.id}
                    onClick={() => handleSelectReview(rev)}
                    className={`w-full text-left rounded-xl border p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                      currentReview?.id === rev.id
                        ? 'border-indigo-500/50 bg-indigo-500/10'
                        : 'border-slate-800 bg-slate-900/40 hover:bg-slate-900/80 text-slate-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <Clock className="h-4 w-4 text-slate-500 shrink-0" />
                      <span className="font-semibold text-white">Review #{rev.id}</span>
                      {rev.pr_number && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                          PR #{rev.pr_number}
                        </span>
                      )}
                      {rev.commit_sha && (
                        <span className="rounded bg-slate-950 border border-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          {rev.commit_sha.slice(0, 7)}
                        </span>
                      )}
                      <SeverityBadge level={rev.risk_level} />
                      <span className="text-slate-400 truncate max-w-xs">{rev.summary}</span>
                    </div>
                    <span className="text-slate-500 font-mono text-[11px] shrink-0">
                      {rev.findings?.length || 0} findings
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

        </div>
      )}

      {/* ================= TAB 3: AST CHUNKS ================= */}
      {activeTab === 'chunks' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Parsed AST Syntax Chunks</h3>
              <p className="text-xs text-slate-400">Vectorized units of code used for semantic search grounding.</p>
            </div>
            <button
              onClick={loadChunks}
              className="rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
            >
              Refresh Chunks
            </button>
          </div>

          {loadingChunks && (
            <div className="flex h-32 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
            </div>
          )}

          {!loadingChunks && chunks.length === 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-8 text-center text-xs text-slate-400">
              No code chunks found. Click &quot;Trigger Indexing&quot; to parse your repository.
            </div>
          )}

          <div className="space-y-3">
            {chunks.map((chunk, i) => (
              <div
                key={chunk.id || i}
                className="rounded-xl border border-surface-border bg-slate-900/60 p-4 font-mono text-xs space-y-2"
              >
                <div className="flex items-center justify-between text-indigo-300 text-[11px]">
                  <span className="flex items-center gap-1.5">
                    <FileCode2 className="h-3.5 w-3.5 text-indigo-400" />
                    {chunk.file_path}
                  </span>
                  <span className="text-slate-500">
                    Lines {chunk.start_line} - {chunk.end_line}
                  </span>
                </div>
                {chunk.content && (
                  <pre className="rounded-lg bg-slate-950 p-3 text-[11px] text-slate-300 overflow-x-auto leading-relaxed border border-slate-800">
                    {chunk.content}
                  </pre>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= TAB 4: TELEMETRY & STATS ================= */}
      {activeTab === 'stats' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-5">
              <div className="text-xs text-slate-400">Precision Rate</div>
              <div className="text-3xl font-bold font-mono text-emerald-400 mt-1">
                {stats?.precision_rate_percentage !== undefined ? `${stats.precision_rate_percentage}%` : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Accuracy based on developer feedback</div>
            </div>

            <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-5">
              <div className="text-xs text-slate-400">Total Feedback Submissions</div>
              <div className="text-3xl font-bold font-mono text-white mt-1">
                {stats?.total_feedback || 0}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Telemetry data points in PostgreSQL</div>
            </div>

            <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-5">
              <div className="text-xs text-slate-400">Verified Useful Fixes</div>
              <div className="text-3xl font-bold font-mono text-emerald-400 mt-1">
                {stats?.useful_count || 0}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">ACCURATE_FIX confirmed</div>
            </div>

            <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-5">
              <div className="text-xs text-slate-400">False Positives</div>
              <div className="text-3xl font-bold font-mono text-rose-400 mt-1">
                {stats?.false_positive_count || 0}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Flagged for model fine-tuning</div>
            </div>

          </div>

          <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-6 text-xs text-slate-300 leading-relaxed space-y-2">
            <h4 className="text-sm font-semibold text-white">How the Feedback Loop Operates</h4>
            <p>
              Whenever you click Thumbs Up or Thumbs Down on any security finding, a payload is posted to <code>/findings/{'{id}'}/feedback</code>. 
              The backend computes precision metrics to evaluate model drift, reduce false positives, and ensure AST code reviews stay strictly relevant to your team&apos;s standards.
            </p>
          </div>
        </div>
      )}

      {/* Indexing Trigger Modal */}
      <Modal
        isOpen={isIndexOpen}
        onClose={() => setIsIndexOpen(false)}
        title={`Trigger AST Indexing: ${repo?.name}`}
      >
        <form onSubmit={handleTriggerIndex} className="space-y-4">
          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/10 p-3.5 text-xs text-indigo-200 leading-relaxed">
            <span className="font-semibold text-white block mb-1">
              1-Click GitHub Cloud Indexing Ready
            </span>
            Leave the local folder path blank to automatically download and index directly from GitHub, or provide a custom local path below.
          </div>

          {!showLocalPathOverride ? (
            <button
              type="button"
              onClick={() => setShowLocalPathOverride(true)}
              className="text-[11px] font-mono text-slate-400 hover:text-indigo-300 underline underline-offset-4 transition-colors"
            >
              + Specify a custom local folder path instead (optional)
            </button>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-300">
                  Local Repository Path <span className="text-slate-500">(Optional)</span>
                </label>
                {(repo?.connection_status === 'CONNECTED' || repo?.clone_url) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRepoPathInput('');
                      setShowLocalPathOverride(false);
                    }}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    Use GitHub Cloud
                  </button>
                )}
              </div>
              <input
                type="text"
                placeholder="Leave blank for GitHub cloud, or enter e.g. C:\projects\repo"
                value={repoPathInput}
                onChange={(e) => setRepoPathInput(e.target.value)}
                className="w-full rounded-xl border border-surface-border bg-slate-950 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                Only sent if provided; blank automatically pulls from GitHub.
              </span>
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsIndexOpen(false)}
              className="rounded-xl px-4 py-2 text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isIndexing}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {isIndexing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Indexing AST...</span>
                </>
              ) : repoPathInput.trim() ? (
                'Run Local Indexing'
              ) : (
                'Run Indexing'
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* Evidence Inspection Modal */}
      <Modal
        isOpen={!!activeEvidenceModal}
        onClose={() => setActiveEvidenceModal(null)}
        title={`Grounding Evidence: ${activeEvidenceModal?.file_path || ''}`}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-3 font-mono text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400 text-[11px]">
            <div className="flex items-center gap-3">
              <span>Line Range: L{activeEvidenceModal?.start_line} - L{activeEvidenceModal?.end_line}</span>
              {activeEvidenceModal?.similarity_score && (
                <span className="text-emerald-400">
                  Similarity Score: {Math.round(activeEvidenceModal.similarity_score * 100)}%
                </span>
              )}
            </div>

            {(activeEvidenceModal?.snippet || activeEvidenceModal?.content) && (
              <button
                type="button"
                onClick={() =>
                  handleCopySnippet(activeEvidenceModal?.snippet || activeEvidenceModal?.content)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white hover:border-slate-600 transition-colors"
              >
                {copiedSnippet ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span className="text-emerald-400">Copied Snippet</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy Snippet</span>
                  </>
                )}
              </button>
            )}
          </div>
          {activeEvidenceModal?.snippet || activeEvidenceModal?.content ? (
            <pre className="max-h-[60vh] rounded-xl bg-slate-950 p-4 text-slate-200 overflow-auto leading-relaxed border border-slate-800">
              {activeEvidenceModal.snippet || activeEvidenceModal.content}
            </pre>
          ) : (
            <div className="rounded-xl bg-slate-950 p-4 text-slate-400 border border-slate-800 text-center">
              Retrieved from chunk index for file {activeEvidenceModal?.file_path}.
            </div>
          )}
        </div>
      </Modal>

    </div>
  );
}

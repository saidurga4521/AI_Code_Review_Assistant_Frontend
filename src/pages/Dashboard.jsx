import { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  fetchRepositories,
  createRepository,
  setActiveRepo,
  triggerIndexRepository,
  deleteRepository,
  syncRepoItem,
} from '../store/repoSlice';
import { isRateLimitError } from '../api/client';
import { repoService } from '../api/repoService';
import {
  fetchGitHubStatus,
  fetchGitHubConnectUrl,
  syncGitHubRepositories,
  clearGitHubError,
  clearSyncMessage,
} from '../store/githubSlice';
import { actionService } from '../api/actionService';
import {
  StatusBadge,
  ConnectionBadge,
  VisibilityBadge,
} from '../components/common/Badge';
import Modal from '../components/common/Modal';
import {
  FolderGit2,
  Plus,
  GitBranch,
  ShieldCheck,
  ExternalLink,
  Cpu,
  CheckCircle2,
  ArrowRight,
  Search,
  Loader2,
  RefreshCw,
  AlertCircle,
  Sparkles,
  X,
  Trash2,
} from 'lucide-react';
import GitHubIcon from '../components/common/GitHubIcon';

export default function Dashboard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const { repositories, loading } = useSelector((state) => state.repos);
  const github = useSelector((state) => state.github);

  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingRepoId, setDeletingRepoId] = useState(null);

  // Modals state
  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [isIndexOpen, setIsIndexOpen] = useState(false);
  const [selectedRepoForIndex, setSelectedRepoForIndex] = useState(null);
  const [repoPathInput, setRepoPathInput] = useState('');
  const [showLocalPathOverride, setShowLocalPathOverride] = useState(false);
  const [isIndexingLoading, setIsIndexingLoading] = useState(false);

  // New Repo Form State
  const [newRepoData, setNewRepoData] = useState({
    name: '',
    clone_url: '',
    default_branch: 'main',
  });
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  useEffect(() => {
    dispatch(fetchRepositories());
    dispatch(fetchGitHubStatus());

    actionService
      .getPendingActions()
      .then((actions) => setPendingApprovalsCount(actions?.length || 0))
      .catch(() => setPendingApprovalsCount(0));
  }, [dispatch]);

  // Auto-clear sync message after 5s
  useEffect(() => {
    if (!github.syncMessage) return;
    const timer = setTimeout(() => dispatch(clearSyncMessage()), 5000);
    return () => clearTimeout(timer);
  }, [github.syncMessage, dispatch]);

  // Poll every 5 seconds while any repository has status === 'INDEXING' (max 12 attempts = 60s)
  const indexingRepoIds = repositories
    .filter((r) => r.status === 'INDEXING')
    .map((r) => r.id)
    .join(',');

  useEffect(() => {
    if (!indexingRepoIds) return;
    const ids = indexingRepoIds.split(',');
    let attempts = 0;
    const maxAttempts = 12;

    const intervalId = setInterval(async () => {
      attempts += 1;
      await Promise.all(
        ids.map(async (id) => {
          try {
            const freshRepo = await repoService.getRepositoryById(id);
            dispatch(syncRepoItem(freshRepo));
          } catch (err) {
            console.warn(`Failed to poll indexing status for repo ${id}:`, err);
          }
        })
      );

      if (attempts >= maxAttempts) {
        clearInterval(intervalId);
      }
    }, 5000);

    return () => clearInterval(intervalId);
  }, [indexingRepoIds, dispatch]);

  const handleConnectGitHub = async () => {
    dispatch(clearGitHubError());
    try {
      const data = await dispatch(fetchGitHubConnectUrl()).unwrap();
      if (data?.install_url) {
        window.location.href = data.install_url;
      }
    } catch {
      // Handled in github.error
    }
  };

  const handleSyncGitHub = async () => {
    dispatch(clearGitHubError());
    try {
      await dispatch(syncGitHubRepositories()).unwrap();
      dispatch(fetchRepositories());
    } catch {
      // Handled in github.error
    }
  };

  const handleCreateRepo = async (e) => {
    e.preventDefault();
    if (!newRepoData.name.trim() || !newRepoData.clone_url.trim()) {
      setCreateError('Repository name and clone URL are required.');
      return;
    }

    setIsCreating(true);
    setCreateError('');
    try {
      await dispatch(createRepository(newRepoData)).unwrap();
      setIsConnectOpen(false);
      setNewRepoData({ name: '', clone_url: '', default_branch: 'main' });
    } catch (err) {
      setCreateError(err || 'Failed to connect repository.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenIndexModal = (repo, e) => {
    e.stopPropagation();
    setSelectedRepoForIndex(repo);
    setRepoPathInput('');
    setShowLocalPathOverride(!(repo?.connection_status === 'CONNECTED' || repo?.clone_url));
    setIsIndexOpen(true);
  };

  const handleTriggerIndex = async (e) => {
    e.preventDefault();
    if (!selectedRepoForIndex) return;

    setIsIndexingLoading(true);
    try {
      await dispatch(
        triggerIndexRepository({
          repoId: selectedRepoForIndex.id,
          repoPath: repoPathInput.trim(),
        })
      ).unwrap();
      setIsIndexOpen(false);
    } catch (err) {
      if (!isRateLimitError(err)) {
        toast.error(typeof err === 'string' ? err : 'Indexing failed. Please try again.');
      }
    } finally {
      setIsIndexingLoading(false);
    }
  };

  const handleSelectRepo = (repo) => {
    dispatch(setActiveRepo(repo));
    navigate(`/repos/${repo.id}`);
  };

  const handleDeleteRepo = async (repo, e) => {
    e.stopPropagation();
    if (!window.confirm(`Delete repository "${repo.name}"? This cannot be undone.`)) {
      return;
    }

    setDeletingRepoId(repo.id);
    try {
      await dispatch(deleteRepository(repo.id)).unwrap();
      toast.success(`Deleted "${repo.name}".`);
    } catch (err) {
      if (!isRateLimitError(err)) {
        toast.error(typeof err === 'string' ? err : 'Failed to delete repository.');
      }
    } finally {
      setDeletingRepoId(null);
    }
  };

  const filteredRepos = repositories.filter((r) =>
    r.name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const indexedCount = repositories.filter((r) => r.status === 'READY').length;

  return (
    <div className="space-y-8">
      {/* Top Banner & Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Repository Overview
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Connected GitHub repositories with AST semantic chunking and automatic PR &amp; push AI reviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          {!github.connected ? (
            <button
              onClick={handleConnectGitHub}
              disabled={github.connecting}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-500 disabled:opacity-50 transition-all"
            >
              {github.connecting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GitHubIcon className="h-4 w-4" />
              )}
              <span>{github.connecting ? 'Redirecting...' : 'Connect GitHub'}</span>
            </button>
          ) : (
            <button
              onClick={handleSyncGitHub}
              disabled={github.syncing}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-500 disabled:opacity-50 transition-all"
            >
              <RefreshCw className={`h-4 w-4 ${github.syncing ? 'animate-spin' : ''}`} />
              <span>{github.syncing ? 'Syncing...' : 'Sync GitHub Repos'}</span>
            </button>
          )}

          <button
            onClick={() => setIsConnectOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>Manual Repo</span>
          </button>
        </div>
      </div>

      {/* GitHub App Connection Panel */}
      <div className="rounded-2xl border border-surface-border bg-surface-card/70 p-5 backdrop-blur-md">
        {github.loadingStatus && !github.connected && !github.accountLogin ? (
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
            <span>Checking GitHub App installation status...</span>
          </div>
        ) : github.connected ? (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                <GitHubIcon className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-white">
                    GitHub App Connected
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-mono text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    AUTO-REVIEW ACTIVE
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 font-mono">
                  <span>
                    Account:{' '}
                    <strong className="text-slate-200">
                      @{github.accountLogin}
                    </strong>
                    {github.accountType ? ` (${github.accountType})` : ''}
                  </span>
                  <span>
                    Installation:{' '}
                    <strong className="text-slate-300">#{github.installationId}</strong>
                  </span>
                  <span>
                    Synced Repos:{' '}
                    <strong className="text-indigo-300">
                      {github.connectedReposCount}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={handleSyncGitHub}
                disabled={github.syncing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2 text-xs font-medium text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${github.syncing ? 'animate-spin' : ''}`} />
                <span>{github.syncing ? 'Syncing...' : 'Sync Repositories'}</span>
              </button>

              {github.manageUrl && (
                <a
                  href={github.manageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-600 transition-colors"
                >
                  <span>Manage on GitHub</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                <GitHubIcon className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white">
                    Connect Your GitHub Account
                  </span>
                  <span className="rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-[10px] font-mono text-slate-400">
                    NOT CONNECTED
                  </span>
                </div>
                <p className="text-xs text-slate-400 max-w-2xl">
                  Install the GitHub App to automatically import your repositories and receive background AI code reviews whenever PRs are opened or commits are pushed.
                </p>
              </div>
            </div>

            <button
              onClick={handleConnectGitHub}
              disabled={github.connecting}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 disabled:opacity-50 transition-colors shrink-0 self-start lg:self-auto"
            >
              {github.connecting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>{github.connecting ? 'Opening GitHub...' : 'Connect GitHub App'}</span>
            </button>
          </div>
        )}

        {/* Sync / Error feedback inside panel */}
        {github.syncMessage && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              {github.syncMessage}
            </span>
            <button
              onClick={() => dispatch(clearSyncMessage())}
              className="text-emerald-400 hover:text-emerald-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {github.error && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
              {github.error}
            </span>
            <button
              onClick={() => dispatch(clearGitHubError())}
              className="text-rose-400 hover:text-rose-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Analytics / Stats Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-5 backdrop-blur-md">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Total Repositories</span>
            <FolderGit2 className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white">
            {repositories.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Configured for user
          </div>
        </div>

        <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-5 backdrop-blur-md">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Indexed (RAG Ready)</span>
            <Cpu className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-400">
            {indexedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            AST embeddings generated
          </div>
        </div>

        <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-5 backdrop-blur-md">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Pending Approvals</span>
            <ShieldCheck className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-amber-400">
            {pendingApprovalsCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Awaiting human review
          </div>
        </div>

        <div className="rounded-2xl border border-surface-border bg-surface-card/60 p-5 backdrop-blur-md">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>GitHub Automation</span>
            <GitHubIcon className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="text-sm font-bold font-mono text-white mt-1">
            {github.connected ? `@${github.accountLogin}` : 'Standby'}
          </div>
          <div
            className={`text-[11px] mt-1 ${
              github.connected ? 'text-emerald-400' : 'text-slate-500'
            }`}
          >
            {github.connected
              ? `${github.connectedReposCount} synced repos`
              : 'Connect GitHub for PR hooks'}
          </div>
        </div>
      </div>

      {/* Repositories Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search repositories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-surface-border bg-slate-900/80 py-2 pl-9 pr-4 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            onClick={() => dispatch(fetchRepositories())}
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs text-slate-400 hover:text-white transition-colors self-end sm:self-auto"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Loading Skeletons */}
        {loading && repositories.length === 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-48 rounded-2xl border border-surface-border bg-surface-card/40 animate-pulse"
              />
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && filteredRepos.length === 0 && (
          <div className="rounded-2xl border border-surface-border bg-surface-card/40 p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400 mb-3">
              <FolderGit2 className="h-6 w-6" />
            </div>
            <h3 className="text-base font-semibold text-white">
              No repositories found
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              {searchQuery
                ? 'No repositories match your search criteria.'
                : 'Connect your GitHub App to sync repositories automatically, or add a repository manually.'}
            </p>
            {!searchQuery && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                {!github.connected && (
                  <button
                    onClick={handleConnectGitHub}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg hover:bg-indigo-500 transition-colors"
                  >
                    <GitHubIcon className="h-4 w-4" />
                    <span>Connect GitHub</span>
                  </button>
                )}
                <button
                  onClick={() => setIsConnectOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Manually</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Repositories Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRepos.map((repo) => (
            <div
              key={repo.id}
              onClick={() => handleSelectRepo(repo)}
              className="group cursor-pointer rounded-2xl border border-surface-border bg-surface-card/70 p-5 shadow-lg backdrop-blur-md hover:border-indigo-500/50 hover:bg-surface-card transition-all flex flex-col justify-between"
            >
              <div>
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                      {repo.github_repo_id ? (
                        <GitHubIcon className="h-5 w-5" />
                      ) : (
                        <FolderGit2 className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-white group-hover:text-indigo-400 transition-colors truncate">
                        {repo.name}
                      </h4>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono mt-0.5">
                        <span className="flex items-center gap-1">
                          <GitBranch className="h-3 w-3 text-slate-500" />
                          {repo.default_branch || 'main'}
                        </span>
                        {(repo.github_repo_id ||
                          typeof repo.is_private === 'boolean') && (
                          <VisibilityBadge isPrivate={Boolean(repo.is_private)} />
                        )}
                      </div>
                    </div>
                  </div>

                  <StatusBadge status={repo.status} />
                </div>

                {/* Connection Status & Clone URL */}
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  {repo.connection_status && (
                    <ConnectionBadge status={repo.connection_status} />
                  )}
                  {repo.connection_status === 'CONNECTED' && (
                    <span className="text-[10px] font-mono text-emerald-400/90">
                      Auto PR Review
                    </span>
                  )}
                </div>

                {repo.clone_url && (
                  <p className="text-[11px] text-slate-500 font-mono truncate mb-4">
                    {repo.clone_url}
                  </p>
                )}

                {repo.status === 'INDEXING' && (
                  <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-300">
                    <Loader2 className="h-3 w-3 animate-spin text-amber-400 shrink-0" />
                    <span>Indexing &amp; generating embeddings...</span>
                  </div>
                )}
              </div>

              {/* Card Footer Actions */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-800/80 gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => handleOpenIndexModal(repo, e)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:text-indigo-400 hover:border-indigo-500/30 transition-colors"
                  >
                    {repo.status === 'INDEXING' ? (
                      <Loader2 className="h-3 w-3 animate-spin text-amber-400" />
                    ) : (
                      <Cpu className="h-3 w-3" />
                    )}
                    <span>
                      {repo.status === 'INDEXING'
                        ? 'Retry Index'
                        : repo.status === 'READY'
                        ? 'Re-index'
                        : 'Trigger Index'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={deletingRepoId === repo.id}
                    onClick={(e) => handleDeleteRepo(repo, e)}
                    title="Delete repository"
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 border border-slate-800 px-2 py-1.5 text-[11px] font-medium text-slate-400 hover:text-rose-400 hover:border-rose-500/30 disabled:opacity-50 transition-colors"
                  >
                    {deletingRepoId === repo.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2 className="h-3 w-3" />
                    )}
                    <span>Delete</span>
                  </button>
                </div>

                <div className="flex items-center gap-1 text-xs font-semibold text-indigo-400 group-hover:translate-x-1 transition-transform">
                  <span>Assistant</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Connect Repository Modal */}
      <Modal
        isOpen={isConnectOpen}
        onClose={() => setIsConnectOpen(false)}
        title="Connect a Repository Manually"
      >
        <form onSubmit={handleCreateRepo} className="space-y-4">
          {createError && (
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-300">
              {createError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Repository Name (e.g. owner/repo)
            </label>
            <input
              type="text"
              required
              placeholder="sai-kumar/fastapi-backend"
              value={newRepoData.name}
              onChange={(e) =>
                setNewRepoData({ ...newRepoData, name: e.target.value })
              }
              className="w-full rounded-xl border border-surface-border bg-slate-950 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Clone URL (HTTPS or SSH)
            </label>
            <input
              type="text"
              required
              placeholder="https://github.com/... or git@github.com:..."
              value={newRepoData.clone_url}
              onChange={(e) =>
                setNewRepoData({ ...newRepoData, clone_url: e.target.value })
              }
              className="w-full rounded-xl border border-surface-border bg-slate-950 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Default Branch
            </label>
            <input
              type="text"
              required
              placeholder="main"
              value={newRepoData.default_branch}
              onChange={(e) =>
                setNewRepoData({ ...newRepoData, default_branch: e.target.value })
              }
              className="w-full rounded-xl border border-surface-border bg-slate-950 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsConnectOpen(false)}
              className="rounded-xl px-4 py-2 text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {isCreating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                'Connect Repository'
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* Trigger Index Modal */}
      <Modal
        isOpen={isIndexOpen}
        onClose={() => setIsIndexOpen(false)}
        title={`Trigger AST Indexing: ${selectedRepoForIndex?.name || ''}`}
      >
        <form onSubmit={handleTriggerIndex} className="space-y-4">
          <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/10 p-3.5 text-xs text-indigo-200 leading-relaxed">
            <span className="font-semibold text-white block mb-1">
              1-Click GitHub Cloud Indexing Ready
            </span>
            Leave the local folder path blank to automatically download and index directly from GitHub, generate AST syntax chunks, and compute embeddings for Codebase RAG.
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
                {(selectedRepoForIndex?.connection_status === 'CONNECTED' ||
                  selectedRepoForIndex?.clone_url) && (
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
                placeholder="Leave blank for GitHub cloud, or enter e.g. C:\repos\project"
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
              disabled={isIndexingLoading}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {isIndexingLoading ? (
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
    </div>
  );
}

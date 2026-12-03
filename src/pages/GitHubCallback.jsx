import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { completeGitHubCallback, fetchGitHubStatus } from '../store/githubSlice';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  Clock,
  FolderGit2,
} from 'lucide-react';
import GitHubIcon from '../components/common/GitHubIcon';

export default function GitHubCallback() {
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const processedRef = useRef(false);

  const { callbackLoading, callbackResult, error } = useSelector((state) => state.github);
  const [localStatus, setLocalStatus] = useState('processing'); // 'processing' | 'success' | 'requested' | 'error'
  const [localError, setLocalError] = useState('');

  const installationId = searchParams.get('installation_id');
  const setupAction = searchParams.get('setup_action');
  const code = searchParams.get('code');
  const state = searchParams.get('state');

  const runCallback = async () => {
    if (!installationId) {
      if (setupAction === 'request') {
        setLocalStatus('requested');
        return;
      }
      setLocalStatus('error');
      setLocalError('Missing installation_id in GitHub callback URL.');
      return;
    }

    setLocalStatus('processing');
    setLocalError('');
    try {
      await dispatch(
        completeGitHubCallback({
          installation_id: installationId,
          setup_action: setupAction,
          code,
          state,
        })
      ).unwrap();

      dispatch(fetchGitHubStatus());
      setLocalStatus('success');

      setTimeout(() => {
        navigate('/', { replace: true });
      }, 1800);
    } catch (err) {
      setLocalStatus('error');
      setLocalError(typeof err === 'string' ? err : 'Failed to connect GitHub App.');
    }
  };

  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;
    runCallback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncedCount = callbackResult?.synced_repositories?.length ?? 0;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-surface-border bg-surface-card/80 p-8 shadow-2xl backdrop-blur-xl space-y-6 text-center">
        
        {/* Icon Header */}
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-700 bg-slate-900 text-white shadow-lg">
          {localStatus === 'processing' || callbackLoading ? (
            <Loader2 className="h-7 w-7 animate-spin text-indigo-400" />
          ) : localStatus === 'success' ? (
            <CheckCircle2 className="h-7 w-7 text-emerald-400" />
          ) : localStatus === 'requested' ? (
            <Clock className="h-7 w-7 text-amber-400" />
          ) : (
            <AlertCircle className="h-7 w-7 text-rose-400" />
          )}
        </div>

        {/* Processing State */}
        {(localStatus === 'processing' || callbackLoading) && (
          <div className="space-y-2">
            <h1 className="text-lg font-bold text-white">Connecting GitHub App...</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Verifying installation <span className="font-mono text-indigo-300">#{installationId}</span> and syncing your authorized repositories.
            </p>
          </div>
        )}

        {/* Success State */}
        {localStatus === 'success' && !callbackLoading && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-white">GitHub Connected!</h1>
              <p className="text-xs text-slate-400">
                Linked to <span className="font-mono font-semibold text-emerald-400">@{callbackResult?.account_login || 'GitHub'}</span>
              </p>
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3.5 text-xs text-emerald-300 flex items-center justify-center gap-2">
              <FolderGit2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>
                Synced <strong>{syncedCount}</strong> {syncedCount === 1 ? 'repository' : 'repositories'} for automatic PR &amp; push reviews.
              </span>
            </div>

            <p className="text-[11px] text-slate-500 font-mono">
              Redirecting to Dashboard...
            </p>

            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors w-full"
            >
              <span>Go to Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {/* Org Approval Requested State */}
        {localStatus === 'requested' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-white">Approval Requested</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Your organization administrator must approve the GitHub App installation request before repositories can be synced.
              </p>
            </div>

            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-700 transition-colors w-full"
            >
              <span>Return to Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {/* Error State */}
        {localStatus === 'error' && !callbackLoading && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-white">GitHub Connection Failed</h1>
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
                {localError || error || 'Could not complete GitHub installation callback.'}
              </p>
            </div>

            <div className="flex items-center gap-3">
              {installationId && (
                <button
                  onClick={runCallback}
                  className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors"
                >
                  Retry
                </button>
              )}
              <Link
                to="/"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors"
              >
                <GitHubIcon className="h-3.5 w-3.5" />
                <span>Dashboard</span>
              </Link>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

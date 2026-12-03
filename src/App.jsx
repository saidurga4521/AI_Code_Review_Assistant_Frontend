import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import AppLayout from './components/layout/AppLayout';
import ProtectedRoute from './components/layout/ProtectedRoute';

// Pages
import Login from './pages/Login';
import Register from './pages/SignUp';
import Dashboard from './pages/Dashboard';
import RepoDetail from './pages/RepoDetail';
import ActionsInbox from './pages/ActionsInbox';
import GitHubCallback from './pages/GitHubCallback';

function App() {
  return (
    <BrowserRouter>
      <ToastContainer position="top-right" autoClose={5000} theme="dark" />
      <Routes>
        {/* Public Authentication Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/signup" element={<Register />} />

        {/* Protected Routes (Requires Auth) */}
        <Route element={<ProtectedRoute />}>
          <Route path="/github/callback" element={<GitHubCallback />} />
          <Route element={<AppLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/repos/:repoId" element={<RepoDetail />} />
            <Route path="/actions" element={<ActionsInbox />} />
          </Route>
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

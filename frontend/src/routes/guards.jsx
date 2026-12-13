import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { FullScreenLoader } from '../components/common/Spinner';
import { homePathFor, useAuth } from '../context/AuthContext';

/**
 * Client-side guards improve UX only — every API call is independently
 * authorised by the backend using the database record.
 */
export function RequireStudent({ approved = true, suspended = false }) {
  const { user, initializing } = useAuth();
  const location = useLocation();
  if (initializing) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.role !== 'STUDENT') return <Navigate to={homePathFor(user)} replace />;
  // Module 7: suspended students only see the "account suspended" page.
  const isSuspended = user.accountStatus === 'SUSPENDED';
  if (suspended) return isSuspended ? <Outlet /> : <Navigate to={homePathFor(user)} replace />;
  if (approved && isSuspended) return <Navigate to="/account-suspended" replace />;
  if (approved && user.verificationStatus !== 'APPROVED') return <Navigate to="/verification-status" replace />;
  if (!approved && user.verificationStatus === 'APPROVED') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

export function RequireAdmin({ allowPasswordChange = false }) {
  const { user, initializing } = useAuth();
  const location = useLocation();
  if (initializing) return <FullScreenLoader />;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  if (user.role !== 'ADMIN') return <Navigate to={homePathFor(user)} replace />;
  if (user.mustChangePassword && !allowPasswordChange) return <Navigate to="/admin/change-password" replace />;
  if (!user.mustChangePassword && allowPasswordChange) return <Navigate to="/admin" replace />;
  return <Outlet />;
}

/** Login/register pages: signed-in users are sent to their home. */
export function GuestOnly() {
  const { user, initializing } = useAuth();
  if (initializing) return <FullScreenLoader />;
  if (user) return <Navigate to={homePathFor(user)} replace />;
  return <Outlet />;
}

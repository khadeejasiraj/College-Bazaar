import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut } from 'lucide-react';
import Logo from '../../components/common/Logo';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import ChangePasswordForm from '../../components/auth/ChangePasswordForm';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

/** Forced on first login of the seeded admin account. */
export default function AdminChangePasswordPage() {
  useDocumentTitle('Set a new password');
  const { logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="container-page flex h-16 items-center justify-between">
        <Logo to="/admin" />
        <Button variant="ghost" size="sm" leftIcon={LogOut} onClick={async () => { await logout().catch(() => {}); navigate('/admin/login', { replace: true }); }}>Log out</Button>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="card w-full max-w-md p-6 sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><KeyRound className="h-6 w-6" /></div>
          <h1 className="mt-4 text-xl font-bold text-ink">Set a new admin password</h1>
          <Alert tone="warning" className="mt-4">For security, the initial admin password from the setup file must be changed before you can continue.</Alert>
          <div className="mt-6"><ChangePasswordForm submitLabel="Set new password" onDone={() => navigate('/admin', { replace: true })} /></div>
        </div>
      </main>
    </div>
  );
}

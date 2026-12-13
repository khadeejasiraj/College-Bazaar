import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { PageLoader } from '../components/common/Spinner';
import { GuestOnly, RequireAdmin, RequireStudent } from './guards';
import PublicLayout from '../components/layout/PublicLayout';
// Student area (and its Socket.IO client) loads only after login.
const DashboardLayout = lazy(() => import('../components/layout/DashboardLayout'));
import AdminLayout from '../components/layout/AdminLayout';

import LandingPage from '../pages/LandingPage';
import { PrivacyPage, TermsPage } from '../pages/LegalPages';
import NotFoundPage from '../pages/NotFoundPage';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import ForgotPasswordPage from '../pages/ForgotPasswordPage';
import ResetPasswordPage from '../pages/ResetPasswordPage';
import VerificationPending from '../pages/VerificationPending';
const StudentDashboard = lazy(() => import('../pages/StudentDashboard'));
const AddProductPage = lazy(() => import('../pages/AddProductPage'));
const EditProductPage = lazy(() => import('../pages/EditProductPage'));
const MyListingsPage = lazy(() => import('../pages/MyListingsPage'));
const ProductDetailsPage = lazy(() => import('../pages/ProductDetailsPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const SettingsPage = lazy(() => import('../pages/SettingsPage'));
const MarketplaceHomePage = lazy(() => import('../pages/marketplace/MarketplaceHomePage'));
const BrowseProductsPage = lazy(() => import('../pages/marketplace/BrowseProductsPage'));
const CategoriesPage = lazy(() => import('../pages/marketplace/CategoriesPage'));
const CategoryProductsPage = lazy(() => import('../pages/marketplace/CategoryProductsPage'));
const ProductSearchResultsPage = lazy(() => import('../pages/marketplace/ProductSearchResultsPage'));
const IncomingRequestsPage = lazy(() => import('../pages/requests/IncomingRequestsPage'));
const MyRequestsPage = lazy(() => import('../pages/requests/MyRequestsPage'));
const RequestDetailsPage = lazy(() => import('../pages/requests/RequestDetailsPage'));
const TransactionHistoryPage = lazy(() => import('../pages/requests/TransactionHistoryPage'));
const MessagesPage = lazy(() => import('../pages/chat/MessagesPage'));
const RecommendationsPage = lazy(() => import('../pages/marketplace/RecommendationsPage'));
// Stage 4 — Modules 7 & 8 (student side)
const NotificationsPage = lazy(() => import('../pages/notifications/NotificationsPage'));
const MyReviewsPage = lazy(() => import('../pages/reviews/MyReviewsPage'));
const MyReportsPage = lazy(() => import('../pages/reports/MyReportsPage'));
const PublicProfilePage = lazy(() => import('../pages/users/PublicProfilePage'));
const AccountSuspendedPage = lazy(() => import('../pages/AccountSuspendedPage'));
import AdminLoginPage from '../pages/AdminLoginPage';
const AdminDashboard = lazy(() => import('../pages/admin/AdminDashboard'));
const StudentManagementPage = lazy(() => import('../pages/admin/StudentManagementPage'));
const AdminProductsPage = lazy(() => import('../pages/admin/AdminProductsPage'));
const AdminSettingsPage = lazy(() => import('../pages/admin/AdminSettingsPage'));
const AdminChangePasswordPage = lazy(() => import('../pages/admin/AdminChangePasswordPage'));
// Stage 4 — Modules 7 & 8 (admin side)
const AdminStudentDetailsPage = lazy(() => import('../pages/admin/AdminStudentDetailsPage'));
const AdminProductDetailsPage = lazy(() => import('../pages/admin/AdminProductDetailsPage'));
const AdminReportsPage = lazy(() => import('../pages/admin/AdminReportsPage'));
const AdminReportDetailsPage = lazy(() => import('../pages/admin/AdminReportDetailsPage'));
const AdminReviewsPage = lazy(() => import('../pages/admin/AdminReviewsPage'));
const AdminAnalyticsPage = lazy(() => import('../pages/admin/AdminAnalyticsPage'));
const AdminAuditLogsPage = lazy(() => import('../pages/admin/AdminAuditLogsPage'));

export default function AppRoutes() {
  // Marketplace, request and admin pages are code-split (loaded on first visit).
  return (
    <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<LandingPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="terms" element={<TermsPage />} />
      </Route>

      <Route element={<GuestOnly />}>
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="admin/login" element={<AdminLoginPage />} />
      </Route>
      {/* Reset links must work even if someone is signed in on this browser. */}
      <Route path="reset-password" element={<ResetPasswordPage />} />

      <Route element={<RequireStudent approved={false} />}>
        <Route path="verification-status" element={<VerificationPending />} />
      </Route>
      {/* Module 7: a suspended student can only see why (every API call is refused server-side). */}
      <Route element={<RequireStudent suspended />}>
        <Route path="account-suspended" element={<AccountSuspendedPage />} />
      </Route>

      <Route element={<RequireStudent />}>
        <Route element={<DashboardLayout />}>
          <Route path="dashboard" element={<StudentDashboard />} />
          {/* Module 3: discovery & search */}
          <Route path="marketplace" element={<MarketplaceHomePage />} />
          <Route path="marketplace/browse" element={<BrowseProductsPage />} />
          <Route path="marketplace/search" element={<ProductSearchResultsPage />} />
          <Route path="marketplace/categories" element={<CategoriesPage />} />
          <Route path="marketplace/categories/:slug" element={<CategoryProductsPage />} />
          <Route path="marketplace/recommended" element={<RecommendationsPage />} />
          <Route path="products/new" element={<AddProductPage />} />
          <Route path="products/:id" element={<ProductDetailsPage />} />
          <Route path="products/:id/edit" element={<EditProductPage />} />
          <Route path="my-listings" element={<MyListingsPage />} />
          {/* Module 4: buying, selling & exchange */}
          <Route path="requests/incoming" element={<IncomingRequestsPage />} />
          <Route path="requests/mine" element={<MyRequestsPage />} />
          <Route path="requests/:id" element={<RequestDetailsPage />} />
          <Route path="transactions" element={<TransactionHistoryPage />} />
          <Route path="messages" element={<MessagesPage />} />
          <Route path="messages/:id" element={<MessagesPage />} />
          {/* Module 7 & 8 */}
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="reviews" element={<MyReviewsPage />} />
          <Route path="reports" element={<MyReportsPage />} />
          <Route path="users/:id" element={<PublicProfilePage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="admin/change-password" element={<RequireAdmin allowPasswordChange />}>
        <Route index element={<AdminChangePasswordPage />} />
      </Route>
      <Route path="admin" element={<RequireAdmin />}>
        <Route element={<AdminLayout />}>
          <Route index element={<AdminDashboard />} />
          <Route path="verification" element={<StudentManagementPage verification key="verification" />} />
          <Route path="students" element={<StudentManagementPage key="students" />} />
          <Route path="students/:id" element={<AdminStudentDetailsPage />} />
          <Route path="products" element={<AdminProductsPage />} />
          <Route path="products/:id" element={<AdminProductDetailsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="reports/:id" element={<AdminReportDetailsPage />} />
          <Route path="reviews" element={<AdminReviewsPage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  );
}

import { Routes, Route } from 'react-router-dom';
import { PublicLayout } from './layouts/PublicLayout';
import { AppLayout } from './layouts/AppLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Landing } from './features/landing/Landing';
import { SignIn, SignUp } from './features/auth/Auth';
import { Dashboard } from './features/dashboard/Dashboard';
import { CustomersList } from './features/customers/CustomersList';
import { CustomerProfile } from './features/customers/CustomerProfile';
import { SuppliersList } from './features/suppliers/SuppliersList';
import { SupplierProfile } from './features/suppliers/SupplierProfile';
import { Debts } from './features/debts/Debts';
import { Credit } from './features/credit/Credit';
import { Repayments } from './features/repayments/Repayments';
import { Advisor } from './features/advisor/Advisor';
import { Notifications } from './features/notifications/Notifications';
import { Reports } from './features/reports/Reports';
import { Settings } from './features/settings/Settings';
import { NotFound } from './features/NotFound';
import { History } from './features/history/History';

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="history" element={<History />} /> 
        <Route path="customers" element={<CustomersList />} />
        <Route path="customers/:id" element={<CustomerProfile />} />
        <Route path="suppliers" element={<SuppliersList />} />
        <Route path="suppliers/:id" element={<SupplierProfile />} />
        <Route path="debts" element={<Debts />} />
        <Route path="credit" element={<Credit />} />
        <Route path="repayments" element={<Repayments />} />
        <Route path="advisor" element={<Advisor />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
      </Route>
    </Routes>
  );
}
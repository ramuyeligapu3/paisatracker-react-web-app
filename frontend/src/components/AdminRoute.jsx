// frontend/src/components/AdminRoute.jsx
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Loader from './Loader/Loader';

const AdminRoute = () => {
    const { user, role, loading } = useAuth();

    if (loading) return <Loader message="Verifying admin credentials..." fullScreen />;

    // Must be logged in AND have the admin role
    if (!user || role !== 'admin') {
        return <Navigate to="/" replace />;
    }

    return <Outlet />;
};

export default AdminRoute;

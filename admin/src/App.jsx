import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import EmployeeManagement from './pages/EmployeeManagement';
import CreateProject from './pages/CreateProject';
import ProjectList from './pages/ProjectList';

function AdminRoute({ children, allowedRoles = ['PM', 'HR'] }) {
    const token = localStorage.getItem('adminToken');
    if (!token) return <Navigate to="/" replace />;
    
    const user = JSON.parse(localStorage.getItem('adminUser') || '{}');
    const role = user.role;
    
    if (!allowedRoles.includes(role)) {
        if (role === 'HR') return <Navigate to="/employees" replace />;
        return <Navigate to="/" replace />;
    }
    
    return children;
}

export default function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<AdminLogin />} />
                <Route
                    path="/dashboard"
                    element={<AdminRoute allowedRoles={['PM']}><AdminDashboard /></AdminRoute>}
                />
                <Route
                    path="/employees"
                    element={<AdminRoute><EmployeeManagement /></AdminRoute>}
                />
                <Route
                    path="/projects"
                    element={<AdminRoute allowedRoles={['PM']}><ProjectList /></AdminRoute>}
                />
                <Route
                    path="/create-project"
                    element={<AdminRoute allowedRoles={['PM']}><CreateProject /></AdminRoute>}
                />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </BrowserRouter>
    );
}

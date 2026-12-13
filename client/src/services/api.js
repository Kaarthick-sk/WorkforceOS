import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';

const api = axios.create({ baseURL: API_URL });

// Attach JWT token to every request
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

// Handle 401 globally
api.interceptors.response.use(
    (res) => res,
    (err) => {
        // Only authentication failures end the session. A 403 means the token
        // is valid but the account lacks permission, so keep the user signed in.
        if (err.response?.status === 401) {
            localStorage.clear();
            window.location.href = '/';
        }
        return Promise.reject(err);
    }
);

export default api;

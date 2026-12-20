import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import './styles/global.css';
import './styles/auth.css';
import './styles/feed.css';
import './styles/post.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <Toaster
          position="top-center"
          toastOptions={{
            duration: 3000,
            style: {
              background: '#111c33',
              color: '#e8eef9',
              border: '1px solid #27385a',
              borderRadius: '12px',
              fontSize: '0.9rem',
              boxShadow: '0 12px 30px rgba(0, 0, 0, 0.4)',
            },
            success: { iconTheme: { primary: '#22c55e', secondary: '#0d1526' } },
            error: { iconTheme: { primary: '#f05252', secondary: '#0d1526' } },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

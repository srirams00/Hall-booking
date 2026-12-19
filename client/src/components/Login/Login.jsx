import { useState } from 'react';
import { FaRegUser, FaEye, FaEyeSlash } from 'react-icons/fa';
import { FiLock } from 'react-icons/fi';
import logo from '../../assets/sjcbanner.png';
import './Login.css';

const LoginPage = ({ onBackHome, onLoginSuccess }) => {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      const success = await onLoginSuccess(userId.trim(), password);
      if (!success) {
        setError('Invalid User ID or Password. Access denied.');
      }
    } catch (error) {
      console.error('Login failed:', error);
      setError('Unable to complete login. Please try again.');
    }
  };

  return (
    <div className="login-page-container">
      {/* Back button */}
      <button 
        onClick={onBackHome} 
        className="login-back-btn"
      >
        ← Back to Home
      </button>

      <div className="login-content-wrapper">
        
        <div className="branding-section">
          <img src={logo} alt="St. Joseph's College" className="branding-image" />
        </div>

        <div className="login-card-section">
          <div className="login-card">
            <h2>Welcome Back</h2>
            {error && <div className="login-error-message">{error}</div>}
    
            <form onSubmit={handleSubmit} className="login-form">
              <div className="input-field-group">
                <input 
                  type="text" 
                  placeholder="Staff ID, manager, or principal"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  autoComplete="username"
                  required 
                />
                <FaRegUser className="field-icon" />
              </div>

              <div className="input-field-group">
                <input 
                  type={showPassword ? "text" : "password"} 
                  placeholder="Password" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required 
                  style={{ paddingRight: "45px" }}
                />
                <FiLock className="field-icon" />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
              <button type="submit" className="login-submit-btn">Login</button>
            </form>
            <div className="demo-credentials">
              <strong>Prototype demo accounts</strong>
              <span>Staff: STAFF-001 to STAFF-026 / staff123</span>
              <span>Manager: manager / manager123</span>
              <span>Head: principal / Adminsjc123</span>
              <span>Prototype only; accounts and bookings are stored in this browser.</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default LoginPage;
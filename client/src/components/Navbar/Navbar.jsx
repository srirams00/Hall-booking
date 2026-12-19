import { useState, useRef, useEffect } from 'react';
import './Navbar.css';
import logo from '../../assets/logo.png';
import { FaBars, FaTimes } from 'react-icons/fa';

const Navbar = ({ currentView, onViewChange, currentUser, currentRole, onLogout }) => {
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const dropdownRef = useRef(null);
    const dashboardView = currentRole === 'manager'
        ? 'manager-dashboard'
        : currentRole === 'head'
            ? 'head-dashboard'
            : 'dashboard';

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
         <nav className='navbar'>
                <div className='nav-container'>
                    <div 
                        className='nav-logo' 
                        onClick={() => onViewChange && onViewChange("home")}
                        style={{ cursor: 'pointer' }}
                    >
                        <img src={logo} alt="" className='nav-image'/>
                        <div className='nav-name'>
                            <h4 className='nav-title'>St. Joseph's College (Autonomous)</h4>
                            <h6 className='nav-subtitle'>Tiruchirapppalli, Tamil Nadu, India.</h6>
                        </div>
                    </div>
                    
                    {/* Hamburger Menu Toggle Icon */}
                    <div className="nav-hamburger" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
                        {mobileMenuOpen ? <FaTimes /> : <FaBars />}
                    </div>

                    <ul className={`nav-links ${mobileMenuOpen ? 'active' : ''}`}>
                        <li>
                            <a 
                                href="#" 
                                className={currentView === 'home' ? 'active' : ''} 
                                onClick={(e) => { e.preventDefault(); onViewChange && onViewChange("home"); setMobileMenuOpen(false); }}
                            >
                                Home
                            </a>
                        </li>
                        <li>
                            <a 
                                href="#" 
                                className={currentView === 'browse' ? 'active' : ''} 
                                onClick={(e) => { e.preventDefault(); onViewChange && onViewChange("browse"); setMobileMenuOpen(false); }}
                            >
                                Browse Venues
                            </a>
                        </li>
                        <li>
                            <a 
                                href="#" 
                                className={currentView === 'about' ? 'active' : ''} 
                                onClick={(e) => { e.preventDefault(); onViewChange && onViewChange("about"); setMobileMenuOpen(false); }}
                            >
                                About us
                            </a>
                        </li>
                        {currentUser ? (
                            <li className="nav-user-menu" ref={dropdownRef}>
                                <button 
                                    className="nav-user-btn" 
                                    onClick={() => setDropdownOpen(!dropdownOpen)}
                                >
                                    <span className="user-icon-placeholder"></span> {currentUser} ▾
                                </button>
                                {dropdownOpen && (
                                    <ul className="nav-dropdown-menu">
                                        <li onClick={() => { onViewChange(dashboardView); setDropdownOpen(false); setMobileMenuOpen(false); }}>
                                            <a>Dashboard</a>
                                        </li>
                                        <li onClick={() => { onLogout(); setDropdownOpen(false); setMobileMenuOpen(false); }} className="dropdown-logout">
                                            <a>Logout</a>
                                        </li>
                                    </ul>
                                )}
                            </li>
                        ) : (
                            <li>
                                <a 
                                    href="#" 
                                    className={`nav-login ${currentView === 'login' ? 'active' : ''}`}
                                    onClick={(e) => { e.preventDefault(); onViewChange && onViewChange("login"); setMobileMenuOpen(false); }}
                                >
                                    Login
                                </a>
                            </li>
                        )}
                    </ul>
                </div>
            </nav>
    );
};

export default Navbar;
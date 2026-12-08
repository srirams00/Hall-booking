import React from 'react';
import './Footer.css';

const Footer = () => {
  return (
    <footer className="portal-footer">
      <div className="footer-content">
        <p>© {new Date().getFullYear()} St. Joseph's College (Autonomous). All rights reserved.</p>
        <p className="developed-by">
          <a href="https://relooptech.in" target="_blank" rel="noopener noreferrer">
            Developed by ReLoop Technology
          </a>
        </p>
      </div>
    </footer>
  );
};

export default Footer;

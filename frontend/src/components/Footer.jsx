// frontend/src/components/Footer.jsx
import React from 'react';
import './Footer.css';

const Footer = () => {
  return (
    <footer className="footer">
      &copy; {new Date().getFullYear()} Paisaatracker. All rights reserved.
    </footer>
  );
};

export default Footer;

// frontend/src/components/SplashLoader.jsx
import React, { useEffect, useState } from 'react';
import './SplashLoader.css';

const PARTICLES = Array.from({ length: 18 }, (_, i) => ({
    id: i,
    symbol: ['₹', '₹', '₹', '💰', '✦', '◆'][i % 6],
    left: `${5 + (i * 5.5) % 90}%`,
    animDelay: `${(i * 0.35) % 3}s`,
    animDuration: `${3 + (i * 0.4) % 2.5}s`,
    size: `${0.8 + (i % 4) * 0.3}rem`,
    opacity: 0.15 + (i % 5) * 0.07,
}));

const TIPS = [
    'Track every paisa, grow every rupee ✨',
    'Smart spending starts with awareness 💡',
    'Your finances, beautifully organised 📊',
    'Building wealth, one paisa at a time 🚀',
];

const SplashLoader = ({ onFinish }) => {
    const [progress, setProgress] = useState(0);
    const [tipIndex, setTipIndex] = useState(0);
    const [fadeOut, setFadeOut] = useState(false);
    const [coinsBurst, setCoinsBurst] = useState(false);

    useEffect(() => {
        // Progress bar animation
        const interval = setInterval(() => {
            setProgress(prev => {
                if (prev >= 100) {
                    clearInterval(interval);
                    return 100;
                }
                // Ease-in-out feel: slow start, fast middle, slow end
                const increment = prev < 30 ? 1.5 : prev < 70 ? 3 : prev < 92 ? 1.2 : 0.5;
                return Math.min(prev + increment, 100);
            });
        }, 30);

        // Tip rotation
        const tipInterval = setInterval(() => {
            setTipIndex(i => (i + 1) % TIPS.length);
        }, 1200);

        // Coins burst effect
        const burstTimer = setTimeout(() => setCoinsBurst(true), 800);

        // Fade out and finish
        const finishTimer = setTimeout(() => {
            setFadeOut(true);
            setTimeout(() => onFinish?.(), 600);
        }, 3200);

        return () => {
            clearInterval(interval);
            clearInterval(tipInterval);
            clearTimeout(burstTimer);
            clearTimeout(finishTimer);
        };
    }, [onFinish]);

    return (
        <div className={`splash-root${fadeOut ? ' splash-fadeout' : ''}`}>
            {/* Animated gradient orbs */}
            <div className="splash-orb splash-orb-1" />
            <div className="splash-orb splash-orb-2" />
            <div className="splash-orb splash-orb-3" />

            {/* Floating particles */}
            <div className="splash-particles">
                {PARTICLES.map(p => (
                    <span
                        key={p.id}
                        className="splash-particle"
                        style={{
                            left: p.left,
                            animationDelay: p.animDelay,
                            animationDuration: p.animDuration,
                            fontSize: p.size,
                            opacity: p.opacity,
                        }}
                    >
                        {p.symbol}
                    </span>
                ))}
            </div>

            {/* Main content */}
            <div className="splash-content">
                {/* Logo / Icon area */}
                <div className={`splash-logo-wrap${coinsBurst ? ' splash-logo-burst' : ''}`}>
                    <div className="splash-logo-ring splash-ring-outer" />
                    <div className="splash-logo-ring splash-ring-mid" />
                    <div className="splash-logo-icon">
                        <span className="splash-rupee-symbol">₹</span>
                    </div>
                    {/* Orbit coins */}
                    {[0, 1, 2, 3].map(i => (
                        <div
                            key={i}
                            className="splash-orbit-coin"
                            style={{ '--orbit-i': i }}
                        >
                            ₹
                        </div>
                    ))}
                </div>

                {/* Brand name */}
                <div className="splash-brand">
                    <h1 className="splash-brand-title">
                        <span className="splash-brand-paisa">Paisaa</span>
                        <span className="splash-brand-tracker">Tracker</span>
                    </h1>
                    <p className="splash-brand-tagline">Smart Money. Simple Life.</p>
                </div>

                {/* Progress bar */}
                <div className="splash-progress-wrap">
                    <div className="splash-progress-track">
                        <div
                            className="splash-progress-fill"
                            style={{ width: `${progress}%` }}
                        />
                        <div
                            className="splash-progress-glow"
                            style={{ left: `${progress}%` }}
                        />
                    </div>
                    <div className="splash-progress-pct">{Math.round(progress)}%</div>
                </div>

                {/* Rotating tips */}
                <div className="splash-tips-wrap">
                    <p key={tipIndex} className="splash-tip">
                        {TIPS[tipIndex]}
                    </p>
                </div>
            </div>

            {/* Bottom wave / decoration */}
            <svg className="splash-wave" viewBox="0 0 1440 80" preserveAspectRatio="none">
                <path
                    d="M0,40 C360,80 1080,0 1440,40 L1440,80 L0,80 Z"
                    fill="rgba(42,187,140,0.08)"
                />
                <path
                    d="M0,55 C480,20 960,70 1440,55 L1440,80 L0,80 Z"
                    fill="rgba(42,187,140,0.05)"
                />
            </svg>
        </div>
    );
};

export default SplashLoader;

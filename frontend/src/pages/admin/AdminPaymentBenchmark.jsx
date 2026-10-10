import React, { useState } from 'react';
import { MdSpeed, MdFlashOn, MdPlayArrow, MdLayers, MdCheckCircle, MdTerminal, MdToggleOn, MdToggleOff } from 'react-icons/md';
import { runPaymentBenchmark } from '../../apis/adminApi';

const AdminPaymentBenchmark = () => {
    const [numUsers, setNumUsers] = useState(10);
    const [sandbox, setSandbox] = useState(true);
    const [running, setRunning] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);

    const handleRunBenchmark = async () => {
        setRunning(true);
        setError(null);
        try {
            const data = await runPaymentBenchmark(numUsers, sandbox);
            if (data.success) {
                setResult(data);
            } else {
                setError(data.message || 'Benchmark execution failed');
            }
        } catch (err) {
            console.error("Benchmark error:", err);
            setError(err.response?.data?.detail || err.message || 'Failed to connect to benchmark API');
        } finally {
            setRunning(false);
        }
    };

    const presets = [5, 10, 25, 50, 100];

    return (
        <div className="admin-panel-card" style={{ marginTop: '1.5rem', background: 'var(--card-bg, #1a1f2c)', border: '1px solid var(--border-color, rgba(255,255,255,0.1))', borderRadius: '12px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
                <div>
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.2rem', color: 'var(--text-color, #fff)' }}>
                        <MdSpeed size={24} color="#f59e0b" /> Payment Connection Pool Benchmark
                    </h3>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted, #94a3b8)', marginTop: '4px' }}>
                        Simulate high-concurrency payment creation requests in Sandbox Mode to test latency difference <strong>Without <code>@lru_cache</code> (Unpooled)</strong> vs. <strong>With <code>@lru_cache</code> (Pooled Singleton)</strong>.
                    </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button
                        type="button"
                        className="admin-btn"
                        onClick={() => setSandbox(!sandbox)}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: sandbox ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                            color: sandbox ? '#10b981' : '#ef4444',
                            border: `1px solid ${sandbox ? '#10b981' : '#ef4444'}`,
                            padding: '0.4rem 0.85rem',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            fontSize: '0.85rem',
                            fontWeight: 600
                        }}
                    >
                        {sandbox ? <MdToggleOn size={20} /> : <MdToggleOff size={20} />}
                        Sandbox Mode: {sandbox ? 'ENABLED' : 'DISABLED'}
                    </button>

                    <button
                        type="button"
                        onClick={handleRunBenchmark}
                        disabled={running}
                        className="admin-btn primary"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                            color: '#fff',
                            border: 'none',
                            padding: '0.5rem 1.25rem',
                            borderRadius: '8px',
                            cursor: running ? 'not-allowed' : 'pointer',
                            fontWeight: 700,
                            fontSize: '0.9rem',
                            boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)',
                            opacity: running ? 0.7 : 1
                        }}
                    >
                        {running ? (
                            <>
                                <span className="admin-spinner" style={{ width: '16px', height: '16px' }} />
                                Running Simulation...
                            </>
                        ) : (
                            <>
                                <MdPlayArrow size={20} /> Run Live Benchmark
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Slider & Presets */}
            <div style={{ background: 'rgba(255,255,255,0.03)', padding: '1rem', borderRadius: '8px', marginBottom: '1.5rem', border: '1px solid rgba(255,255,255,0.05)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-color, #cbd5e1)' }}>
                        Simulated Concurrent Users: <span style={{ color: '#3b82f6', fontSize: '1.05rem', fontWeight: 700 }}>{numUsers} Users</span>
                    </label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                        {presets.map(p => (
                            <button
                                key={p}
                                type="button"
                                onClick={() => setNumUsers(p)}
                                style={{
                                    padding: '2px 8px',
                                    fontSize: '0.75rem',
                                    borderRadius: '4px',
                                    border: numUsers === p ? '1px solid #3b82f6' : '1px solid rgba(255,255,255,0.1)',
                                    background: numUsers === p ? '#3b82f6' : 'rgba(255,255,255,0.05)',
                                    color: '#fff',
                                    cursor: 'pointer'
                                }}
                            >
                                {p}
                            </button>
                        ))}
                    </div>
                </div>
                <input
                    type="range"
                    min="1"
                    max="100"
                    value={numUsers}
                    onChange={(e) => setNumUsers(parseInt(e.target.value, 10))}
                    style={{ width: '100%', accentColor: '#3b82f6', cursor: 'pointer' }}
                />
            </div>

            {error && (
                <div style={{ padding: '0.75rem 1rem', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid #ef4444', borderRadius: '8px', color: '#ef4444', marginBottom: '1rem', fontSize: '0.85rem' }}>
                    ❌ {error}
                </div>
            )}

            {/* Results Grid */}
            {result && (
                <div style={{ animation: 'fadeIn 0.3s ease-in-out' }}>
                    {/* Hero Speedup Badge */}
                    <div style={{
                        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(59, 130, 246, 0.15) 100%)',
                        border: '1px solid rgba(16, 185, 129, 0.4)',
                        borderRadius: '10px',
                        padding: '1rem 1.25rem',
                        display: 'flex',
                        alignItems: 'center',
                        justify: 'space-between',
                        marginBottom: '1.25rem',
                        flexWrap: 'wrap',
                        gap: '1rem'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div style={{ background: '#10b981', color: '#fff', borderRadius: '50%', padding: '8px', display: 'flex' }}>
                                <MdFlashOn size={24} />
                            </div>
                            <div>
                                <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#10b981' }}>
                                    🔥 {result.speedup}x Faster Execution Speed
                                </div>
                                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted, #94a3b8)' }}>
                                    <code>@lru_cache</code> container reduced total server latency by <strong>{result.percent_improvement}%</strong>
                                </div>
                            </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted, #94a3b8)' }}>Simulated Population</div>
                            <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#fff' }}>{result.num_users} Users</div>
                        </div>
                    </div>

                    {/* Metric Cards */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                        {/* Unpooled Card */}
                        <div style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '10px', padding: '1rem' }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#ef4444', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>
                                🐢 Scenario A: Without @lru_cache (Unpooled)
                            </div>
                            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#fff' }}>
                                {result.unpooled.total_ms} <span style={{ fontSize: '0.9rem', fontWeight: 400, color: '#94a3b8' }}>ms total</span>
                            </div>
                            <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: '#cbd5e1' }}>
                                ⚡ Avg Latency: <strong>{result.unpooled.avg_ms} ms / user</strong>
                            </div>
                            <div style={{ marginTop: '0.25rem', fontSize: '0.75rem', color: '#94a3b8' }}>
                                🔌 HTTP Sockets Created: <strong>{result.num_users} (Fresh handshake each request)</strong>
                            </div>
                        </div>

                        {/* Pooled Card */}
                        <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '10px', padding: '1rem' }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>
                                🚀 Scenario B: With @lru_cache (Pooled Singleton)
                            </div>
                            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#fff' }}>
                                {result.pooled.total_ms} <span style={{ fontSize: '0.9rem', fontWeight: 400, color: '#94a3b8' }}>ms total</span>
                            </div>
                            <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: '#cbd5e1' }}>
                                ⚡ Avg Latency: <strong>{result.pooled.avg_ms} ms / user</strong>
                            </div>
                            <div style={{ marginTop: '0.25rem', fontSize: '0.75rem', color: '#94a3b8' }}>
                                🔌 HTTP Sockets Created: <strong>1 (Reused via connection pool)</strong>
                            </div>
                        </div>
                    </div>

                    {/* Visual Comparison Bar */}
                    <div style={{ background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '8px', marginBottom: '1.25rem', border: '1px solid rgba(255,255,255,0.05)' }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '0.75rem' }}>Visual Latency Comparison</div>
                        
                        <div style={{ marginBottom: '0.75rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#ef4444', marginBottom: '4px' }}>
                                <span>Unpooled Container (No Cache)</span>
                                <span>{result.unpooled.avg_ms} ms / user</span>
                            </div>
                            <div style={{ width: '100%', background: 'rgba(255,255,255,0.1)', height: '10px', borderRadius: '5px', overflow: 'hidden' }}>
                                <div style={{ width: '100%', background: '#ef4444', height: '100%' }} />
                            </div>
                        </div>

                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#10b981', marginBottom: '4px' }}>
                                <span>Pooled Container (@lru_cache Singleton)</span>
                                <span>{result.pooled.avg_ms} ms / user</span>
                            </div>
                            <div style={{ width: '100%', background: 'rgba(255,255,255,0.1)', height: '10px', borderRadius: '5px', overflow: 'hidden' }}>
                                <div style={{ width: `${Math.max(5, (result.pooled.avg_ms / result.unpooled.avg_ms) * 100)}%`, background: '#10b981', height: '100%', transition: 'width 0.5s ease-out' }} />
                            </div>
                        </div>
                    </div>

                    {/* Console Logs */}
                    <div style={{ background: '#0d1117', border: '1px solid #30363d', borderRadius: '8px', padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: '#8b949e', marginBottom: '0.5rem', fontFamily: 'monospace' }}>
                            <MdTerminal size={16} /> BENCHMARK LOG OUTPUT:
                        </div>
                        <div style={{ fontFamily: 'Consolas, Monaco, monospace', fontSize: '0.8rem', lineHeight: 1.5, color: '#c9d1d9', maxHeight: '180px', overflowY: 'auto' }}>
                            {result.logs?.map((log, idx) => (
                                <div key={idx} style={{
                                    color: log.includes('[UNPOOLED]') ? '#f85149' :
                                           log.includes('[POOLED]') ? '#3fb950' :
                                           log.includes('[SUMMARY]') ? '#d29922' : '#58a6ff'
                                }}>
                                    {log}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminPaymentBenchmark;

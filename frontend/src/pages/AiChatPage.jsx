import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { parseAiPrompt, chatWithAgent, streamAiChat } from '../apis/aiApi';
import { createTransaction } from '../apis/transactionApi';
import { getProfile } from '../apis/profileApi';
import { useAuth } from '../context/AuthContext';
import {
  FiSend, FiTrash2, FiHelpCircle, FiArrowRight,
  FiTrendingUp, FiTarget, FiFileText, FiZap,
  FiCalendar, FiTag, FiCreditCard, FiCheckCircle,
  FiSearch
} from 'react-icons/fi';
import { toast } from 'react-toastify';
import './AiChatPage.css';

const QUICK_CHIPS = [
  { text: "Spending trends", icon: FiTrendingUp },
  { text: "Top expenses", icon: FiFileText },
  { text: "Set Food Budget to ₹5,000", icon: FiTarget },
  { text: "Create Emergency Fund Goal ₹50,000", icon: FiZap },
  { text: "How can I save more?", icon: FiCreditCard },
  { text: "Tips for budgeting", icon: FiZap }
];

const getCategoryStyles = (category) => {
  const cat = category?.toLowerCase() || '';
  if (cat.includes('food') || cat.includes('dining') || cat.includes('restaurant') || cat.includes('coffee')) {
    return { bg: '#FEF3C7', fg: '#F59E0B', icon: '🍽️' };
  }
  if (cat.includes('grocer')) {
    return { bg: '#ECFCCB', fg: '#84CC16', icon: '🛒' };
  }
  if (cat.includes('hous') || cat.includes('rent') || cat.includes('home')) {
    return { bg: '#DBEAFE', fg: '#3B82F6', icon: '🏠' };
  }
  if (cat.includes('transport') || cat.includes('car') || cat.includes('cab')) {
    return { bg: '#EDE9FE', fg: '#8B5CF6', icon: '🚗' };
  }
  if (cat.includes('fuel') || cat.includes('gas') || cat.includes('petrol')) {
    return { bg: '#FFE4E6', fg: '#F43F5E', icon: '⛽' };
  }
  if (cat.includes('travel')) {
    return { bg: '#FFEDD5', fg: '#F97316', icon: '✈️' };
  }
  if (cat.includes('utilit') || cat.includes('bill') || cat.includes('electricity')) {
    return { bg: '#E0F2FE', fg: '#0284C7', icon: '🧾' };
  }
  if (cat.includes('entertain') || cat.includes('movie') || cat.includes('netflix')) {
    return { bg: '#FCE7F3', fg: '#EC4899', icon: '🎬' };
  }
  if (cat.includes('shop') || cat.includes('amazon') || cat.includes('clothes')) {
    return { bg: '#CCFBF1', fg: '#14B8A6', icon: '🛍️' };
  }
  if (cat.includes('health') || cat.includes('medical') || cat.includes('medicine')) {
    return { bg: '#D1FAE5', fg: '#10B981', icon: '🏥' };
  }
  if (cat.includes('educat') || cat.includes('fee')) {
    return { bg: '#FEF9C3', fg: '#EAB308', icon: '📚' };
  }
  if (cat.includes('salary') || cat.includes('income')) {
    return { bg: '#E0E7FF', fg: '#6366F1', icon: '💰' };
  }
  if (cat.includes('invest')) {
    return { bg: '#F3E8FF', fg: '#A855F7', icon: '📈' };
  }
  return { bg: '#F3F4F6', fg: '#6B7280', icon: '📦' };
};

// Parse bold text (**text**) and markdown headers from AI responses
const renderFormattedText = (text) => {
  if (!text) return null;
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    const lines = part.split('\n');
    return lines.map((line, lineIdx) => (
      <React.Fragment key={`${idx}-${lineIdx}`}>
        {lineIdx > 0 && <br />}
        {line}
      </React.Fragment>
    ));
  });
};

const AiChatPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [profile, setProfile] = useState({});
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'ai',
      text: "👋 Hi! I'm **Paisa AI**, your personal autonomous finance agent.\n\nI can **stream real-time financial advice**, **log transactions**, **set monthly budgets**, and **track savings goals**. How can I help you today?",
      type: 'text',
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  // Fetch profile for personalized greeting
  useEffect(() => {
    const fetchUserProfile = async () => {
      try {
        const res = await getProfile();
        if (res.success && res.data) {
          setProfile(res.data);
          const name = res.data.display_name || res.data.email?.split('@')[0] || 'User';
          setMessages(prev => prev.map(m => m.id === 'welcome' ? {
            ...m,
            text: `👋 Hi ${name}! I'm **Paisa AI**, your personal autonomous finance assistant.\n\nI can **stream real-time financial advice**, **log transactions**, **set budgets**, and **create savings goals**. How can I help you today?`
          } : m));
        }
      } catch (err) {
        // fail silently
      }
    };
    fetchUserProfile();
  }, []);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleSend = async (textToSend) => {
    const text = textToSend || inputText;
    if (!text.trim()) return;

    if (!textToSend) setInputText('');

    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    // Add User Message
    const userMsg = {
      id: String(Date.now()),
      sender: 'user',
      text: text,
      type: 'text',
      time: nowTime
    };
    setMessages(prev => [...prev, userMsg]);
    scrollToBottom();
    setIsTyping(true);

    const lowerText = text.toLowerCase().trim();

    // ── Intent 1: Visual Card Queries (Monthly Breakdown, Top Expenses) ────
    const isVisualCardQuery = /\b(spending trend|spending trends|monthly breakdown|top expense|top expenses|top categories)\b/i.test(lowerText);

    // ── Intent 2: Action Commands (Set Budget, Create Goal, Search History) ──
    const isAgentAction = /\b(set\s+(a\s+)?budget|create\s+(a\s+)?(savings\s+)?goal|target\s+of\b|add\s+(a\s+)?budget|set\s+(a\s+)?limit|search\s+tx|query\s+tx|search\s+history)\b/i.test(lowerText);

    // ── Intent 3: Direct Expense/Income Log (Has digits + spending verbs/nouns) ──
    const hasDigits = /\d+/.test(lowerText);
    const hasExpenseKeywords = /\b(spent|paid|bought|expense|cost|salary|received|rs|inr|₹|biryani|pizza|coffee|dinner|lunch|uber|ola|swiggy|zomato|petrol|fuel|rent|grocer)\b/i.test(lowerText);
    const isExpenseLog = hasDigits && hasExpenseKeywords && !lowerText.includes('?') && !isAgentAction;

    try {
      if (isVisualCardQuery) {
        // Call /api/ai/parse to generate rich visual card attachments
        const res = await parseAiPrompt(text);
        if (res.success && res.data) {
          const parsed = res.data;
          const aiMsg = {
            id: String(Date.now() + 1),
            sender: 'ai',
            text: parsed.greeting_response || '',
            type: parsed.top_expenses ? 'top_expenses' : (parsed.monthly_breakdown ? 'monthly_breakdown' : 'text'),
            time: nowTime,
            monthlyBreakdown: parsed.monthly_breakdown,
            topExpenses: parsed.top_expenses,
            insightsTips: parsed.insights_tips
          };
          setMessages(prev => [...prev, aiMsg]);
        }
      } else if (isAgentAction) {
        // Call /api/ai/chat (Gemini Autonomous Function Calling: set_budget, create_savings_goal)
        const res = await chatWithAgent(text);
        if (res.success && res.data) {
          const { message, tool_called, tool_result } = res.data;

          if (tool_called === 'set_budget' && tool_result?.status === 'success') {
            const aiMsg = {
              id: String(Date.now() + 1),
              sender: 'ai',
              text: message,
              type: 'budget_card',
              budgetData: tool_result,
              time: nowTime
            };
            setMessages(prev => [...prev, aiMsg]);
          } else if (tool_called === 'create_savings_goal' && tool_result?.status === 'success') {
            const aiMsg = {
              id: String(Date.now() + 1),
              sender: 'ai',
              text: message,
              type: 'goal_card',
              goalData: tool_result,
              time: nowTime
            };
            setMessages(prev => [...prev, aiMsg]);
          } else if (tool_called === 'query_expense_history' && tool_result?.status === 'success') {
            const aiMsg = {
              id: String(Date.now() + 1),
              sender: 'ai',
              text: message,
              type: 'history_card',
              historyData: tool_result,
              time: nowTime
            };
            setMessages(prev => [...prev, aiMsg]);
          } else {
            const aiMsg = {
              id: String(Date.now() + 1),
              sender: 'ai',
              text: message,
              type: 'text',
              time: nowTime
            };
            setMessages(prev => [...prev, aiMsg]);
          }
        }
      } else if (isExpenseLog) {
        // Call /api/ai/parse to show interactive Transaction Card with Confirm & Save / Cancel
        const res = await parseAiPrompt(text);
        if (res.success && res.data) {
          const parsed = res.data;
          const aiMsg = {
            id: String(Date.now() + 1),
            sender: 'ai',
            type: 'transaction_card',
            parsedData: parsed,
            status: 'pending',
            time: nowTime
          };
          setMessages(prev => [...prev, aiMsg]);
        }
      } else {
        // ── Default: Real-Time SSE Streaming (/api/ai/chat/stream) ─────────
        // For questions, advice ("How can I save?", "Tips for budgeting", etc.)
        const aiMsgId = String(Date.now() + 1);
        const aiMsg = {
          id: aiMsgId,
          sender: 'ai',
          text: '',
          type: 'text',
          time: nowTime
        };
        setMessages(prev => [...prev, aiMsg]);
        setIsTyping(false); // Words start streaming immediately

        await streamAiChat(
          text,
          (chunk) => {
            setMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, text: m.text + chunk } : m));
            scrollToBottom();
          },
          () => {
            scrollToBottom();
          },
          (err) => {
            console.log('[Streaming Error]:', err);
            setMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, text: "Sorry, I had trouble streaming the advice. Please try again." } : m));
          }
        );
      }
    } catch (err) {
      console.log('[AI Chat Error]:', err.response?.data || err.message);
      const errorMsg = {
        id: String(Date.now() + 1),
        sender: 'ai',
        text: "Sorry, I couldn't complete that action. Please verify your details and try again.",
        type: 'text',
        time: nowTime
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsTyping(false);
      scrollToBottom();
    }
  };

  const handleConfirmTransaction = async (msgId, parsedData) => {
    try {
      const userId = String(user);
      const amountVal = parseFloat(parsedData.amount);
      const finalAmount = parsedData.type === 'expense' ? -Math.abs(amountVal) : Math.abs(amountVal);

      const payload = {
        user_id: userId,
        description: parsedData.description || 'AI Transaction',
        amount: finalAmount,
        category: parsedData.category,
        account: parsedData.account,
        date: parsedData.date
      };

      const res = await createTransaction(payload);
      if (res.success) {
        setMessages(prev => prev.map(m => m.id === msgId ? { ...m, status: 'confirmed' } : m));
        toast.success('Transaction saved successfully!');
      }
    } catch (error) {
      console.log('[AI Save Error]:', error.response?.data || error.message);
      toast.error('Failed to save transaction');
    }
  };

  const handleCancelTransaction = (msgId) => {
    setMessages(prev => prev.map(m => m.id === msgId ? { ...m, status: 'cancelled' } : m));
  };

  const handleClearChat = () => {
    if (window.confirm('Are you sure you want to clear this conversation history?')) {
      const name = profile.display_name || profile.email?.split('@')[0] || 'User';
      setMessages([
        {
          id: 'welcome',
          sender: 'ai',
          text: `👋 Hi ${name}! I'm **Paisa AI**, your personal autonomous finance assistant.\n\nI can **stream real-time financial advice**, **log transactions**, **set budgets**, and **create savings goals**. How can I help you today?`,
          type: 'text',
          time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const renderMessage = (item) => {
    if (item.sender === 'user') {
      return (
        <div key={item.id} className="chat-msg user-msg">
          <div className="chat-bubble-wrapper">
            <div className="user-bubble">
              <p>{item.text}</p>
            </div>
            <span className="bubble-time right">{item.time}</span>
          </div>
        </div>
      );
    }

    // AI Text Message
    if (item.type === 'text') {
      return (
        <div key={item.id} className="chat-msg ai-msg">
          <div className="ai-avatar"><span>🤖</span></div>
          <div className="chat-bubble-wrapper">
            <div className="ai-bubble">
              <p>{renderFormattedText(item.text)}</p>
            </div>
            <span className="bubble-time">{item.time}</span>
          </div>
        </div>
      );
    }

    // Agent Action: Budget Card
    if (item.type === 'budget_card') {
      const b = item.budgetData;
      return (
        <div key={item.id} className="chat-msg ai-msg">
          <div className="ai-avatar"><span>🤖</span></div>
          <div className="chat-bubble-wrapper">
            {item.text && (
              <div className="ai-bubble" style={{ marginBottom: 12 }}>
                <p>{renderFormattedText(item.text)}</p>
              </div>
            )}
            <div className="chat-rich-card agent-action-card budget-action-card">
              <div className="rich-card-header">
                <div className="rich-card-icon budget-icon">🎯</div>
                <div>
                  <h4>Monthly Budget Configured</h4>
                  <p className="rich-card-sub">Active for {b.month}/{b.year}</p>
                </div>
                <span className="action-status-pill success"><FiCheckCircle size={12} /> Active</span>
              </div>
              <div className="agent-action-details">
                <div className="action-detail-row">
                  <span className="detail-label">Category:</span>
                  <span className="detail-value highlight">{b.category}</span>
                </div>
                <div className="action-detail-row">
                  <span className="detail-label">Monthly Limit:</span>
                  <span className="detail-value amount-badge">₹{Number(b.limit || b.amount).toFixed(2)}</span>
                </div>
              </div>
              <button className="rich-card-action" onClick={() => navigate('/budgets')}>
                Manage All Budgets <FiArrowRight size={14} />
              </button>
            </div>
            <span className="bubble-time">{item.time}</span>
          </div>
        </div>
      );
    }

    // Agent Action: Savings Goal Card
    if (item.type === 'goal_card') {
      const g = item.goalData;
      return (
        <div key={item.id} className="chat-msg ai-msg">
          <div className="ai-avatar"><span>🤖</span></div>
          <div className="chat-bubble-wrapper">
            {item.text && (
              <div className="ai-bubble" style={{ marginBottom: 12 }}>
                <p>{renderFormattedText(item.text)}</p>
              </div>
            )}
            <div className="chat-rich-card agent-action-card goal-action-card">
              <div className="rich-card-header">
                <div className="rich-card-icon goal-icon">🏆</div>
                <div>
                  <h4>Savings Goal Created</h4>
                  <p className="rich-card-sub">{g.name}</p>
                </div>
                <span className="action-status-pill success"><FiCheckCircle size={12} /> Saved</span>
              </div>
              <div className="agent-action-details">
                <div className="action-detail-row">
                  <span className="detail-label">Target Amount:</span>
                  <span className="detail-value amount-badge">₹{Number(g.target_amount).toFixed(2)}</span>
                </div>
                {g.target_date && (
                  <div className="action-detail-row">
                    <span className="detail-label">Target Date:</span>
                    <span className="detail-value">{g.target_date}</span>
                  </div>
                )}
              </div>
              <button className="rich-card-action" onClick={() => navigate('/savings')}>
                View Savings Progress <FiArrowRight size={14} />
              </button>
            </div>
            <span className="bubble-time">{item.time}</span>
          </div>
        </div>
      );
    }

    // Agent Action: History Query Card
    if (item.type === 'history_card') {
      const h = item.historyData;
      return (
        <div key={item.id} className="chat-msg ai-msg">
          <div className="ai-avatar"><span>🤖</span></div>
          <div className="chat-bubble-wrapper">
            {item.text && (
              <div className="ai-bubble" style={{ marginBottom: 12 }}>
                <p>{renderFormattedText(item.text)}</p>
              </div>
            )}
            <div className="chat-rich-card">
              <div className="rich-card-header">
                <div className="rich-card-icon">📜</div>
                <div>
                  <h4>Transaction History Result</h4>
                  <p className="rich-card-sub">{h.count} records queried · Total: {h.total_expense_queried}</p>
                </div>
              </div>
              <div className="tx-list-section">
                {h.transactions?.map((tx, idx) => {
                  const styleConfig = getCategoryStyles(tx.category);
                  return (
                    <div key={idx} className="tx-row">
                      <div className="tx-icon" style={{ backgroundColor: styleConfig.bg }}>
                        <span>{styleConfig.icon}</span>
                      </div>
                      <div className="tx-info">
                        <span className="tx-desc">{tx.description}</span>
                        <span className="tx-meta">{tx.category} · {tx.date}</span>
                      </div>
                      <span className="tx-amount">{tx.amount}</span>
                    </div>
                  );
                })}
              </div>
              <button className="rich-card-action" onClick={() => navigate('/transactions')}>
                View In Ledger <FiArrowRight size={14} />
              </button>
            </div>
            <span className="bubble-time">{item.time}</span>
          </div>
        </div>
      );
    }

    // Top Expenses Card
    if (item.type === 'top_expenses') {
      const data = item.topExpenses;
      if (!data || !data.transactions) return null;
      return (
        <div key={item.id} className="chat-msg ai-msg">
          <div className="ai-avatar"><span>🤖</span></div>
          <div className="chat-bubble-wrapper">
            {item.text && (
              <div className="ai-bubble" style={{ marginBottom: 12 }}>
                <p>{renderFormattedText(item.text)}</p>
              </div>
            )}
            <div className="chat-rich-card">
              <div className="rich-card-header">
                <div className="rich-card-icon">🧾</div>
                <div>
                  <h4>Top Expenses</h4>
                  <p className="rich-card-sub">Highest transactions this month</p>
                </div>
              </div>
              <div className="tx-list-section">
                {data.transactions.map((tx, idx) => {
                  const styleConfig = getCategoryStyles(tx.category);
                  return (
                    <div key={idx} className="tx-row">
                      <div className="tx-icon" style={{ backgroundColor: styleConfig.bg }}>
                        <span>{styleConfig.icon}</span>
                      </div>
                      <div className="tx-info">
                        <span className="tx-desc">{tx.description}</span>
                        <span className="tx-meta">{tx.category} · {tx.date}</span>
                      </div>
                      <span className="tx-amount">{tx.amount}</span>
                    </div>
                  );
                })}
                {data.transactions.length === 0 && <p className="empty-text">No transactions found</p>}
              </div>
              <button className="rich-card-action" onClick={() => navigate('/transactions')}>
                View Full Ledger <FiArrowRight size={14} />
              </button>
            </div>
            <span className="bubble-time">{item.time}</span>
          </div>
        </div>
      );
    }

    // Monthly Breakdown Card
    if (item.type === 'monthly_breakdown') {
      const data = item.monthlyBreakdown;
      if (!data) return null;
      return (
        <div key={item.id} className="chat-msg ai-msg">
          <div className="ai-avatar"><span>🤖</span></div>
          <div className="chat-bubble-wrapper">
            {item.text && (
              <div className="ai-bubble" style={{ marginBottom: 12 }}>
                <p>{renderFormattedText(item.text)}</p>
              </div>
            )}
            <div className="chat-rich-card">
              <div className="rich-card-header">
                <div className="rich-card-icon">📊</div>
                <div>
                  <h4>Monthly Breakdown</h4>
                  <p className="rich-card-sub">{data.date_range}</p>
                </div>
              </div>
              <div className="summary-row">
                <div className="summary-col">
                  <span className="summary-label">Spent</span>
                  <span className="summary-value danger">{data.spent}</span>
                </div>
                <div className="summary-col">
                  <span className="summary-label">Income</span>
                  <span className="summary-value success">{data.income}</span>
                </div>
                <div className="summary-col">
                  <span className="summary-label">Saved</span>
                  <span className="summary-value primary">{data.saved}</span>
                </div>
              </div>
              <div className="progress-section">
                {data.categories && data.categories.map((cat, idx) => {
                  const styleConfig = getCategoryStyles(cat.category);
                  return (
                    <div key={idx} className="progress-row">
                      <div className="progress-info">
                        <div className="progress-cat-label">
                          <span className="progress-cat-icon">{styleConfig.icon}</span>
                          <span>{cat.category}</span>
                        </div>
                        <span className="progress-cat-value">{cat.amount} · {cat.percentage}%</span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${cat.percentage}%`, backgroundColor: styleConfig.fg }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <button className="rich-card-action" onClick={() => navigate('/reports')}>
                View Full Report <FiArrowRight size={14} />
              </button>
            </div>
            <span className="bubble-time">{item.time}</span>
          </div>
        </div>
      );
    }

    // Insights Tips Card
    if (item.type === 'insights_tips') {
      const tips = item.insightsTips;
      if (!tips) return null;
      const circledNumbers = { 1: '①', 2: '②', 3: '③', 4: '④', 5: '⑤' };
      return (
        <div key={item.id} className="chat-msg ai-msg">
          <div className="ai-avatar"><span>🤖</span></div>
          <div className="chat-bubble-wrapper">
            {item.text && (
              <div className="ai-bubble" style={{ marginBottom: 12 }}>
                <p>{renderFormattedText(item.text)}</p>
              </div>
            )}
            <div className="chat-rich-card insights-card">
              <h4 className="insights-header">Here are 3 smart tips based on your habits 💡</h4>
              <div className="tips-list">
                {tips.map((tip, idx) => (
                  <div key={idx} className="tip-row">
                    <span className="tip-number" style={{ color: tip.color }}>
                      {circledNumbers[tip.id] || '•'}
                    </span>
                    <div className="tip-content">
                      <span className="tip-title" style={{ color: tip.color }}>{tip.title}</span>
                      <span className="tip-desc">{tip.description}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <span className="bubble-time">{item.time}</span>
          </div>
        </div>
      );
    }

    // Transaction Card
    if (item.type === 'transaction_card') {
      const { amount, category, account, date, description, type } = item.parsedData;
      const styleConfig = getCategoryStyles(category);
      const isConfirmed = item.status === 'confirmed';
      const isCancelled = item.status === 'cancelled';
      const isIncome = type === 'income';

      return (
        <div key={item.id} className="chat-msg ai-msg">
          <div className="ai-avatar"><span>🤖</span></div>
          <div className="chat-bubble-wrapper">
            <div className={`chat-tx-card ${isConfirmed ? 'confirmed' : ''} ${isCancelled ? 'cancelled' : ''}`}>
              <div className="tx-card-header">
                <span>✨ AI Parsed Transaction</span>
                {isConfirmed && <span className="status-badge saved">SAVED</span>}
                {isCancelled && <span className="status-badge cancelled">CANCELLED</span>}
              </div>
              <div className="tx-card-body">
                <div className="tx-card-amount-row">
                  <span className="tx-card-title">{description}</span>
                  <span className={`tx-card-amount ${isIncome ? 'income' : 'expense'}`}>
                    {isIncome ? '+' : '-'}₹{Number(amount).toFixed(2)}
                  </span>
                </div>
                <div className="tx-card-grid">
                  <div className="tx-card-grid-row">
                    <FiTag size={15} />
                    <span className="grid-label">Category:</span>
                    <span className="category-badge" style={{ backgroundColor: styleConfig.bg, color: styleConfig.fg }}>
                      {styleConfig.icon} {category}
                    </span>
                  </div>
                  <div className="tx-card-grid-row">
                    <FiCreditCard size={15} />
                    <span className="grid-label">Wallet:</span>
                    <span className="grid-value">{account}</span>
                  </div>
                  <div className="tx-card-grid-row">
                    <FiCalendar size={15} />
                    <span className="grid-label">Date:</span>
                    <span className="grid-value">
                      {new Date(date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                  </div>
                </div>
                {item.status === 'pending' && (
                  <div className="tx-card-actions">
                    <button className="tx-cancel-btn" onClick={() => handleCancelTransaction(item.id)}>Cancel</button>
                    <button className="tx-confirm-btn" onClick={() => handleConfirmTransaction(item.id, item.parsedData)}>Confirm & Save</button>
                  </div>
                )}
              </div>
            </div>
            <span className="bubble-time">{item.time}</span>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="ai-chat-page">
      {/* Chat Header */}
      <div className="chat-header">
        <div className="chat-header-left">
          <div className="chat-header-avatar">
            <span>🤖</span>
          </div>
          <div className="chat-header-info">
            <h2>Paisa AI</h2>
            <div className="chat-status">
              <span className="status-dot" />
              <span>Autonomous Financial Agent</span>
            </div>
          </div>
        </div>
        <div className="chat-header-actions">
          <button className="chat-header-btn" onClick={handleClearChat} title="Clear chat">
            <FiTrash2 size={18} />
          </button>
          <button
            className="chat-header-btn"
            onClick={() => toast.info("Try commands: 'Spent 500 on dinner', 'Set budget of ₹6000 for Food', or 'How can I save more this month?'")}
            title="Help"
          >
            <FiHelpCircle size={18} />
          </button>
        </div>
      </div>

      {/* Quick Action Chips */}
      <div className="quick-chips-bar">
        {QUICK_CHIPS.map((chip, idx) => {
          const ChipIcon = chip.icon;
          return (
            <button
              key={idx}
              className="quick-chip"
              onClick={() => handleSend(chip.text)}
            >
              <ChipIcon size={13} />
              <span>{chip.text}</span>
            </button>
          );
        })}
      </div>

      {/* Chat Messages */}
      <div className="chat-messages">
        {messages.map(msg => renderMessage(msg))}

        {/* Typing Indicator */}
        {isTyping && (
          <div className="chat-msg ai-msg">
            <div className="ai-avatar"><span>🤖</span></div>
            <div className="chat-bubble-wrapper">
              <div className="ai-bubble typing-bubble">
                <div className="typing-dots">
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Bar */}
      <div className="chat-input-bar">
        <div className="chat-input-wrapper">
          <input
            ref={inputRef}
            type="text"
            className="chat-input"
            placeholder="E.g., 'Spent ₹450 at KFC', 'Set food budget ₹6000', 'How can I save more?'..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isTyping}
          />
          <button
            className={`chat-send-btn ${inputText.trim() ? 'active' : ''}`}
            onClick={() => handleSend()}
            disabled={!inputText.trim() || isTyping}
          >
            <FiSend size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AiChatPage;

// frontend/src/pages/StatsPage.jsx
import React, { useEffect, useState, useRef, useCallback } from "react";
import { getChartsData } from "../apis/dashboardApi";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { useTheme } from "../context/ThemeContext";
import {
    MdRestaurant, MdLocalGroceryStore, MdHome, MdDirectionsCar,
    MdLocalGasStation, MdFlight, MdReceipt, MdMovie, MdShoppingBag,
    MdLocalHospital, MdSchool, MdPayments, MdTrendingUp, MdMoreHoriz
} from "react-icons/md";
import { FiCalendar, FiArrowUpRight, FiTrendingUp, FiTrendingDown } from "react-icons/fi";
import "./StatsPage.css";

const CURRENCY_SYMBOLS = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };
const symbol = CURRENCY_SYMBOLS["INR"];

// Theme Colors to match mobile
const COLORS = {
    primary: '#2ABB8C',
    get primaryLight() { return document.documentElement.getAttribute('data-theme') === 'dark' ? '#1F3F35' : '#E6F8F0'; },
    get background() { return document.documentElement.getAttribute('data-theme') === 'dark' ? '#1A1F1C' : '#F8FBFF'; },
    get card() { return document.documentElement.getAttribute('data-theme') === 'dark' ? '#242B27' : '#FFFFFF'; },
    get text() { return document.documentElement.getAttribute('data-theme') === 'dark' ? '#E1E8E4' : '#111827'; },
    get textMuted() { return document.documentElement.getAttribute('data-theme') === 'dark' ? '#8BA094' : '#6B7280'; },
    get border() { return document.documentElement.getAttribute('data-theme') === 'dark' ? '#323E37' : '#F3F4F6'; },
    housing: '#3B82F6', food: '#F59E0B', transport: '#EF4444', others: '#10B981',
};

const CHART_COLORS = [
    COLORS.housing, COLORS.food, COLORS.transport, COLORS.others,
    '#8B5CF6', '#EC4899', '#14B8A6', '#F43F5E', '#84CC16', '#06B6D4', '#EAB308'
];

const TIME_FILTERS = ['Day', 'Week', 'Month', 'Year'];

const getCategoryStyles = (category) => {
    const cat = category?.toLowerCase() || '';
    if (cat.includes('food') || cat.includes('dining') || cat.includes('restaurant')) return { bg: '#FEF3C7', fg: '#F59E0B', icon: MdRestaurant };
    if (cat.includes('grocer')) return { bg: '#ECFCCB', fg: '#84CC16', icon: MdLocalGroceryStore };
    if (cat.includes('hous') || cat.includes('rent') || cat.includes('home')) return { bg: '#DBEAFE', fg: '#3B82F6', icon: MdHome };
    if (cat.includes('transport') || cat.includes('car')) return { bg: '#EDE9FE', fg: '#8B5CF6', icon: MdDirectionsCar };
    if (cat.includes('fuel') || cat.includes('gas')) return { bg: '#FFE4E6', fg: '#F43F5E', icon: MdLocalGasStation };
    if (cat.includes('travel')) return { bg: '#FFEDD5', fg: '#F97316', icon: MdFlight };
    if (cat.includes('utilit') || cat.includes('bill')) return { bg: '#E0F2FE', fg: '#0284C7', icon: MdReceipt };
    if (cat.includes('entertain') || cat.includes('movie')) return { bg: '#FCE7F3', fg: '#EC4899', icon: MdMovie };
    if (cat.includes('shop')) return { bg: '#CCFBF1', fg: '#14B8A6', icon: MdShoppingBag };
    if (cat.includes('health') || cat.includes('medical')) return { bg: '#D1FAE5', fg: '#10B981', icon: MdLocalHospital };
    if (cat.includes('educat')) return { bg: '#FEF9C3', fg: '#EAB308', icon: MdSchool };
    if (cat.includes('salary') || cat.includes('income')) return { bg: '#E0E7FF', fg: '#6366F1', icon: MdPayments };
    if (cat.includes('invest')) return { bg: '#F3E8FF', fg: '#A855F7', icon: MdTrendingUp };
    return { bg: '#F3F4F6', fg: '#6B7280', icon: MdMoreHoriz };
};

const getDayName = (dateString, isDateObj = false) => {
    const d = isDateObj ? dateString : new Date(dateString);
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return days[d.getDay()];
};

const getMonday = (date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
};

const getISOWeekNumber = (date) => {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
};

const getLocalYMD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseLocalDate = (ymd) => { const [y, m, d] = ymd.split('-'); return new Date(y, m - 1, d); };


// Components

const DateFilter = ({ timeFilter, setTimeFilter }) => (
    <div className="stats-segment-control">
        {TIME_FILTERS.map(filter => (
            <div
                key={filter}
                className={`stats-segment ${timeFilter === filter ? 'active' : ''}`}
                onClick={() => setTimeFilter(filter)}
            >
                {filter}
            </div>
        ))}
    </div>
);

const NetSavingsCard = ({ timeFilter, selectedDate, totalIncome, totalSpent, savingsPercentile, incomeChange, expenseChange }) => {
    const { isDark } = useTheme();
    const netSavings = totalIncome - totalSpent;
    const formattedSavings = netSavings >= 0 ? `${symbol}${netSavings.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `-${symbol}${Math.abs(netSavings).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const incChangeStr = incomeChange >= 0 ? `+${incomeChange}%` : `${incomeChange}%`;
    const expChangeStr = expenseChange >= 0 ? `+${expenseChange}%` : `${expenseChange}%`;

    const getWeekRangeLabel = (date) => {
        const d = new Date(date);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(d.setDate(diff));
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        const options = { month: 'short', day: 'numeric' };
        return `${monday.toLocaleDateString(undefined, options)} - ${sunday.toLocaleDateString(undefined, options)}`;
    };

    let titleLabel = `Net Savings this ${timeFilter.toLowerCase()}`;
    if (timeFilter === 'Day') titleLabel = `Net Savings on ${new Date(selectedDate).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}`;
    else if (timeFilter === 'Week') titleLabel = `Net Savings on ${getWeekRangeLabel(selectedDate)}`;
    else if (timeFilter === 'Month') titleLabel = `Net Savings in ${new Date(selectedDate).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`;
    else if (timeFilter === 'Year') titleLabel = `Net Savings in ${new Date(selectedDate).getFullYear()}`;

    return (
        <div className="stats-savings-card">
            <div className="savings-title">{titleLabel}</div>
            <div className="savings-amount-row">
                <div className="savings-amount">{formattedSavings}</div>
                <div className="savings-badge" style={{ backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5' }}>
                    <FiArrowUpRight size={14} style={{ marginRight: 4 }} />
                    <span className="savings-badge-text">Better than {savingsPercentile}% of {timeFilter.toLowerCase() === 'day' ? 'days' : timeFilter.toLowerCase() + 's'}</span>
                </div>
            </div>

            <div className="savings-split-row">
                <div className="savings-split-box" style={{ backgroundColor: isDark ? 'rgba(42, 187, 140, 0.15)' : '#F2FAF7' }}>
                    <div className="split-title">Total Income</div>
                    <div className="split-amount">{symbol}{totalIncome.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    <div className={incomeChange >= 0 ? "split-subtext-pos" : "split-subtext-neg"}>{incChangeStr} vs last {timeFilter.toLowerCase()}</div>
                </div>
                <div className="savings-split-box" style={{ backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FFF9F9' }}>
                    <div className="split-title">Total Expenses</div>
                    <div className="split-amount">{symbol}{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    <div className={expenseChange >= 0 ? "split-subtext-pos" : "split-subtext-neg"}>{expChangeStr} vs last {timeFilter.toLowerCase()}</div>
                </div>
            </div>
        </div>
    );
};

const WeeklyBarChart = ({ timeFilter, selectedDate, setSelectedDate, totalSpent, expenseChange, barData }) => {
    const { isDark } = useTheme();
    const chartHeight = 150;
    const scrollContainerRef = useRef(null);

    // Auto-scroll to center the active bar
    useEffect(() => {
        if (!scrollContainerRef.current || !barData || barData.length === 0) return;

        const activeIndex = barData.findIndex(item => (item.date && item.date === selectedDate));
        if (activeIndex !== -1) {
            setTimeout(() => {
                const container = scrollContainerRef.current;
                const barElements = container?.querySelectorAll('.bar-slot');
                if (container && barElements && barElements[activeIndex]) {
                    const targetBar = barElements[activeIndex];
                    const scrollLeft = targetBar.offsetLeft - (container.offsetWidth / 2) + (targetBar.offsetWidth / 2);
                    container.scrollTo({ left: scrollLeft, behavior: 'smooth' });
                }
            }, 50);
        }
    }, [selectedDate, barData]);

    let displayDateName = '';
    let footerDateLabel = '';

    if (timeFilter === 'Day') {
        const isToday = selectedDate === getLocalYMD(new Date());
        displayDateName = isToday ? 'TODAY' : getDayName(parseLocalDate(selectedDate), true).toUpperCase();
        footerDateLabel = parseLocalDate(selectedDate).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    } else if (timeFilter === 'Week') {
        const monday = parseLocalDate(selectedDate);
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        const weekNum = getISOWeekNumber(monday);
        displayDateName = `WEEK ${weekNum}`;
        footerDateLabel = `${monday.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} - ${sunday.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${sunday.getFullYear()}`;
    } else if (timeFilter === 'Month') {
        const d = parseLocalDate(selectedDate);
        displayDateName = `${d.toLocaleDateString(undefined, { month: 'long' }).toUpperCase()} ${d.getFullYear()}`;
        footerDateLabel = `${d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`;
    } else if (timeFilter === 'Year') {
        const d = parseLocalDate(selectedDate);
        displayDateName = `${d.getFullYear()}`;
        footerDateLabel = `${d.getFullYear()}`;
    }

    const trendTitle = timeFilter === 'Day' ? 'DAILY' : timeFilter === 'Week' ? 'WEEKLY' : timeFilter === 'Month' ? 'MONTHLY' : 'YEARLY';

    // In web, we just render the bar slots.
    const maxBarValue = Math.max(...(barData?.map(d => d.value) || []), 1);

    return (
        <div className="stats-chart-card">
            <div className="chart-header-row">
                <div>
                    <div className="chart-title">{trendTitle} SPENDING TREND</div>
                    <div className="chart-total-row">
                        <div className="total-amount">{symbol}{totalSpent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        <div className="header-day-badge">{displayDateName}</div>
                    </div>
                </div>
                <div className="trend-badge" style={{ backgroundColor: expenseChange <= 0 ? '#ECFDF5' : '#FEF2F2' }}>
                    {expenseChange <= 0 ? <FiTrendingDown size={14} color="#10B981" /> : <FiTrendingUp size={14} color="#EF4444" />}
                    <span className="trend-text" style={{ color: expenseChange <= 0 ? '#10B981' : '#EF4444' }}>{expenseChange > 0 ? '+' : ''}{expenseChange}%</span>
                </div>
            </div>

            <div className="bar-chart-container" style={{ height: chartHeight + 40 }} ref={scrollContainerRef}>
                {barData && barData.map((item, index) => {
                    const isActive = item.date === selectedDate;
                    const fillHeight = Math.max(12, (item.value / maxBarValue) * chartHeight);
                    return (
                        <div key={index} className="bar-slot" onClick={() => { if (item.date) setSelectedDate(item.date); }}>
                            <div className="bar-track">
                                <div className="bar-fill" style={{ height: `${fillHeight}px`, backgroundColor: isActive ? COLORS.primary : COLORS.primaryLight }}></div>
                            </div>
                            <div className="bar-label" style={{ color: isActive ? COLORS.primary : COLORS.textMuted, fontWeight: isActive ? '700' : '400' }}>{item.label}</div>
                        </div>
                    );
                })}
            </div>
            <div className="chart-footer-label">{footerDateLabel}</div>
        </div>
    );
};

const CategoryDonutAndList = ({ pieData, totalSpent }) => {
    const { isDark } = useTheme();
    return (
        <div className="stats-breakdown-container">
            <div className="section-header-row">
                <div className="section-header">Category Breakdown</div>
                <div className="see-all-text">See All</div>
            </div>

            <div className="stats-donut-card">
                <div className="donut-top-section">
                    <div className="donut-wrapper">
                        <ResponsiveContainer width="100%" height={160}>
                            <PieChart>
                                <Pie
                                    data={pieData.length > 0 ? pieData : [{ name: "No Data", value: 1, color: '#E8ECF4' }]}
                                    innerRadius={50}
                                    outerRadius={75}
                                    paddingAngle={2}
                                    dataKey="value"
                                    stroke="none"
                                >
                                    {pieData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.color} />
                                    ))}
                                </Pie>
                                <Tooltip 
                                    formatter={(value) => `${symbol}${value.toLocaleString()}`} 
                                    contentStyle={{ 
                                        borderRadius: '12px', 
                                        border: 'none', 
                                        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                                        backgroundColor: isDark ? '#2C3530' : '#FFF',
                                        color: isDark ? '#E1E8E4' : '#333'
                                    }} 
                                    itemStyle={{ color: isDark ? '#E1E8E4' : '#333' }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                        <div className="donut-center-text">
                            <div className="donut-center-label">TOTAL</div>
                            <div className="donut-center-value">{symbol}{totalSpent >= 1000 ? (totalSpent / 1000).toFixed(1) + 'k' : totalSpent}</div>
                        </div>
                    </div>

                    <div className="pie-legend-side">
                        {pieData.map((item, idx) => (
                            <div key={`leg-${idx}`} className="legend-side-item">
                                <div className="legend-dot" style={{ backgroundColor: item.color }}></div>
                                <div className="legend-side-label">{item.name}</div>
                                <div className="legend-side-percent">({item.percentage}%)</div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="divider" />

                <div className="category-list">
                    {pieData.map((item, index) => {
                        const styleConfig = getCategoryStyles(item.name);
                        const IconComponent = styleConfig.icon;
                        return (
                            <div key={`cat-${index}`} className="stats-category-item list-row">
                                <div className="stats-cat-left">
                                    <div className="stats-cat-icon-bg" style={{ backgroundColor: styleConfig.bg }}>
                                        <IconComponent size={20} color={styleConfig.fg} />
                                    </div>
                                    <div className="stats-cat-details">
                                        <div className="stats-cat-name">{item.name}</div>
                                        <div className="stats-cat-subtext">Expenses for {item.name.toLowerCase()}</div>
                                    </div>
                                </div>
                                <div className="stats-cat-right">
                                    <div className="stats-cat-amount">-{symbol}{item.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                                    <div className="stats-cat-percent">{item.percentage}%</div>
                                </div>
                            </div>
                        )
                    })}
                    {pieData.length === 0 && <div className="stats-empty-text">No expenses logged yet</div>}
                </div>
            </div>
        </div>
    );
};

const HighlightsCard = ({ totalIncome, totalSpent, incomeChange, expenseChange, pieData, timeFilter, savingsPercentile }) => {
    const netSavings = totalIncome - totalSpent;
    const savingsRate = totalIncome > 0 ? ((netSavings / totalIncome) * 100).toFixed(1) : 0;
    const isSaving = netSavings >= 0;
    const topCat = pieData && pieData.length > 0 ? pieData[0] : null;

    const incomeTrend = incomeChange > 0 ? `+${incomeChange}% vs last ${timeFilter.toLowerCase()}` : incomeChange < 0 ? `${incomeChange}% vs last ${timeFilter.toLowerCase()}` : 'Same as last period';
    const expenseTrend = expenseChange > 0 ? `+${expenseChange}% vs last ${timeFilter.toLowerCase()}` : expenseChange < 0 ? `${expenseChange}% vs last ${timeFilter.toLowerCase()}` : 'Same as last period';

    const getStreakLabel = () => {
        if (savingsPercentile >= 80) return 'Top saver 🏆';
        if (savingsPercentile >= 60) return 'Great discipline';
        if (savingsPercentile >= 40) return 'On track 👍';
        return 'Room to improve';
    };

    if (totalIncome === 0 && totalSpent === 0) {
        return (
            <div className="stats-chart-card">
                <div className="section-header-row"><div className="section-header">Highlights</div><div className="auto-gen-text">Auto-generated</div></div>
                <div className="stats-empty-text">No data available for this period</div>
            </div>
        );
    }

    return (
        <div className="stats-chart-card highlight-card">
            <div className="section-header-row"><div className="section-header">Highlights</div><div className="auto-gen-text">Auto-generated</div></div>

            <div className="highlight-row">
                <div className="highlight-info">
                    <div className="highlight-title">{isSaving ? 'Savings rate' : 'Over budget'}</div>
                    <div className="highlight-main">{isSaving ? `${savingsRate}% of income saved` : `${symbol}${Math.abs(netSavings).toLocaleString(undefined, { maximumFractionDigits: 0 })} over budget`}</div>
                </div>
                <div className="highlight-badge" style={{ backgroundColor: isSaving ? '#ECFDF5' : '#FEF2F2', color: isSaving ? '#10B981' : '#EF4444' }}>
                    {getStreakLabel()}
                </div>
            </div>
            <div className="divider-light" />

            <div className="highlight-row">
                <div className="highlight-info">
                    <div className="highlight-title">Top spending category</div>
                    <div className="highlight-main">{topCat ? `${topCat.name} · ${symbol}${topCat.value.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : 'No expenses this period'}</div>
                </div>
                {topCat && <div className="highlight-right-positive">{topCat.percentage}% of spend</div>}
            </div>
            <div className="divider-light" />

            <div className="highlight-row">
                <div className="highlight-info">
                    <div className="highlight-title">Income trend</div>
                    <div className="highlight-main">{incomeTrend}</div>
                </div>
                <div className="highlight-right-link" style={{ color: expenseChange <= 0 ? '#10B981' : '#EF4444' }}>Spend {expenseTrend}</div>
            </div>
        </div>
    );
}

const StatsPage = () => {
    const { isDark } = useTheme();
    const [loading, setLoading] = useState(true);

    // UI State
    const [timeFilter, setTimeFilter] = useState('Month');
    const [selectedDate, setSelectedDate] = useState(getLocalYMD(new Date()));

    // Data State
    const [pieData, setPieData] = useState([]);
    const [barData, setBarData] = useState([]);
    const [totalSpent, setTotalSpent] = useState(0);
    const [totalIncome, setTotalIncome] = useState(0);
    const [incomeChange, setIncomeChange] = useState(0);
    const [expenseChange, setExpenseChange] = useState(0);
    const [savingsPercentile, setSavingsPercentile] = useState(100);

    // Enforce default to current period when filter changes
    useEffect(() => {
        const today = new Date();
        if (timeFilter === 'Day') setSelectedDate(getLocalYMD(today));
        else if (timeFilter === 'Week') setSelectedDate(getLocalYMD(getMonday(today)));
        else if (timeFilter === 'Month') setSelectedDate(getLocalYMD(new Date(today.getFullYear(), today.getMonth(), 1)));
        else if (timeFilter === 'Year') setSelectedDate(getLocalYMD(new Date(today.getFullYear(), 0, 1)));
    }, [timeFilter]);

    const fetchData = useCallback(async () => {
        const userId = localStorage.getItem("userId");
        if (!userId) return;

        setLoading(true);
        try {
            const res = await getChartsData(userId, timeFilter, selectedDate);
            const d = res.data || {};

            const tExpenses = d.totalExpenses || 0;
            setTotalSpent(tExpenses);
            setTotalIncome(d.totalIncome || 0);
            setIncomeChange(d.incomeChange || 0);
            setExpenseChange(d.expenseChange || 0);
            setSavingsPercentile(d.savingsPercentile ?? 100);

            let mappedPie = [];
            if (d.pieData && d.pieData.length > 0) {
                d.pieData.forEach((item, index) => {
                    mappedPie.push({
                        name: item.category,
                        value: item.totalAmount,
                        percentage: tExpenses > 0 ? Math.round((item.totalAmount / tExpenses) * 100) : 0,
                        color: CHART_COLORS[index % CHART_COLORS.length]
                    });
                });
            }
            setPieData(mappedPie.filter(p => p.value > 0));

            const bd = d.barData || [];

            // Build fixed timeline anchored to 'today' (maintains future/current slots when viewing history)
            const today = new Date();
            const fullTimeline = [];

            if (timeFilter === 'Day') {
                for (let i = -14; i <= 0; i++) {
                    const dObj = new Date(today);
                    dObj.setDate(today.getDate() + i);
                    const label = `${String(dObj.getDate()).padStart(2, '0')}/${String(dObj.getMonth() + 1).padStart(2, '0')}`;
                    fullTimeline.push({ label, value: 0, date: getLocalYMD(dObj) });
                }
            } else if (timeFilter === 'Week') {
                for (let i = -11; i <= 0; i++) {
                    const dObj = new Date(today);
                    dObj.setDate(today.getDate() + (i * 7));
                    const currentMonday = getMonday(dObj);
                    const weekNum = getISOWeekNumber(currentMonday);
                    fullTimeline.push({ label: `W${weekNum}`, value: 0, date: getLocalYMD(currentMonday) });
                }
            } else if (timeFilter === 'Month') {
                for (let i = -11; i <= 0; i++) {
                    const dObj = new Date(today.getFullYear(), today.getMonth() + i, 1);
                    const label = `${dObj.toLocaleDateString(undefined, { month: 'short' })} '${dObj.getFullYear().toString().slice(-2)}`;
                    fullTimeline.push({ label, value: 0, date: getLocalYMD(dObj) });
                }
            } else if (timeFilter === 'Year') {
                for (let i = -4; i <= 0; i++) {
                    const dObj = new Date(today.getFullYear() + i, 0, 1);
                    const label = `${dObj.getFullYear()}`;
                    fullTimeline.push({ label, value: 0, date: getLocalYMD(dObj) });
                }
            }

            const hasApiData = bd.length > 0;
            const finalData = fullTimeline.map(baseItem => {
                const apiMatch = bd.find(item => item.date === baseItem.date);
                if (apiMatch) {
                    return { ...baseItem, value: apiMatch.value };
                } else if (!hasApiData) {
                    // Fallback to random/mock data if backend returns nothing completely
                    let val = (baseItem.date === selectedDate) ? 100 : Math.floor(20 + Math.random() * 40);
                    return { ...baseItem, value: val };
                }
                return baseItem; // Value remains 0
            });

            setBarData(finalData);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }, [timeFilter, selectedDate]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    return (
        <div className="stats-page-container">
            <div className="stats-header-row">
                <h2>Statistics</h2>
                <div className="calendar-btn"><FiCalendar size={20} color="#111" /></div>
            </div>

            <div className={`stats-content-updating ${loading ? 'loading' : ''}`}>
                <DateFilter timeFilter={timeFilter} setTimeFilter={setTimeFilter} />

                <NetSavingsCard timeFilter={timeFilter} selectedDate={selectedDate} totalIncome={totalIncome} totalSpent={totalSpent} savingsPercentile={savingsPercentile} incomeChange={incomeChange} expenseChange={expenseChange} />

                <WeeklyBarChart timeFilter={timeFilter} selectedDate={selectedDate} setSelectedDate={setSelectedDate} totalSpent={totalSpent} expenseChange={expenseChange} barData={barData} />

                <CategoryDonutAndList pieData={pieData} totalSpent={totalSpent} />

                <HighlightsCard totalIncome={totalIncome} totalSpent={totalSpent} incomeChange={incomeChange} expenseChange={expenseChange} pieData={pieData} timeFilter={timeFilter} savingsPercentile={savingsPercentile} />
            </div>
        </div>
    );
};

export default StatsPage;

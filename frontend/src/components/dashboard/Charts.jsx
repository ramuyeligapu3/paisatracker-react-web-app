// frontend/src/components/dashboard/Charts.jsx
import React from "react";
import { useTheme } from "../../context/ThemeContext";
import {
  PieChart, Pie, Cell, Tooltip, Legend, LabelList, Sector,
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  ResponsiveContainer,
} from "recharts";

const COLORS = [
  "#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#AA00FF", "#FF4444"
];

const renderActiveShape = (props, isDark) => {
  const RADIAN = Math.PI / 180;
  const { cx, cy, midAngle, innerRadius, outerRadius, startAngle, endAngle, fill, payload, percent, value } = props;
  const sin = Math.sin(-RADIAN * midAngle);
  const cos = Math.cos(-RADIAN * midAngle);
  const sx = cx + (outerRadius + 10) * cos;
  const sy = cy + (outerRadius + 10) * sin;
  const mx = cx + (outerRadius + 30) * cos;
  const my = cy + (outerRadius + 30) * sin;
  const ex = mx + (cos >= 0 ? 1 : -1) * 22;
  const ey = my;
  const textAnchor = cos >= 0 ? 'start' : 'end';
  const textColor = isDark ? '#E1E8E4' : '#333';
  const mutedTextColor = isDark ? '#8BA094' : '#999';

  return (
    <g>
      <text x={cx} y={cy} dy={8} textAnchor="middle" fill={fill} style={{ fontSize: '16px', fontWeight: 'bold' }}>
        {payload.name}
      </text>
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius}
        outerRadius={outerRadius}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
      />
      <Sector
        cx={cx}
        cy={cy}
        startAngle={startAngle}
        endAngle={endAngle}
        innerRadius={outerRadius + 6}
        outerRadius={outerRadius + 10}
        fill={fill}
      />
      <path d={`M${sx},${sy}L${mx},${my}L${ex},${ey}`} stroke={fill} fill="none" />
      <circle cx={ex} cy={ey} r={2} fill={fill} stroke="none" />
      <text x={ex + (cos >= 0 ? 1 : -1) * 12} y={ey} textAnchor={textAnchor} fill={textColor} style={{ fontSize: '12px' }}>{`₹${value.toLocaleString()}`}</text>
      <text x={ex + (cos >= 0 ? 1 : -1) * 12} y={ey} dy={18} textAnchor={textAnchor} fill={mutedTextColor} style={{ fontSize: '11px' }}>
        {`(${(percent * 100).toFixed(1)}%)`}
      </text>
    </g>
  );
};

const Charts = ({ data = [], dailyData = [], summary, loading }) => {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);
  const { isDark } = useTheme();

  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const onPieEnter = (_, index) => {
    setActiveIndex(index);
  };

  const safeData = data || [];
  const safeDailyData = dailyData || [];

  if (loading) return <div>Loading charts...</div>;
  if (!safeData.length && !safeDailyData.length) return <div>No data available for charts</div>;

  // Prepare pie data
  const pieData = safeData
    .map(item => ({
      name: item.category,
      value: Math.abs(item.totalAmount || 0)
    }))
    .filter(item => item.value > 0);

  const gridColor = isDark ? 'rgba(255, 255, 255, 0.1)' : '#E0E0E0';
  const axisColor = isDark ? '#8BA094' : '#666';

  return (
    <div className="charts">
      {/* Interactive Pie Chart */}
      <div className="chart">
        <h3>Expense Categories</h3>
        <ResponsiveContainer width="100%" height="90%">
          <PieChart margin={{ top: isMobile ? 50 : 20, right: 10, left: 10, bottom: 20 }}>
            <Pie
              activeIndex={activeIndex}
              activeShape={(props) => renderActiveShape(props, isDark)}
              data={pieData}
              cx="50%"
              cy="50%"
              innerRadius={isMobile ? 45 : 60}
              outerRadius={isMobile ? 65 : 80}
              fill="#8884d8"
              dataKey="value"
              onMouseEnter={onPieEnter}
            >
              {pieData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Legend
              verticalAlign="bottom"
              align={isMobile ? "center" : "right"}
              layout="horizontal"
              iconType="circle"
              wrapperStyle={{
                paddingTop: isMobile ? '30px' : '40px',
                paddingBottom: '10px',
                fontSize: isMobile ? '12px' : '13px',
                fontWeight: '600',
                color: isDark ? '#E1E8E4' : '#333',
                lineHeight: isMobile ? '24px' : '30px'
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* Area Chart - Daily Spending */}
      <div className="chart">
        <div className="chart-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h3 style={{ margin: 0 }}>Monthly Spending Trend</h3>
          {summary?.expensesChange !== undefined && summary?.expensesChange !== null && (
            <div
              style={{
                padding: '4px 12px',
                borderRadius: '20px',
                fontSize: '0.85rem',
                fontWeight: 'bold',
                backgroundColor: summary.expensesChange > 0 ? 'rgba(255, 68, 68, 0.15)' : 'rgba(0, 196, 159, 0.15)',
                color: summary.expensesChange > 0 ? '#FF4444' : '#00C49F',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <span>{summary.expensesChange > 0 ? '▲' : '▼'}</span>
              <span>{Math.abs(summary.expensesChange).toFixed(1)}% vs last month</span>
            </div>
          )}
        </div>
        <ResponsiveContainer width="100%" height="85%">
          <AreaChart data={dailyData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="colorAmount" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#4E7A5E" stopOpacity={0.8} />
                <stop offset="95%" stopColor="#4E7A5E" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="day" stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
            <YAxis stroke={axisColor} fontSize={12} tickLine={false} axisLine={false} />
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
            <Tooltip
              formatter={value => `₹${Number(value).toLocaleString()}`}
              labelFormatter={label => `Day ${label}`}
              contentStyle={{
                borderRadius: '12px',
                border: 'none',
                boxShadow: '0 4px 20px rgba(0,0,0,0.2)',
                backgroundColor: isDark ? '#2C3530' : '#FFF',
                color: isDark ? '#E1E8E4' : '#333'
              }}
              itemStyle={{ color: isDark ? '#E1E8E4' : '#333' }}
            />
            <Area
              type="monotone"
              dataKey="amount"
              stroke="#4E7A5E"
              strokeWidth={3}
              fillOpacity={1}
              fill="url(#colorAmount)"
              name="Spending"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default Charts;

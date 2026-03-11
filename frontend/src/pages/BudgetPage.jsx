// frontend/src/pages/BudgetPage.jsx
import React, { useState } from 'react';
import BudgetsCard from '../components/dashboard/BudgetsCard';
import './BudgetPage.css';

const BudgetPage = () => {
    const [currentDate, setCurrentDate] = useState(new Date());

    const selectedMonth = currentDate.getMonth() + 1;
    const selectedYear = currentDate.getFullYear();

    const handleMonthChange = (offset) => {
        const d = new Date(currentDate);
        d.setMonth(d.getMonth() + offset);
        setCurrentDate(d);
    };

    return (
        <div className="budget-page-container">
            <div className="budget-content-wrapper">
                <BudgetsCard
                    selectedMonth={selectedMonth}
                    selectedYear={selectedYear}
                    onRefresh={() => { }}
                />
            </div>
        </div>
    );
};

export default BudgetPage;

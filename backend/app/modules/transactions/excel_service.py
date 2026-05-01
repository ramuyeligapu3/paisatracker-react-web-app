import openpyxl
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from openpyxl.utils import get_column_letter
from io import BytesIO
from datetime import datetime
from openpyxl.chart import PieChart, BarChart, LineChart, Reference

class ExcelService:
    @staticmethod
    def generate_styled_dashboard(transactions: list, user_email: str) -> BytesIO:
        wb = openpyxl.Workbook()
        
        # --- Professional Analyst Palette ---
        PRIMARY = "0F172A"    # Deep Slate
        SUCCESS = "10B981"    # Emerald
        DANGER = "EF4444"     # Rose
        INFO = "3B82F6"       # Blue
        NEUTRAL = "64748B"    # Slate
        
        PIE_PALETTE = ["10B981", "3B82F6", "F59E0B", "8B5CF6", "EC4899", "06B6D4", "F97316", "64748B"]
        
        # --- Styles ---
        title_font = Font(name='Segoe UI', size=18, bold=True, color="FFFFFF")
        metric_label_font = Font(name='Segoe UI', size=10, bold=True, color=NEUTRAL)
        metric_value_font = Font(name='Segoe UI', size=16, bold=True, color=PRIMARY)
        section_font = Font(name='Segoe UI', size=12, bold=True, color=PRIMARY)
        
        center_align = Alignment(horizontal="center", vertical="center")
        left_align = Alignment(horizontal="left", vertical="center", indent=1)
        right_align = Alignment(horizontal="right", vertical="center")
        
        soft_border = Border(
            left=Side(style='thin', color="E2E8F0"),
            right=Side(style='thin', color="E2E8F0"),
            top=Side(style='thin', color="E2E8F0"),
            bottom=Side(style='thin', color="E2E8F0")
        )

        # 1. Executive Dashboard
        ws = wb.active
        ws.title = "Executive Dashboard"
        ws.sheet_view.showGridLines = False

        # --- A. Header Banner (B2:M4) ---
        ws.merge_cells('B2:M4')
        header = ws['B2']
        header.value = "FINANCIAL PERFORMANCE DASHBOARD"
        header.font = title_font
        header.fill = PatternFill(start_color=PRIMARY, end_color=PRIMARY, fill_type="solid")
        header.alignment = center_align

        # --- B. KPI Section (Row 6-8) ---
        transactions.sort(key=lambda x: x.date if x.date else datetime.min)
        total_in = sum(t.amount for t in transactions if t.amount > 0)
        total_out = abs(sum(t.amount for t in transactions if t.amount < 0))
        savings = total_in - total_out
        rate = (savings / total_in) if total_in > 0 else 0
        
        kpis = [
            ("TOTAL INFLOW", total_in, SUCCESS, '"₹"#,##0'),
            ("TOTAL OUTFLOW", total_out, DANGER, '"₹"#,##0'),
            ("NET SAVINGS", savings, INFO, '"₹"#,##0'),
            ("SAVINGS RATE", rate, NEUTRAL, '0.0%')
        ]

        for i, (label, val, color, fmt) in enumerate(kpis):
            col = 2 + (i * 3)
            ws.merge_cells(start_row=6, start_column=col, end_row=6, end_column=col+2)
            lbl = ws.cell(row=6, column=col, value=label)
            lbl.font = metric_label_font
            lbl.alignment = center_align
            
            ws.merge_cells(start_row=7, start_column=col, end_row=8, end_column=col+2)
            val_c = ws.cell(row=7, column=col, value=val)
            val_c.font = Font(name='Segoe UI', size=16, bold=True, color=color)
            val_c.number_format = fmt
            val_c.alignment = center_align
            val_c.border = soft_border

        # --- C. Analyst Note (Row 10) ---
        ws.merge_cells('B10:M10')
        obs = ws['B10']
        obs.value = f"ANALYST NOTE: Financial Health is {'HEALTHY' if rate > 0.2 else 'ATTENTION REQUIRED'} | Savings Rate: {rate:.1%}"
        obs.font = Font(name='Segoe UI', size=9, italic=True, color=NEUTRAL)
        obs.alignment = Alignment(horizontal="right")

        # --- D. Trend Chart (Row 12-30) ---
        analysis_row = 1000
        curr_bal = 0
        daily = {}
        for t in transactions:
            d = t.date.strftime("%Y-%m-%d") if t.date else "N/A"
            daily[d] = daily.get(d, 0) + t.amount
        
        sorted_daily = sorted(daily.items())
        for i, (day, net) in enumerate(sorted_daily):
            curr_bal += net
            ws.cell(row=analysis_row + i, column=1, value=day)
            ws.cell(row=analysis_row + i, column=3, value=curr_bal)

        trend = LineChart()
        trend.add_data(Reference(ws, min_col=3, min_row=analysis_row, max_row=analysis_row + len(sorted_daily) - 1))
        trend.set_categories(Reference(ws, min_col=1, min_row=analysis_row, max_row=analysis_row + len(sorted_daily) - 1))
        trend.title = "Net Wealth Trajectory (Daily Cumulative)"
        trend.height = 10
        trend.width = 38
        trend.legend = None
        ws.add_chart(trend, "B12")

        # --- E. Table and Pie (Side-by-Side starting Row 32) ---
        ws.merge_cells('B32:E32')
        ws['B32'] = "DETAILED EXPENSE COMPOSITION"
        ws['B32'].font = section_font
        ws['B32'].alignment = left_align
        
        cats = {}
        for t in transactions:
            if t.amount < 0: cats[t.category or "Other"] = cats.get(t.category or "Other", 0) + abs(t.amount)
        
        sorted_cats = sorted(cats.items(), key=lambda x: x[1], reverse=True)[:10]
        # Headers (Row 33)
        h_fill = PatternFill(start_color="334155", end_color="334155", fill_type="solid")
        h_font = Font(name='Segoe UI', size=10, bold=True, color="FFFFFF")
        
        for c, h in enumerate(["ID", "Category", "Amount", "Share"], 2):
            cell = ws.cell(row=33, column=c, value=h)
            cell.font = h_font
            cell.fill = h_fill
            cell.border = soft_border

        for i, (cat, val) in enumerate(sorted_cats):
            r = 34 + i
            color = PIE_PALETTE[i % len(PIE_PALETTE)]
            ws.cell(row=r, column=2).fill = PatternFill(start_color=color, end_color=color, fill_type="solid")
            ws.cell(row=r, column=3, value=cat).font = Font(size=9)
            ws.cell(row=r, column=4, value=val).number_format = '"₹"#,##0'
            ws.cell(row=r, column=5, value=val/total_out if total_out > 0 else 0).number_format = '0.0%'
            for c in range(2, 6): ws.cell(row=r, column=c).border = soft_border

        # PIE CHART ALIGNMENT (Col G, Row 32)
        pie = PieChart()
        pie.add_data(Reference(ws, min_col=4, min_row=34, max_row=34 + len(sorted_cats) - 1))
        pie.set_categories(Reference(ws, min_col=3, min_row=34, max_row=34 + len(sorted_cats) - 1))
        pie.title = "Category Share (Visualized)"
        pie.height = 10
        pie.width = 22
        ws.add_chart(pie, "G32")

        # Formatting
        ws.column_dimensions['B'].width = 4
        ws.column_dimensions['C'].width = 16
        ws.column_dimensions['D'].width = 14
        ws.column_dimensions['E'].width = 10
        for col in ['F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']: ws.column_dimensions[col].width = 14

        # --- 2. Category Trends (MoM Deep Dive) ---
        ws_cat = wb.create_sheet("Category Trends")
        ws_cat.sheet_view.showGridLines = False
        ws_cat.merge_cells('B2:M4')
        c_hdr = ws_cat['B2']
        c_hdr.value = "CATEGORY SPENDING TRENDS (MONTH-OVER-MONTH)"
        c_hdr.font = title_font
        c_hdr.fill = PatternFill(start_color=PRIMARY, end_color=PRIMARY, fill_type="solid")
        c_hdr.alignment = center_align

        cat_mom = {} # {Month: {Category: Total}}
        all_cats = set()
        for t in transactions:
            if t.amount < 0:
                m = t.date.strftime("%Y-%m")
                cat = t.category or "Other"
                all_cats.add(cat)
                if m not in cat_mom: cat_mom[m] = {}
                cat_mom[m][cat] = cat_mom[m].get(cat, 0) + abs(t.amount)

        sorted_m = sorted(cat_mom.keys())
        sorted_c = sorted(list(all_cats))
        
        # Grid Headers
        ws_cat.cell(row=6, column=2, value="Category").font = Font(bold=True)
        for i, m in enumerate(sorted_m):
            cell = ws_cat.cell(row=6, column=3 + i, value=m)
            cell.font = Font(bold=True)
            cell.alignment = center_align
            cell.fill = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")

        for r_idx, cat in enumerate(sorted_c):
            row = 7 + r_idx
            ws_cat.cell(row=row, column=2, value=cat).border = soft_border
            for c_idx, m in enumerate(sorted_m):
                val = cat_mom[m].get(cat, 0)
                cell = ws_cat.cell(row=row, column=3 + c_idx, value=val)
                cell.number_format = '"₹"#,##0'
                cell.border = soft_border
                if val > 5000: cell.font = Font(color=DANGER, bold=True)
        
        for col in ws_cat.columns: ws_cat.column_dimensions[col[0].column_letter].width = 15

        # --- 3. Behavioral Analytics (Weekday vs Weekend) ---
        ws_be = wb.create_sheet("Behavioral Analytics")
        ws_be.sheet_view.showGridLines = False
        ws_be.merge_cells('B2:H4')
        b_hdr = ws_be['B2']
        b_hdr.value = "SPENDING BEHAVIOR ANALYSIS"
        b_hdr.font = title_font
        b_hdr.fill = PatternFill(start_color=PRIMARY, end_color=PRIMARY, fill_type="solid")
        b_hdr.alignment = center_align

        days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
        day_stats = {d: 0 for d in days}
        for t in transactions:
            if t.amount < 0:
                d_name = t.date.strftime("%A")
                day_stats[d_name] += abs(t.amount)

        ws_be.cell(row=6, column=2, value="Day of Week").font = Font(bold=True)
        ws_be.cell(row=6, column=3, value="Total Spending").font = Font(bold=True)
        for i, d in enumerate(days):
            r = 7 + i
            ws_be.cell(row=r, column=2, value=d).border = soft_border
            ws_be.cell(row=r, column=3, value=day_stats[d]).number_format = '"₹"#,##0'
            ws_be.cell(row=r, column=3).border = soft_border

        b_bar = BarChart()
        b_bar.add_data(Reference(ws_be, min_col=3, min_row=6, max_row=13), titles_from_data=True)
        b_bar.set_categories(Reference(ws_be, min_col=2, min_row=7, max_row=13))
        b_bar.title = "Spending by Day of Week"
        b_bar.height = 10
        b_bar.width = 20
        ws_be.add_chart(b_bar, "E6")

        # --- 4. Monthly Trends Sheet ---
        ws_m = wb.create_sheet("Monthly Trends")
        ws_m.sheet_view.showGridLines = False
        ws_m.merge_cells('B2:I4')
        m_hdr = ws_m['B2']
        m_hdr.value = "MONTHLY CASHFLOW ANALYSIS"
        m_hdr.font = title_font
        m_hdr.fill = PatternFill(start_color=PRIMARY, end_color=PRIMARY, fill_type="solid")
        m_hdr.alignment = center_align

        m_data = {}
        for t in transactions:
            k = t.date.strftime("%b %Y") if t.date else "N/A"
            if k not in m_data: m_data[k] = {"in": 0, "out": 0}
            if t.amount > 0: m_data[k]["in"] += t.amount
            else: m_data[k]["out"] += abs(t.amount)

        sorted_months = sorted(m_data.items(), key=lambda x: datetime.strptime(x[0], "%b %Y"))
        ws_m.cell(row=6, column=2, value="Month").font = Font(bold=True)
        ws_m.cell(row=6, column=3, value="Inflow").font = Font(bold=True)
        ws_m.cell(row=6, column=4, value="Outflow").font = Font(bold=True)
        for i, (m, v) in enumerate(sorted_months):
            r = 7 + i
            ws_m.cell(row=r, column=2, value=m)
            ws_m.cell(row=r, column=3, value=v["in"]).number_format = '"₹"#,##0'
            ws_m.cell(row=r, column=4, value=v["out"]).number_format = '"₹"#,##0'
            for c in range(2, 5): ws_m.cell(row=r, column=c).border = soft_border

        bar = BarChart()
        bar.add_data(Reference(ws_m, min_col=3, max_col=4, min_row=6, max_row=6 + len(sorted_months)), titles_from_data=True)
        bar.set_categories(Reference(ws_m, min_col=2, min_row=7, max_row=6 + len(sorted_months)))
        bar.title = "Monthly Performance"
        bar.height = 10
        bar.width = 25
        ws_m.add_chart(bar, "F6")
        for col in ws_m.columns: ws_m.column_dimensions[col[0].column_letter].width = 18

        # --- 5. Data Log Sheet ---
        ws_log = wb.create_sheet("Data Log")
        ws_log.sheet_view.showGridLines = False
        headers = ["Date", "Description", "Category", "Amount", "Balance Impact"]
        for col, header in enumerate(headers, 1):
            cell = ws_log.cell(row=1, column=col, value=header)
            cell.font = Font(name='Segoe UI', bold=True, color="FFFFFF")
            cell.fill = PatternFill(start_color="334155", end_color="334155", fill_type="solid")
            cell.alignment = center_align

        running_bal = 0
        for i, t in enumerate(transactions, 2):
            running_bal += t.amount
            ws_log.cell(row=i, column=1, value=t.date.strftime("%Y-%m-%d") if t.date else "")
            ws_log.cell(row=i, column=2, value=t.description)
            ws_log.cell(row=i, column=3, value=t.category)
            ws_log.cell(row=i, column=4, value=t.amount)
            ws_log.cell(row=i, column=4).number_format = '"₹"#,##0.00'
            ws_log.cell(row=i, column=4).font = Font(color=DANGER if t.amount < 0 else SUCCESS, bold=True)
            ws_log.cell(row=i, column=5, value=running_bal)
            ws_log.cell(row=i, column=5).number_format = '"₹"#,##0.00'
            ws_log.cell(row=i, column=5).font = Font(color=INFO if running_bal > 0 else "941717")
        for col in ws_log.columns: ws_log.column_dimensions[col[0].column_letter].width = 22

        output = BytesIO()
        wb.save(output)
        output.seek(0)
        return output

        output = BytesIO()
        wb.save(output)
        output.seek(0)
        return output

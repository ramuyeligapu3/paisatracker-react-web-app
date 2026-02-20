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
        
        # --- Theme Colors (Organic Zen) ---
        PRIMARY_GREEN = "4E7A5E"
        LIGHT_GREEN = "E8EFEB"
        TEXT_DARK = "2D3436"
        WHITE = "FFFFFF"
        
        # --- Styles ---
        header_font = Font(name='Segoe UI', size=14, bold=True, color=WHITE)
        header_fill = PatternFill(start_color=PRIMARY_GREEN, end_color=PRIMARY_GREEN, fill_type="solid")
        
        sub_header_font = Font(name='Segoe UI', size=12, bold=True, color=TEXT_DARK)
        sub_header_fill = PatternFill(start_color=LIGHT_GREEN, end_color=LIGHT_GREEN, fill_type="solid")
        
        normal_font = Font(name='Segoe UI', size=11, color=TEXT_DARK)
        center_align = Alignment(horizontal="center", vertical="center")
        left_align = Alignment(horizontal="left", vertical="center")
        right_align = Alignment(horizontal="right", vertical="center")
        
        border = Border(
            left=Side(style='thin', color="DDDDDD"),
            right=Side(style='thin', color="DDDDDD"),
            top=Side(style='thin', color="DDDDDD"),
            bottom=Side(style='thin', color="DDDDDD")
        )

        # 1. Dashboard Sheet
        ws_dash = wb.active
        ws_dash.title = "Finance Dashboard"
        ws_dash.sheet_view.showGridLines = False

        # Header
        ws_dash.merge_cells('B2:F3')
        cell = ws_dash['B2']
        cell.value = f"Paisaatracker Financial Report - {user_email}"
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = center_align

        # --- Calculations ---
        total_income = sum(t.amount for t in transactions if t.amount > 0)
        total_expense = abs(sum(t.amount for t in transactions if t.amount < 0))
        net_savings = total_income - total_expense
        
        categories = {}
        for t in transactions:
            if t.amount < 0:
                cat = t.category or "Uncategorized"
                categories[cat] = categories.get(cat, 0) + abs(t.amount)

        # --- Summary Section ---
        ws_dash['B5'] = "Summary Overview"
        ws_dash['B5'].font = sub_header_font
        
        summary_labels = ["Total Income", "Total Expenses", "Net Savings"]
        summary_values = [total_income, total_expense, net_savings]
        
        for i, (label, val) in enumerate(zip(summary_labels, summary_values)):
            row = 6 + i
            # Label
            ws_dash.cell(row=row, column=2, value=label).font = normal_font
            ws_dash.cell(row=row, column=2).border = border
            # Value
            val_cell = ws_dash.cell(row=row, column=3, value=val)
            val_cell.font = Font(name='Segoe UI', size=11, bold=True, color=TEXT_DARK)
            val_cell.number_format = '"₹"#,##0.00'
            val_cell.border = border
            val_cell.alignment = right_align

        # --- Category Breakdown ---
        ws_dash['E5'] = "Expense Breakdown"
        ws_dash['E5'].font = sub_header_font
        
        start_row = 6
        sorted_cats = sorted(categories.items(), key=lambda x: x[1], reverse=True)
        
        for i, (cat, val) in enumerate(sorted_cats):
            row = start_row + i
            ws_dash.cell(row=row, column=5, value=cat).font = normal_font
            ws_dash.cell(row=row, column=5).border = border
            
            val_cell = ws_dash.cell(row=row, column=6, value=val)
            val_cell.font = normal_font
            val_cell.number_format = '"₹"#,##0.00'
            val_cell.border = border
            val_cell.alignment = right_align

        # --- Embedded Charts ---
        from openpyxl.chart import PieChart, BarChart, LineChart, Reference
        
        # 1. Spending Trend Line Chart (Compact - Row 10)
        daily_spending = {}
        for t in transactions:
            if t.amount < 0:
                d = t.date.strftime("%Y-%m-%d") if t.date else "Unknown"
                daily_spending[d] = daily_spending.get(d, 0) + abs(t.amount)
        
        sorted_days = sorted(daily_spending.items())
        if sorted_days:
            trend_data_row = 200 # Fixed far down
            ws_dash.cell(row=trend_data_row, column=1, value="Date")
            ws_dash.cell(row=trend_data_row, column=2, value="Amount")
            for i, (day, amt) in enumerate(sorted_days):
                ws_dash.cell(row=trend_data_row + i + 1, column=1, value=day)
                ws_dash.cell(row=trend_data_row + i + 1, column=2, value=amt)
            
            line = LineChart()
            labels = Reference(ws_dash, min_col=1, min_row=trend_data_row + 1, max_row=trend_data_row + len(sorted_days))
            data = Reference(ws_dash, min_col=2, min_row=trend_data_row + 1, max_row=trend_data_row + len(sorted_days))
            line.add_data(data, titles_from_data=False)
            line.set_categories(labels)
            line.title = "Spending Trend"
            line.height = 7
            line.width = 18
            line.legend = None
            # Place Trend Chart at B10
            ws_dash.add_chart(line, "B10")

        # 2. Income vs Expense Bar Chart (Compact - Beside Trend)
        bar = BarChart()
        labels = Reference(ws_dash, min_col=2, min_row=6, max_row=7)
        data = Reference(ws_dash, min_col=3, min_row=6, max_row=7)
        bar.add_data(data, titles_from_data=False)
        bar.set_categories(labels)
        bar.title = "Income vs Expenses"
        bar.style = 10
        bar.height = 7
        bar.width = 12
        # Place Bar Chart at H10 (Beside Line Chart)
        ws_dash.add_chart(bar, "H10")

        # 3. Expense Pie Chart (Compact - Below Trend)
        if sorted_cats:
            pie = PieChart()
            labels = Reference(ws_dash, min_col=5, min_row=start_row, max_row=start_row + len(sorted_cats) - 1)
            data = Reference(ws_dash, min_col=6, min_row=start_row, max_row=start_row + len(sorted_cats) - 1)
            pie.add_data(data, titles_from_data=False)
            pie.set_categories(labels)
            pie.title = "Expense Distribution"
            pie.height = 8
            pie.width = 15
            # Place Pie Chart at B25
            ws_dash.add_chart(pie, "B25")

        # 2. Detailed Transactions Sheet
        ws_details = wb.create_sheet("Detailed Data")
        headers = ["Date", "Description", "Category", "Account", "Amount"]
        
        for col, header in enumerate(headers, 1):
            cell = ws_details.cell(row=1, column=col, value=header)
            cell.font = Font(name='Segoe UI', size=11, bold=True, color=WHITE)
            cell.fill = header_fill
            cell.alignment = center_align

        for row_idx, t in enumerate(transactions, 2):
            ws_details.cell(row=row_idx, column=1, value=t.date.strftime("%Y-%m-%d") if t.date else "")
            ws_details.cell(row=row_idx, column=2, value=t.description or "")
            ws_details.cell(row=row_idx, column=3, value=t.category or "")
            ws_details.cell(row=row_idx, column=4, value=t.account or "")
            
            amt_cell = ws_details.cell(row=row_idx, column=5, value=t.amount)
            amt_cell.number_format = '"₹"#,##0.00'
            amt_cell.font = Font(color="E74C3C" if t.amount < 0 else "27AE60")

        # Column widths & visibility
        ws_dash.column_dimensions['B'].width = 22
        ws_dash.column_dimensions['C'].width = 20
        ws_dash.column_dimensions['E'].width = 25
        ws_dash.column_dimensions['F'].width = 20

        for ws in wb.worksheets:
            if ws.title == "Detailed Data":
                for col in ws.columns:
                    max_length = 0
                    column = col[0].column_letter
                    for cell in col:
                        try:
                            if len(str(cell.value)) > max_length:
                                max_length = len(str(cell.value))
                        except:
                            pass
                    ws.column_dimensions[column].width = max_length + 8

        output = BytesIO()
        wb.save(output)
        output.seek(0)
        return output

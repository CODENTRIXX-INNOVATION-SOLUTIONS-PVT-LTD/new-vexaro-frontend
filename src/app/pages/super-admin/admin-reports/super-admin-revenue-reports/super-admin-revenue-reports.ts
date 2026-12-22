import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { StatsCards } from '../../../../components/stats-cards/stats-cards';
import { ReportsService } from '../../../../services/reports.service';
import { ReportChart } from '../report-chart';
import { formatCode, formatPercent, formatPeriod, formatRupees, ReportTab, TrendPoint } from '../report-tab';

interface RevenueReport {
  summary: {
    revenue: number;
    orders: number;
    averageOrderValue: number;
    profit: number;
    marginPercent: number;
    cancelledValue: number;
  };
  trend: TrendPoint[];
  topMerchants: { id: string; name: string; orders: number; revenue: number }[];
  recentTransactions: { id: string; user: string; type: string; amount: number; createdAt: string }[];
}

@Component({
  selector: 'app-super-admin-revenue-reports',
  imports: [DatePipe, StatsCards, ReportChart],
  templateUrl: './super-admin-revenue-reports.html',
  styleUrl: '../report-tab.css',
})
export class SuperAdminRevenueReports extends ReportTab<RevenueReport> {
  protected readonly tab = 'revenue';
  private readonly exportService = inject(ReportsService);

  readonly formatCode = formatCode;
  readonly formatRupees = formatRupees;
  readonly exporting = signal(false);
  readonly exportError = signal('');

  readonly cards = computed(() => {
    const summary = this.report()?.summary;
    const rupees = (value?: number) => (value == null ? '—' : formatRupees(value));
    return [
      { title: 'Revenue', value: rupees(summary?.revenue), icon: 'fas fa-rupee-sign', bgColor: '#DCFCE7', iconColor: '#16A34A' },
      { title: 'Paid Orders', value: summary?.orders ?? '—', icon: 'fas fa-box', bgColor: '#DBEAFE', iconColor: 'rgb(11, 74, 111)' },
      { title: 'Average per Order', value: rupees(summary?.averageOrderValue), icon: 'fas fa-chart-line', bgColor: '#DBEAFE', iconColor: 'rgb(11, 74, 111)' },
      { title: 'Vexaro Profit', value: rupees(summary?.profit), icon: 'fas fa-wallet', bgColor: '#DCFCE7', iconColor: '#16A34A' },
      { title: 'Profit Margin', value: formatPercent(summary?.marginPercent), icon: 'fas fa-chart-line', bgColor: '#F3E8FF', iconColor: '#9333EA' },
      { title: 'Cancelled Orders Value', value: rupees(summary?.cancelledValue), icon: 'fas fa-ban', bgColor: '#F1F5F9', iconColor: '#475569' },
    ];
  });

  readonly trendPoints = computed(() =>
    (this.report()?.trend ?? []).map((point) => ({ label: formatPeriod(point.period), value: point.value })),
  );

  exportCsv(): void {
    const range = this.range();
    this.exporting.set(true);
    this.exportError.set('');
    this.exportService.exportProfitCsv({ ...range }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `paid-orders-${range.dateFrom}-to-${range.dateTo}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
      },
      error: () => {
        this.exporting.set(false);
        this.exportError.set('Could not export the CSV. Please try again.');
      },
    });
  }
}

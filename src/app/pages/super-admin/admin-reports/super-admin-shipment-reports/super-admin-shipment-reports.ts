import { DatePipe } from '@angular/common';
import { Component, computed } from '@angular/core';
import { StatsCards } from '../../../../components/stats-cards/stats-cards';
import { ReportChart } from '../report-chart';
import { formatCode, formatDays, formatPercent, formatPeriod, ReportTab, TrendPoint } from '../report-tab';

interface ShipmentReport {
  summary: {
    total: number;
    delivered: number;
    inProgress: number;
    failed: number;
    returned: number;
    cancelled: number;
    delayed: number;
    successRate: number | null;
    avgDeliveryDays: number | null;
  };
  trend: TrendPoint[];
  byStatus: { status: string; count: number }[];
  topMerchants: { id: string; name: string; shipments: number; delivered: number }[];
  recentShipments: { id: string; awb: string; merchant: string; status: string; createdAt: string }[];
}

@Component({
  selector: 'app-super-admin-shipment-reports',
  imports: [DatePipe, StatsCards, ReportChart],
  templateUrl: './super-admin-shipment-reports.html',
  styleUrl: '../report-tab.css',
})
export class SuperAdminShipmentReports extends ReportTab<ShipmentReport> {
  protected readonly tab = 'shipments';
  readonly formatCode = formatCode;

  readonly cards = computed(() => {
    const summary = this.report()?.summary;
    return [
      { title: 'Shipments', value: summary?.total ?? '—', icon: 'fas fa-box', bgColor: '#DBEAFE', iconColor: 'rgb(11, 74, 111)' },
      { title: 'Delivered', value: summary?.delivered ?? '—', icon: 'fas fa-check-circle', bgColor: '#DCFCE7', iconColor: '#16A34A' },
      { title: 'In Progress', value: summary?.inProgress ?? '—', icon: 'fas fa-truck', bgColor: '#FEF3C7', iconColor: '#D97706' },
      { title: 'Delayed', value: summary?.delayed ?? '—', icon: 'fas fa-clock', bgColor: '#FEF3C7', iconColor: '#D97706' },
      { title: 'Failed or Returned', value: summary ? summary.failed + summary.returned : '—', icon: 'fas fa-times-circle', bgColor: '#FEE2E2', iconColor: '#DC2626' },
      { title: 'Cancelled', value: summary?.cancelled ?? '—', icon: 'fas fa-ban', bgColor: '#F1F5F9', iconColor: '#475569' },
      { title: 'Delivery Success Rate', value: formatPercent(summary?.successRate), icon: 'fas fa-chart-line', bgColor: '#DCFCE7', iconColor: '#16A34A' },
      { title: 'Average Delivery Time', value: formatDays(summary?.avgDeliveryDays), icon: 'fas fa-history', bgColor: '#DBEAFE', iconColor: 'rgb(11, 74, 111)' },
    ];
  });

  readonly trendPoints = computed(() =>
    (this.report()?.trend ?? []).map((point) => ({ label: formatPeriod(point.period), value: point.value })),
  );
  readonly statusPoints = computed(() =>
    (this.report()?.byStatus ?? []).map((row) => ({ label: formatCode(row.status), value: row.count })),
  );

  badgeClass(status: string): string {
    if (status === 'DELIVERED') return 'good';
    if (status === 'DELIVERY_FAILED' || status === 'RTO') return 'bad';
    return status === 'CANCELLED' ? 'neutral' : '';
  }
}

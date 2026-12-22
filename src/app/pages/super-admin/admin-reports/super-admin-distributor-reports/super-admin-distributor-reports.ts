import { Component, computed } from '@angular/core';
import { StatsCards } from '../../../../components/stats-cards/stats-cards';
import { ReportChart } from '../report-chart';
import { formatDays, formatPercent, formatRupees, ReportTab } from '../report-tab';

interface DistributorReport {
  summary: {
    total: number;
    active: number;
    shipments: number;
    delivered: number;
    undelivered: number;
    codDelivered: number;
    successRate: number | null;
    avgDeliveryDays: number | null;
  };
  topDistributors: {
    id: string;
    name: string;
    merchants: number;
    shipments: number;
    delivered: number;
    successRate: number | null;
    revenue: number;
  }[];
  byState: { state: string; shipments: number }[];
}

@Component({
  selector: 'app-super-admin-distributor-reports',
  imports: [StatsCards, ReportChart],
  templateUrl: './super-admin-distributor-reports.html',
  styleUrl: '../report-tab.css',
})
export class SuperAdminDistributorReports extends ReportTab<DistributorReport> {
  protected readonly tab = 'distributors';
  readonly formatPercent = formatPercent;
  readonly formatRupees = formatRupees;

  readonly cards = computed(() => {
    const summary = this.report()?.summary;
    return [
      { title: 'All Distributors', value: summary?.total ?? '—', icon: 'fas fa-users', bgColor: '#DBEAFE', iconColor: 'rgb(11, 74, 111)' },
      { title: 'Active Accounts', value: summary?.active ?? '—', icon: 'fas fa-check-circle', bgColor: '#DCFCE7', iconColor: '#16A34A' },
      { title: 'Shipments', value: summary?.shipments ?? '—', icon: 'fas fa-truck', bgColor: '#DBEAFE', iconColor: 'rgb(11, 74, 111)' },
      { title: 'Delivered', value: summary?.delivered ?? '—', icon: 'fas fa-check-circle', bgColor: '#DCFCE7', iconColor: '#16A34A' },
      { title: 'Failed or Returned', value: summary?.undelivered ?? '—', icon: 'fas fa-times-circle', bgColor: '#FEE2E2', iconColor: '#DC2626' },
      { title: 'COD on Delivered Orders', value: summary ? formatRupees(summary.codDelivered) : '—', icon: 'fas fa-wallet', bgColor: '#FEF3C7', iconColor: '#D97706' },
      { title: 'Delivery Success Rate', value: formatPercent(summary?.successRate), icon: 'fas fa-chart-line', bgColor: '#DCFCE7', iconColor: '#16A34A' },
      { title: 'Average Delivery Time', value: formatDays(summary?.avgDeliveryDays), icon: 'fas fa-history', bgColor: '#DBEAFE', iconColor: 'rgb(11, 74, 111)' },
    ];
  });

  readonly distributorPoints = computed(() =>
    (this.report()?.topDistributors ?? [])
      .filter((distributor) => distributor.shipments > 0)
      .map((distributor) => ({ label: distributor.name, value: distributor.shipments })),
  );
  readonly statePoints = computed(() =>
    (this.report()?.byState ?? []).map((row) => ({ label: row.state, value: row.shipments })),
  );
}

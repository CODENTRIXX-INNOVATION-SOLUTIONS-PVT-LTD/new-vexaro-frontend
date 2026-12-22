import { DatePipe } from '@angular/common';
import { Component, computed } from '@angular/core';
import { StatsCards } from '../../../../components/stats-cards/stats-cards';
import { ReportChart } from '../report-chart';
import { formatPeriod, formatRupees, ReportTab, TrendPoint } from '../report-tab';

interface MerchantReport {
  summary: {
    total: number;
    active: number;
    inactive: number;
    joined: number;
    shipping: number;
    averageShipments: number;
  };
  growth: TrendPoint[];
  topMerchants: { id: string; name: string; shipments: number; delivered: number; revenue: number }[];
  recentMerchants: { id: string; name: string; distributor: string | null; joinedAt: string; isActive: boolean }[];
}

@Component({
  selector: 'app-super-admin-merchant-reports',
  imports: [DatePipe, StatsCards, ReportChart],
  templateUrl: './super-admin-merchant-reports.html',
  styleUrl: '../report-tab.css',
})
export class SuperAdminMerchantReports extends ReportTab<MerchantReport> {
  protected readonly tab = 'merchants';
  readonly formatRupees = formatRupees;

  readonly cards = computed(() => {
    const summary = this.report()?.summary;
    return [
      { title: 'All Merchants', value: summary?.total ?? '—', icon: 'fas fa-store', bgColor: '#DBEAFE', iconColor: 'rgb(11, 74, 111)' },
      { title: 'Active Accounts', value: summary?.active ?? '—', icon: 'fas fa-check-circle', bgColor: '#DCFCE7', iconColor: '#16A34A' },
      { title: 'Inactive Accounts', value: summary?.inactive ?? '—', icon: 'fas fa-ban', bgColor: '#F1F5F9', iconColor: '#475569' },
      { title: 'Joined in This Period', value: summary?.joined ?? '—', icon: 'fas fa-user-plus', bgColor: '#FEF3C7', iconColor: '#D97706' },
      { title: 'Merchants Who Shipped', value: summary?.shipping ?? '—', icon: 'fas fa-truck', bgColor: '#DBEAFE', iconColor: 'rgb(11, 74, 111)' },
      { title: 'Average Shipments Each', value: summary?.averageShipments ?? '—', icon: 'fas fa-box', bgColor: '#F3E8FF', iconColor: '#9333EA' },
    ];
  });

  readonly growthPoints = computed(() =>
    (this.report()?.growth ?? []).map((point) => ({ label: formatPeriod(point.period), value: point.value })),
  );
}

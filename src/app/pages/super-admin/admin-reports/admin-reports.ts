import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ReportRange, ReportsService } from '../../../services/reports.service';
import { formatRupees } from './report-tab';
import { SuperAdminDistributorReports } from './super-admin-distributor-reports/super-admin-distributor-reports';
import { SuperAdminMerchantReports } from './super-admin-merchant-report/super-admin-merchant-reports';
import { SuperAdminRevenueReports } from './super-admin-revenue-reports/super-admin-revenue-reports';
import { SuperAdminShipmentReports } from './super-admin-shipment-reports/super-admin-shipment-reports';

interface ReportsOverview {
  totalShipments: number;
  totalRevenue: number;
  totalMerchants: number;
  totalDistributors: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The last `days` days including today, on the Indian calendar. */
const lastDays = (days: number): ReportRange => {
  const toDate = (time: number) => new Date(time).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  return { dateFrom: toDate(Date.now() - (days - 1) * DAY_MS), dateTo: toDate(Date.now()) };
};

@Component({
  selector: 'app-admin-reports',
  imports: [
    FormsModule,
    SuperAdminDistributorReports,
    SuperAdminMerchantReports,
    SuperAdminRevenueReports,
    SuperAdminShipmentReports,
  ],
  templateUrl: './admin-reports.html',
  styleUrl: './admin-reports.css',
})
export class AdminReports implements OnInit {
  private readonly reportsService = inject(ReportsService);

  readonly tabs = [
    { id: 'shipments', label: 'Shipment Report' },
    { id: 'revenue', label: 'Revenue Report' },
    { id: 'merchants', label: 'Merchant Report' },
    { id: 'distributors', label: 'Distributor Report' },
  ];
  readonly periods = [
    { days: 7, label: 'Last 7 days' },
    { days: 30, label: 'Last 30 days' },
    { days: 90, label: 'Last 90 days' },
    { days: 365, label: 'Last 365 days' },
  ];

  readonly activeTab = signal('shipments');
  readonly days = signal(30);
  readonly range = computed(() => lastDays(this.days()));

  private readonly overview = signal<ReportsOverview | null>(null);
  readonly overviewCards = computed(() => {
    const overview = this.overview();
    return [
      { label: 'Total Shipments', value: overview?.totalShipments.toLocaleString('en-IN') ?? '—' },
      { label: 'Total Revenue', value: overview ? formatRupees(overview.totalRevenue) : '—' },
      { label: 'Merchants', value: overview?.totalMerchants.toLocaleString('en-IN') ?? '—' },
      { label: 'Distributors', value: overview?.totalDistributors.toLocaleString('en-IN') ?? '—' },
    ];
  });

  ngOnInit(): void {
    this.reportsService.getReportsOverview().subscribe({
      next: (res) => this.overview.set(res.data),
      error: (error) => console.error('Error loading reports overview:', error),
    });
  }
}

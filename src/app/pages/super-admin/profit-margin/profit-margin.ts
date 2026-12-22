import { ChangeDetectorRef, Component, ElementRef, inject, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import Chart from 'chart.js/auto';
import { Subscription } from 'rxjs';
import { PaginationComponent } from '../../../shared/pagination/pagination';
import { getUserFriendlyError } from '../../../shared/user-facing-error';
import { ReportsService } from '../../../services/reports.service';

interface ProfitTotals {
  shipments: number;
  revenue: number;
  carrierCost: number;
  vexaroProfit: number;
  distributorProfit: number;
  marginPercent: number;
}

interface ProfitReport {
  range: { dateFrom: string; dateTo: string; unit: 'day' | 'month' };
  summary: ProfitTotals & { missingCostCount: number };
  adjustments: { rtoCharges: number; disputeCharges: number };
  trend: (ProfitTotals & { period: string })[];
  byDistributor: (ProfitTotals & { name: string })[];
  byMerchant: (ProfitTotals & { name: string })[];
  byCarrier: (ProfitTotals & { name: string })[];
  byService: (ProfitTotals & { name: string })[];
}

interface ProfitShipment {
  id: string;
  awb: string;
  createdAt: string;
  status: string;
  carrier: string | null;
  merchant: string;
  distributor: string | null;
  carrierCost: number;
  merchantCost: number;
  vexaroProfit: number;
  distributorProfit: number;
  marginPercent: number;
}

interface FilterOption {
  id: string;
  name: string;
}

type Period = '7d' | '30d' | 'month' | 'lastMonth' | 'year' | 'custom';
type BreakdownKey = 'byDistributor' | 'byMerchant' | 'byCarrier' | 'byService';

const VEXARO_COLOR = '#2a78d6';
const DISTRIBUTOR_COLOR = '#eb6834';

@Component({
  selector: 'app-profit-margin',
  standalone: true,
  imports: [CommonModule, FormsModule, PaginationComponent],
  templateUrl: './profit-margin.html',
  styleUrl: './profit-margin.css',
})
export class ProfitMargin implements OnInit, OnDestroy {
  private reportsService = inject(ReportsService);
  private cdr = inject(ChangeDetectorRef);

  @ViewChild('trendCanvas') private trendCanvas?: ElementRef<HTMLCanvasElement>;
  private chart?: Chart;
  private reportSub?: Subscription;
  private shipmentsSub?: Subscription;

  readonly periods: { value: Period; label: string }[] = [
    { value: '7d', label: 'Last 7 days' },
    { value: '30d', label: 'Last 30 days' },
    { value: 'month', label: 'This month' },
    { value: 'lastMonth', label: 'Last month' },
    { value: 'year', label: 'This year' },
    { value: 'custom', label: 'Custom range' },
  ];
  readonly services = [
    { value: 'STANDARD', label: 'Standard' },
    { value: 'EXPRESS', label: 'Express' },
    { value: 'SAME_DAY', label: 'Same day' },
  ];
  readonly breakdownTabs: { key: BreakdownKey; label: string; note: string }[] = [
    { key: 'byDistributor', label: 'Distributor', note: 'Top 10 by Vexaro profit' },
    { key: 'byMerchant', label: 'Merchant', note: 'Top 10 by Vexaro profit' },
    { key: 'byCarrier', label: 'Courier', note: 'All couriers' },
    { key: 'byService', label: 'Service type', note: 'All service types' },
  ];

  period: Period = '30d';
  dateFrom = '';
  dateTo = '';
  distributorId = '';
  merchantId = '';
  carrier = '';
  serviceType = '';
  search = '';

  distributors: FilterOption[] = [];
  merchants: FilterOption[] = [];
  carriers: string[] = [];

  report: ProfitReport | null = null;
  reportLoading = false;
  reportError = '';
  stats: { label: string; value: string; highlight?: boolean }[] = [];
  activeBreakdown: BreakdownKey = 'byDistributor';

  shipments: ProfitShipment[] = [];
  shipmentsLoading = false;
  shipmentsError = '';
  page = 1;
  readonly limit = 20;
  total = 0;

  exporting = false;
  exportError = '';

  ngOnInit(): void {
    this.setStats();
    this.applyPeriod();
    this.reportsService.getProfitFilters().subscribe({
      next: (res) => {
        this.distributors = res?.data?.distributors ?? [];
        this.merchants = res?.data?.merchants ?? [];
        this.carriers = res?.data?.carriers ?? [];
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Profit filters load failed', err),
    });
  }

  ngOnDestroy(): void {
    this.reportSub?.unsubscribe();
    this.shipmentsSub?.unsubscribe();
    this.chart?.destroy();
  }

  get breakdownRows(): (ProfitTotals & { name: string })[] {
    return this.report?.[this.activeBreakdown] ?? [];
  }

  get activeTab() {
    return this.breakdownTabs.find((tab) => tab.key === this.activeBreakdown)!;
  }

  get rangeError(): string {
    if (!this.dateFrom || !this.dateTo) return 'Select both a start and an end date.';
    if (this.dateFrom > this.dateTo) return 'Start date must be before the end date.';
    return '';
  }

  get hasFilters(): boolean {
    return !!(this.distributorId || this.merchantId || this.carrier || this.serviceType);
  }

  applyPeriod(): void {
    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth();
    const ranges: Record<Exclude<Period, 'custom'>, [Date, Date]> = {
      '7d': [new Date(y, m, today.getDate() - 6), today],
      '30d': [new Date(y, m, today.getDate() - 29), today],
      month: [new Date(y, m, 1), today],
      lastMonth: [new Date(y, m - 1, 1), new Date(y, m, 0)],
      year: [new Date(y, 0, 1), today],
    };
    // "Custom" keeps the current dates as the starting point.
    if (this.period === 'custom') return;
    const [from, to] = ranges[this.period];
    this.dateFrom = this.toDateInput(from);
    this.dateTo = this.toDateInput(to);
    this.applyFilters();
  }

  applyFilters(): void {
    if (this.rangeError) return;
    this.loadReport();
    this.loadShipments(1);
  }

  clearFilters(): void {
    this.distributorId = '';
    this.merchantId = '';
    this.carrier = '';
    this.serviceType = '';
    this.applyFilters();
  }

  loadReport(): void {
    this.reportSub?.unsubscribe();
    this.reportLoading = true;
    this.reportError = '';
    this.reportSub = this.reportsService.getProfitReport(this.filters()).subscribe({
      next: (res) => {
        this.report = res.data;
        this.reportLoading = false;
        this.setStats();
        this.cdr.detectChanges();
        this.renderChart();
      },
      error: (err) => {
        // Drop old figures so they are not read as belonging to the new filters.
        this.report = null;
        this.reportLoading = false;
        this.reportError = getUserFriendlyError(err, 'Could not load the profit report. Please try again.');
        this.setStats();
        this.chart?.destroy();
        this.chart = undefined;
        this.cdr.detectChanges();
      },
    });
  }

  loadShipments(page: number): void {
    if (this.rangeError) return;
    this.shipmentsSub?.unsubscribe();
    this.page = page;
    this.shipmentsLoading = true;
    this.shipmentsError = '';
    const params = { ...this.filters(), search: this.search.trim(), page, limit: this.limit };
    this.shipmentsSub = this.reportsService.getProfitShipments(params).subscribe({
      next: (res) => {
        this.shipments = res?.data?.shipments ?? [];
        this.total = res?.meta?.total ?? 0;
        this.shipmentsLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.shipments = [];
        this.total = 0;
        this.shipmentsLoading = false;
        this.shipmentsError = getUserFriendlyError(err, 'Could not load shipments. Please try again.');
        this.cdr.detectChanges();
      },
    });
  }

  exportCsv(): void {
    if (this.rangeError) return;
    this.exporting = true;
    this.exportError = '';
    const filename = `profit-${this.dateFrom}-to-${this.dateTo}.csv`;
    this.reportsService.exportProfitCsv({ ...this.filters(), search: this.search.trim() }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
        this.exporting = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.exporting = false;
        this.exportError = 'Could not export the CSV. Please try again.';
        this.cdr.detectChanges();
      },
    });
  }

  money(value: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value || 0);
  }

  statusLabel(status: string): string {
    const text = status.replace(/_/g, ' ').toLowerCase();
    return status === 'RTO' ? 'RTO' : text.charAt(0).toUpperCase() + text.slice(1);
  }

  serviceLabel(name: string): string {
    if (this.activeBreakdown !== 'byService') return name;
    return this.services.find((service) => service.value === name)?.label ?? name;
  }

  private filters() {
    return {
      dateFrom: this.dateFrom,
      dateTo: this.dateTo,
      distributorId: this.distributorId,
      merchantId: this.merchantId,
      carrier: this.carrier,
      serviceType: this.serviceType,
    };
  }

  private setStats(): void {
    const summary = this.report?.summary;
    const adjustments = this.report?.adjustments;
    const money = (value?: number) => (value === undefined ? '—' : this.money(value));
    this.stats = [
      { label: 'Merchants paid', value: money(summary?.revenue) },
      { label: 'Courier cost', value: money(summary?.carrierCost) },
      { label: 'Vexaro profit', value: money(summary?.vexaroProfit), highlight: true },
      { label: 'Vexaro margin', value: summary ? `${summary.marginPercent}%` : '—', highlight: true },
      { label: 'Distributor profit', value: money(summary?.distributorProfit) },
      { label: 'Shipments', value: summary ? summary.shipments.toLocaleString('en-IN') : '—' },
      { label: 'RTO charges', value: money(adjustments?.rtoCharges) },
      { label: 'Weight dispute charges', value: money(adjustments?.disputeCharges) },
    ];
  }

  private renderChart(): void {
    this.chart?.destroy();
    this.chart = undefined;
    if (!this.report || !this.trendCanvas) return;

    const { trend, range } = this.report;
    const bar = { borderColor: '#ffffff', borderWidth: 1, maxBarThickness: 28 };
    this.chart = new Chart(this.trendCanvas.nativeElement, {
      type: 'bar',
      data: {
        labels: trend.map((point) => this.periodLabel(point.period, range.unit)),
        datasets: [
          { label: 'Vexaro profit', data: trend.map((point) => point.vexaroProfit), backgroundColor: VEXARO_COLOR, ...bar },
          { label: 'Distributor profit', data: trend.map((point) => point.distributorProfit), backgroundColor: DISTRIBUTOR_COLOR, ...bar },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { color: '#475569', boxWidth: 12, boxHeight: 12 } },
          tooltip: {
            callbacks: {
              label: (item) => `${item.dataset.label}: ${this.money(Number(item.raw))}`,
              afterBody: (items) => {
                const point = trend[items[0].dataIndex];
                return [`Shipments: ${point.shipments}`, `Vexaro margin: ${point.marginPercent}%`];
              },
            },
          },
        },
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { color: '#64748b', maxRotation: 0, autoSkipPadding: 12 } },
          y: {
            stacked: true,
            border: { display: false },
            grid: { color: '#edf2f7' },
            ticks: { color: '#64748b', callback: (value) => `₹${Number(value).toLocaleString('en-IN')}` },
          },
        },
      },
    });
  }

  private periodLabel(period: string, unit: 'day' | 'month'): string {
    const [year, month, day = 1] = period.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(
      'en-IN',
      unit === 'day' ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' },
    );
  }

  private toDateInput(date: Date): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
}

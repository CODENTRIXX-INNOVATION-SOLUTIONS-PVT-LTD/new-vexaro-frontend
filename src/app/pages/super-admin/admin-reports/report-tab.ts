import { Directive, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, switchMap } from 'rxjs';
import { ReportRange, ReportsService, ReportTabName } from '../../../services/reports.service';
import { getUserFriendlyError } from '../../../shared/user-facing-error';

export interface TrendPoint {
  /** YYYY-MM-DD, or YYYY-MM for long periods. */
  period: string;
  value: number;
}

/** Loads one tab's report, and loads it again whenever the period changes. */
@Directive()
export abstract class ReportTab<T> {
  readonly range = input.required<ReportRange>();

  readonly report = signal<T | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  protected abstract readonly tab: ReportTabName;
  private readonly reportsService = inject(ReportsService);

  constructor() {
    toObservable(this.range)
      .pipe(
        switchMap((range) => {
          this.loading.set(true);
          this.error.set('');
          return this.reportsService.getTabReport<T>(this.tab, range).pipe(
            catchError((error) => {
              this.report.set(null);
              this.loading.set(false);
              this.error.set(getUserFriendlyError(error, 'Could not load this report. Please try again.'));
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((res) => {
        this.report.set(res.data);
        this.loading.set(false);
      });
  }
}

export const formatRupees = (value: number): string =>
  `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const formatPercent = (value: number | null | undefined): string => (value == null ? '—' : `${value}%`);

export const formatDays = (value: number | null | undefined): string =>
  value == null ? '—' : `${value} ${value === 1 ? 'day' : 'days'}`;

/** ORDER_CREATED -> Order created */
export const formatCode = (code: string): string => {
  if (code === 'RTO') return 'Returned (RTO)';
  const text = code.replaceAll('_', ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const formatPeriod = (period: string): string => {
  const isMonth = period.length === 7;
  return new Date(isMonth ? `${period}-01` : period).toLocaleDateString('en-IN', {
    timeZone: 'UTC',
    month: 'short',
    ...(isMonth ? { year: 'numeric' } : { day: 'numeric' }),
  });
};

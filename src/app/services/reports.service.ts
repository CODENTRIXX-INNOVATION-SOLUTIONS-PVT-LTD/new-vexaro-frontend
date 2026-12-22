import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export type ReportTabName = 'shipments' | 'revenue' | 'merchants' | 'distributors';

/** Whole days on the Indian calendar (YYYY-MM-DD), both included. */
export interface ReportRange {
  dateFrom: string;
  dateTo: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly baseUrl = (window as any).__env?.apiUrl ?? 'http://localhost:5000/api/v1';
  private http = inject(HttpClient);

  // Main Reports Overview
  getReportsOverview(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/reports/overview`);
  }

  // Reports page: one report per tab
  getTabReport<T>(tab: ReportTabName, range: ReportRange): Observable<ApiResponse<T>> {
    return this.http.get<ApiResponse<T>>(`${this.baseUrl}/reports/tabs/${tab}`, { params: { ...range } });
  }

  getDistributorPerformance(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/reports/distributors/performance`);
  }

  // Profit & Margin Report
  getProfitReport(params: Record<string, string | number>): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/reports/profit`, { params: this.definedParams(params) });
  }

  getProfitShipments(params: Record<string, string | number>): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/reports/profit/shipments`, { params: this.definedParams(params) });
  }

  getProfitFilters(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/reports/profit/filters`);
  }

  exportProfitCsv(params: Record<string, string | number>): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/reports/profit/export`, { params: this.definedParams(params), responseType: 'blob' });
  }

  /** Drops empty filters, which the API would reject. */
  private definedParams(params: Record<string, string | number>): HttpParams {
    return new HttpParams({ fromObject: Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '')) });
  }
}

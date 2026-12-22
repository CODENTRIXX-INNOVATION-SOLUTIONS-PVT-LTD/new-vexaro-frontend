import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, EMPTY, Subject, switchMap } from 'rxjs';
import { ShipmentService } from '../../../services/shipment.service';
import { PaginationComponent } from '../../../shared/pagination/pagination';
import { getUserFriendlyError } from '../../../shared/user-facing-error';

type SortField = 'createdAt' | 'awb' | 'carrier' | 'weight';

interface ShipmentRow {
  id: string;
  awb: string;
  merchant: string;
  distributor: string;
  carrier: string;
  weight: number;
  createdAt: string;
  status: { label: string; css: string };
}

/** `value` is what the API filters by; one label can cover several statuses. */
const STATUSES = [
  { label: 'Pending', value: 'ORDER_CREATED', css: 'pending' },
  { label: 'In Transit', value: 'PICKED_UP,ARRIVED_AT_HUB,OUT_FOR_DELIVERY', css: 'transit' },
  { label: 'Delivered', value: 'DELIVERED', css: 'success' },
  { label: 'Failed', value: 'DELIVERY_FAILED', css: 'failed' },
  { label: 'Returned (RTO)', value: 'RTO', css: 'failed' },
  { label: 'Cancelled', value: 'CANCELLED', css: 'failed' },
];

const nameOf = (user: any, fallback: string): string =>
  user?.companyName || [user?.firstName, user?.lastName].filter(Boolean).join(' ') || fallback;

@Component({
  selector: 'app-shipments',
  imports: [DatePipe, FormsModule, RouterLink, PaginationComponent],
  templateUrl: './shipments.html',
  styleUrl: './shipments.css',
})
export class Shipments implements OnInit {
  private readonly shipmentService = inject(ShipmentService);
  private readonly destroyRef = inject(DestroyRef);

  readonly statuses = STATUSES;
  readonly columns: { label: string; sort?: SortField }[] = [
    { label: 'AWB Number', sort: 'awb' },
    { label: 'Merchant' },
    { label: 'Distributor' },
    { label: 'Carrier', sort: 'carrier' },
    { label: 'Weight', sort: 'weight' },
    { label: 'Date & Time', sort: 'createdAt' },
    { label: 'Status' },
  ];
  readonly limit = 20;

  readonly shipments = signal<ShipmentRow[]>([]);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly page = signal(1);
  readonly sortBy = signal<SortField>('createdAt');
  readonly sortOrder = signal<'asc' | 'desc'>('desc');

  searchTerm = '';
  status = '';

  private readonly search$ = new Subject<string>();
  private readonly load$ = new Subject<void>();

  ngOnInit(): void {
    this.search$
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.loadPage(1));

    // switchMap drops a slow earlier response, so it cannot replace a newer one.
    this.load$
      .pipe(
        switchMap(() => this.fetchShipments()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((response) => {
        this.shipments.set((response.data?.shipments ?? []).map((shipment) => this.toRow(shipment)));
        this.total.set(response.meta?.total ?? 0);
        this.loading.set(false);
      });

    this.loadPage(1);
  }

  onSearch(term: string): void {
    this.search$.next(term.trim());
  }

  sort(field: SortField): void {
    if (this.sortBy() === field) {
      this.sortOrder.update((order) => (order === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortBy.set(field);
      this.sortOrder.set(field === 'createdAt' ? 'desc' : 'asc');
    }
    this.loadPage(1);
  }

  loadPage(page: number): void {
    this.page.set(page);
    this.load$.next();
  }

  ariaSort(field?: SortField): 'ascending' | 'descending' | null {
    if (field !== this.sortBy()) return null;
    return this.sortOrder() === 'asc' ? 'ascending' : 'descending';
  }

  private fetchShipments() {
    this.loading.set(true);
    this.error.set('');
    return this.shipmentService
      .listShipments({
        page: this.page(),
        limit: this.limit,
        status: this.status,
        search: this.searchTerm.trim(),
        sortBy: this.sortBy(),
        sortOrder: this.sortOrder(),
      })
      .pipe(
        catchError((error) => {
          this.shipments.set([]);
          this.total.set(0);
          this.loading.set(false);
          this.error.set(getUserFriendlyError(error, 'Could not load shipments. Please try again.'));
          return EMPTY;
        }),
      );
  }

  private toRow(shipment: any): ShipmentRow {
    const status = STATUSES.find((option) => option.value.split(',').includes(shipment.status));
    return {
      id: shipment._id,
      awb: shipment.awb,
      merchant: nameOf(shipment.merchantId, 'Unknown'),
      distributor: nameOf(shipment.distributorId, 'N/A'),
      carrier: shipment.carrier || 'N/A',
      weight: shipment.weight,
      createdAt: shipment.createdAt,
      status: status ?? { label: shipment.status, css: 'pending' },
    };
  }
}

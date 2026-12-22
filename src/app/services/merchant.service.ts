import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface MerchantUser {
  id: string;
  email: string;
  role: string;
  isActive: boolean;
  mustChangeCredentials: boolean;
  firstName: string;
  lastName: string;
  phone: string;
  companyName: string;
  address: string;
  invitedBy: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  fullName?: string;
  warehouse?: MerchantWarehouse;
}

export interface MerchantWarehouse {
  _id?: string;
  id?: string;
  warehouseId: string;
  address: string;
  pincode: string;
  city: string;
  state: string;
  country: string;
  contactPerson: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  gstNo: string | null;
  isActive: boolean;
  velocityWarehouseId: string | null;
  velocitySyncedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

// Backend meta uses 'limit' and 'pages' (not pageSize / totalPages)
export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  pages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface MerchantListResponse {
  success: boolean;
  message: string;
  data: { users: MerchantUser[] };
  meta: PaginationMeta;
}

export interface MerchantDetailResponse {
  success: boolean;
  message: string;
  data: MerchantUser;
}

export interface MerchantWarehousesResponse {
  success: boolean;
  message: string;
  data: { warehouses: MerchantWarehouse[] };
}

export interface MerchantListQuery {
  search?: string;
  page?: number;
  limit?: number;
}

export interface WarehouseChangeRequestQuery {
  page?: number;
  limit?: number;
  status?: string;
}

@Injectable({ providedIn: 'root' })
export class MerchantService {
  private readonly baseUrl = (window as any).__env?.apiUrl ?? 'http://localhost:5000/api/v1';
  private http = inject(HttpClient);

  /**
   * GET /users?role=MERCHANT&search=...&page=...&limit=...
   */
  listMerchants(query: MerchantListQuery = {}): Observable<MerchantListResponse> {
    let params = new HttpParams().set('role', 'MERCHANT');
    if (query.search) params = params.set('search', query.search);
    if (query.page) params = params.set('page', query.page.toString());
    if (query.limit) params = params.set('limit', query.limit.toString());
    return this.http.get<MerchantListResponse>(`${this.baseUrl}/users`, { params });
  }

  /**
   * GET /users/:id
   * Returns user profile + nested warehouse if the user is a MERCHANT.
   */
  getMerchantById(id: string): Observable<MerchantDetailResponse> {
    return this.http.get<MerchantDetailResponse>(`${this.baseUrl}/users/${id}`);
  }

  /**
   * GET /users/warehouses
   * Returns active warehouses for the authenticated merchant.
   */
  listMyWarehouses(): Observable<MerchantWarehousesResponse> {
    return this.http.get<MerchantWarehousesResponse>(`${this.baseUrl}/users/warehouses`);
  }

  updateWarehouseContact(
    id: string,
    payload: { contactPerson?: string; phone?: string; email?: string },
  ): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/users/warehouses/${id}/contact`, payload);
  }

  updateWarehouseAddress(
    id: string,
    payload: { addressLine?: string; city?: string; state?: string; pincode?: string; country?: string },
  ): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/users/warehouses/${id}`, payload);
  }

  requestWarehouseAddressChange(
    id: string,
    payload: { addressLine: string; city: string; state: string; pincode: string; country?: string },
  ): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/users/warehouses/${id}/address-change-request`, payload);
  }

  /** GET /users/:merchantId/warehouses — Super Admin only */
  adminListMerchantWarehouses(merchantId: string): Observable<MerchantWarehousesResponse> {
    return this.http.get<MerchantWarehousesResponse>(`${this.baseUrl}/users/${merchantId}/warehouses`);
  }

  /** PATCH /users/:merchantId/warehouses/:warehouseId — Super Admin only */
  adminUpdateMerchantWarehouseAddress(
    merchantId: string,
    warehouseId: string,
    payload: { addressLine: string; city: string; state: string; pincode: string; country?: string },
  ): Observable<any> {
    return this.http.patch<any>(`${this.baseUrl}/users/${merchantId}/warehouses/${warehouseId}`, payload);
  }

  listWarehouseAddressChangeRequests(params: WarehouseChangeRequestQuery = {}): Observable<any> {
    let httpParams = new HttpParams();
    if (params.page) httpParams = httpParams.set('page', params.page.toString());
    if (params.limit) httpParams = httpParams.set('limit', params.limit.toString());
    if (params.status) httpParams = httpParams.set('status', params.status);
    return this.http.get<any>(`${this.baseUrl}/users/warehouses/address-change-requests`, { params: httpParams });
  }

  cancelWarehouseAddressChangeRequest(requestId: string): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/users/warehouses/address-change-requests/${requestId}/cancel`, {});
  }

  listDistributorWarehouseChangeRequests(params: WarehouseChangeRequestQuery = {}): Observable<any> {
    let httpParams = new HttpParams();
    if (params.page) httpParams = httpParams.set('page', params.page.toString());
    if (params.limit) httpParams = httpParams.set('limit', params.limit.toString());
    if (params.status) httpParams = httpParams.set('status', params.status);
    return this.http.get<any>(`${this.baseUrl}/users/distributor/warehouse-change-requests`, { params: httpParams });
  }

  approveWarehouseAddressChangeRequest(requestId: string): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/users/distributor/warehouse-change-requests/${requestId}/approve`, {});
  }

  rejectWarehouseAddressChangeRequest(requestId: string, reason: string): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/users/distributor/warehouse-change-requests/${requestId}/reject`, { reason });
  }

  /**
   * GET /users?role=DISTRIBUTOR&search=...&page=...&limit=...
   */
  listDistributors(query: MerchantListQuery = {}): Observable<MerchantListResponse> {
    let params = new HttpParams().set('role', 'DISTRIBUTOR');
    if (query.search) params = params.set('search', query.search);
    if (query.page) params = params.set('page', query.page.toString());
    if (query.limit) params = params.set('limit', query.limit.toString());
    return this.http.get<MerchantListResponse>(`${this.baseUrl}/users`, { params });
  }

  /**
   * GET /users/:id  (works for both MERCHANT and DISTRIBUTOR)
   */
  getDistributorById(id: string): Observable<MerchantDetailResponse> {
    return this.http.get<MerchantDetailResponse>(`${this.baseUrl}/users/${id}`);
  }
}

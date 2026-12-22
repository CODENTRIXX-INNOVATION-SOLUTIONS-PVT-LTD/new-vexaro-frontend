import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ShipmentListItem {
  id: string;
  awb: string;
  carrierAWB: string | null;
  carrier: string | null;
  status: string;
  merchantCost: number;
  weight: number;
  isCOD: boolean;
  codAmount: number;
  origin: any;
  destination: any;
  createdAt: string;
}

export interface ShipmentListResponse {
  success: boolean;
  message: string;
  data: { shipments: ShipmentListItem[] };
  meta: any;
}

export interface PincodeLocation {
  state: string;
  city: string;
  /** Other names merchants may know the place by: areas, towns, post offices. */
  cities: string[];
}

export interface PincodeLookup {
  pincode: string;
  found: boolean;
  /** More than one only when the pincode crosses a state border. */
  locations: PincodeLocation[];
}

@Injectable({ providedIn: 'root' })
export class ShipmentService {
  private readonly baseUrl = (window as any).__env?.apiUrl ?? 'http://localhost:5000/api/v1';
  private http = inject(HttpClient);

  listShipments(params: any = {}): Observable<ShipmentListResponse> {
    let httpParams = new HttpParams();
    if (params.page) httpParams = httpParams.set('page', params.page.toString());
    if (params.limit) httpParams = httpParams.set('limit', params.limit.toString());
    if (params.status) httpParams = httpParams.set('status', params.status);
    if (params.search) httpParams = httpParams.set('search', params.search);
    if (params.sortBy) httpParams = httpParams.set('sortBy', params.sortBy);
    if (params.sortOrder) httpParams = httpParams.set('sortOrder', params.sortOrder);
    if (params.merchant) httpParams = httpParams.set('merchant', params.merchant);
    if (params.distributor) httpParams = httpParams.set('distributor', params.distributor);
    if (params.isReturn !== undefined) httpParams = httpParams.set('isReturn', String(params.isReturn));
    if (params.shipmentType) httpParams = httpParams.set('shipmentType', params.shipmentType);
    return this.http.get<ShipmentListResponse>(`${this.baseUrl}/shipments`, { params: httpParams });
  }

  getShipmentById(id: string): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/shipments/${id}`);
  }

  createShipment(payload: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/shipments`, payload);
  }

  downloadCustomerBill(id: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/shipments/${id}/customer-bill`, { responseType: 'blob' });
  }

  getCustomerBillSummary(id: string): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/shipments/${id}/customer-bill-summary`);
  }

  createReverseShipment(payload: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/shipments/reverse`, payload);
  }

  cancelShipment(id: string): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/shipments/${id}`);
  }

  checkServiceability(payload: {
    fromPincode: string;
    toPincode: string;
    isCOD?: boolean;
    isForward?: boolean;
    weight?: number;
    length?: number;
    breadth?: number;
    height?: number;
    codAmount?: number;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/shipments/serviceability`, payload);
  }

  /** State and city suggestions for a delivery pincode. */
  lookupPincode(pincode: string): Observable<{ data: PincodeLookup }> {
    return this.http.get<{ data: PincodeLookup }>(`${this.baseUrl}/shipments/pincode/${pincode}`);
  }

  getStats(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/shipments/stats`);
  }

  trackAWB(awb: string): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/shipments/track/${awb}`);
  }

  bulkUpload(formData: FormData): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/shipments/bulk-upload`, formData);
  }

  getBulkUploadStatus(jobId: string): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/shipments/bulk-status/${jobId}`);
  }

  getShipmentsByMerchant(merchantId: string, params: any = {}): Observable<ShipmentListResponse> {
    let httpParams = new HttpParams().set('merchant', merchantId);
    if (params.page) httpParams = httpParams.set('page', params.page.toString());
    if (params.limit) httpParams = httpParams.set('limit', params.limit.toString());
    if (params.status) httpParams = httpParams.set('status', params.status);
    return this.http.get<ShipmentListResponse>(`${this.baseUrl}/shipments`, { params: httpParams });
  }

  /**
   * POST /shipments/velocity-rates
   * Gets carrier-specific rates from Velocity for a given shipment spec.
   * Used in create-shipment Step 4 to show per-carrier pricing.
   */
  getVelocityRates(payload: {
    journeyType:        'forward' | 'return';
    originPincode:      string;
    destinationPincode: string;
    deadWeight:         number;
    length:             number;
    width:              number;
    height:             number;
    paymentMethod?:     'cod' | 'prepaid';
    shipmentValue?:     number;
    qcApplicable?:      boolean;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/shipments/velocity-rates`, payload);
  }

  requestNdrReattempt(payload: {
    awb: string;
    updated_address?: { address_line?: string; landmark?: string };
    updated_phone_number?: string;
    comments?: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/shipments/velocity/ndr/reattempt`, payload);
  }

  initiateRto(awb: string): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/shipments/velocity/ndr/rto`, { awb });
  }

  listVelocityForwardOrders(filters: any = {}): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/shipments/velocity/orders/forward`, filters);
  }

  listVelocityReturnOrders(filters: any = {}): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/shipments/velocity/orders/returns`, filters);
  }
}

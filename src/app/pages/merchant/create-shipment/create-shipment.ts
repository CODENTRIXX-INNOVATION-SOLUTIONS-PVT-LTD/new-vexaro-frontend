import { afterNextRender, Component, DestroyRef, ElementRef, Injector, OnInit, signal, inject } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Router, RouterLink } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { CommonModule } from "@angular/common";
import { catchError, finalize, map, of, Subject, switchMap } from "rxjs";
import {
  MerchantService,
  MerchantWarehouse,
} from "../../../services/merchant.service";
import { PincodeLocation, ShipmentService } from "../../../services/shipment.service";
import { getUserFriendlyError } from "../../../shared/user-facing-error";
import { FieldErrors, ShipmentForm, validateStep } from "./create-shipment-validation";
import { INDIA_STATE_OPTIONS } from "./india-location-options";

@Component({
  selector: "app-create-shipment",
  standalone: true,
  imports: [FormsModule, RouterLink, CommonModule],
  templateUrl: "./create-shipment.html",
  styleUrls: ["./create-shipment.css"],
})
export class CreateShipment implements OnInit, ShipmentForm {
  private router = inject(Router);
  private merchantService = inject(MerchantService);
  private shipmentService = inject(ShipmentService);
  private destroyRef = inject(DestroyRef);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);

  // ── Payment / order fields ────────────────────────────────────────────────
  merchantOrderRef = "";
  declaredValue: number | null = 0;
  isCOD = false;
  codAmount: number | null = 0;

  currentStep = signal(1);
  isLoadingRates = signal(false);
  isSubmitting = signal(false);
  errorMessage = "";

  /** Fields the merchant has left, and steps they tried to finish: only these show errors. */
  private touchedFields = new Set<string>();
  private attemptedSteps = new Set<number>();

  // ── Success state (shown after booking instead of alert) ─────────────────
  bookingSuccess = signal(false);
  bookedAWB = signal("");
  bookedCarrierAWB = signal("");
  bookedCarrier = signal("");
  bookedLabelUrl = signal<string | null>(null);
  bookedShipmentId = signal("");

  // ── Step 1: Pickup details ────────────────────────────────────────────────
  pickupAddress = "";
  pickupContact = "";
  pickupPhone = "";
  pickupEmail = "";
  warehousePincode = "";
  selectedWarehouseMongoId = "";
  warehouses: MerchantWarehouse[] = [];
  pickupGST = "";

  addNewAddress(): void {
    this.router.navigate(["/merchant/warehouse"]);
  }

  // ── Step 2: Receiver details ──────────────────────────────────────────────
  receiverName = "";
  receiverPhone = "";
  receiverEmail = "";
  receiverAddress = "";
  receiverAddressLine1 = "";
  receiverAddressLine2 = "";
  receiverCountry = "India";
  receiverPincode = "";
  receiverCity = "";
  receiverState = "";
  readonly receiverCountries = ["India"];

  /**
   * The pincode fills in the state and city. "manual" means India Post does not
   * know the pincode or did not answer, so the merchant enters them instead.
   */
  readonly pincodeStatus = signal<"empty" | "loading" | "found" | "manual">("empty");
  readonly pincodeHint = signal("");
  readonly receiverStates = signal<string[]>([]);
  readonly receiverCities = signal<string[]>([]);
  private receiverLocations: PincodeLocation[] = [];
  private readonly pincodeLookup$ = new Subject<string>();

  updateReceiverAddress(): void {
    this.receiverAddress =
      this.receiverAddressLine1.trim() +
      (this.receiverAddressLine2.trim()
        ? ", " + this.receiverAddressLine2.trim()
        : "");
  }

  onPhoneInput(field: "pickupPhone" | "receiverPhone", event: Event): void {
    const input = event.target as HTMLInputElement;
    this[field] = input.value = this.cleanPhone(input.value);
  }

  onReceiverPincodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    input.value = input.value.replace(/\D/g, "").slice(0, 6);
    this.setReceiverPincode(input.value);
  }

  /** Digits only, without a leading 0 or +91. */
  private cleanPhone(value: string): string {
    return value.replace(/\D/g, "").replace(/^(0|91)(?=\d{10}$)/, "");
  }

  private setReceiverPincode(pincode: string): void {
    if (pincode === this.receiverPincode) return;
    this.receiverPincode = pincode;
    this.setReceiverLocations([]);
    this.pincodeHint.set("");

    const isComplete = /^[1-9]\d{5}$/.test(pincode);
    this.pincodeStatus.set(isComplete ? "loading" : "empty");
    this.pincodeLookup$.next(isComplete ? pincode : "");
  }

  onReceiverStateChange(state: string): void {
    const location = this.receiverLocations.find((item) => item.state === state);
    const listed = INDIA_STATE_OPTIONS.find((item) => item.name === state);
    this.receiverState = state;
    this.receiverCity = location?.city ?? "";
    this.receiverCities.set(location?.cities ?? listed?.cities ?? []);
  }

  private setReceiverLocations(locations: PincodeLocation[]): void {
    this.receiverLocations = locations;
    this.receiverStates.set(locations.map((location) => location.state));
    this.onReceiverStateChange(locations[0]?.state ?? "");
  }

  private listenForPincode(): void {
    this.pincodeLookup$
      .pipe(
        // An empty value cancels the lookup of a pincode that was edited meanwhile.
        switchMap((pincode) =>
          pincode
            ? this.shipmentService.lookupPincode(pincode).pipe(
                map((res) => ({ locations: res.data.locations, failed: false })),
                catchError(() => of({ locations: [], failed: true })),
              )
            : of(null),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (!result) return;
        this.setReceiverLocations(result.locations);
        if (result.locations.length) {
          this.pincodeStatus.set("found");
          this.pincodeHint.set(
            result.locations.length > 1
              ? "This pincode covers more than one state. Please check the state and city."
              : "Filled in from the pincode. You can change the city.",
          );
          return;
        }
        this.receiverStates.set(INDIA_STATE_OPTIONS.map((state) => state.name));
        this.pincodeStatus.set("manual");
        this.pincodeHint.set(
          result.failed
            ? "Could not look up this pincode right now. Please enter the state and city yourself."
            : "This pincode was not found. Please check it, or enter the state and city yourself.",
        );
      });
  }

  // ── Step 3: Package details ───────────────────────────────────────────────
  weight: number | null = 0.5;
  length: number | null = 10;
  width: number | null = 10;
  height: number | null = 10;
  itemType = "Parcel";
  isFragile = false;

  itemTypes = ["Documents", "Parcel", "Electronics", "Apparel", "Medicines"];

  // ── New Order Details fields ──────────────────────────────────────────────
  productName = "";
  sku = "";
  quantity: number | null = 1;
  sellingPrice: number | null = 0;
  discount: number | null = 0;
  tax: number | null = 0;
  paymentMethod = "Prepaid";
  merchantMarkup: number | null = 0;

  updateOrderValue(): void {
    const calculated =
      Number(this.sellingPrice || 0) * Number(this.quantity || 0) -
      Number(this.discount || 0) +
      Number(this.tax || 0);
    this.declaredValue = Math.max(0, Math.round(calculated * 100) / 100);
    if (this.paymentMethod === "COD") {
      this.codAmount = this.declaredValue;
    }
  }

  onPaymentMethodChange(val: string): void {
    this.paymentMethod = val;
    this.isCOD = val === "COD";
    if (!this.isCOD) {
      this.codAmount = 0;
    } else {
      this.codAmount = this.declaredValue;
    }
  }

  // ── Step 4: Rate selection ────────────────────────────────────────────────
  selectedCourierIndex = signal(0);
  couriers: any[] = [];

  ngOnInit(): void {
    this.listenForPincode();
    this.ensureGeneratedReferences();
    this.loadWarehouseDetails();
  }

  private ensureGeneratedReferences(): void {
    if (!this.merchantOrderRef) {
      this.merchantOrderRef = this.generateReference("ORD");
    }
    if (!this.sku) {
      this.sku = this.generateReference("SKU");
    }
  }

  private generateReference(prefix: string): string {
    const date = new Date();
    const stamp = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("");
    const random = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `VX-${prefix}-${stamp}-${random}`;
  }

  loadWarehouseDetails(): void {
    this.merchantService.listMyWarehouses().subscribe({
      next: (res) => {
        this.warehouses = res.data?.warehouses || [];
        if (!this.warehouses.length) {
          this.errorMessage =
            "No active pickup warehouse found. Please create or activate a warehouse first.";
          return;
        }
        this.applyWarehouse(this.warehouses[0]);
      },
      error: (err) => {
        console.error("Failed to load warehouses:", err);
        this.errorMessage =
          getUserFriendlyError(err, "Failed to load warehouse details.");
      },
    });
  }

  getWarehouseId(wh: MerchantWarehouse): string {
    return (wh as any)._id || (wh as any).id || "";
  }

  onWarehouseChange(mongoId: string): void {
    const wh = this.warehouses.find((w) => this.getWarehouseId(w) === mongoId);
    if (wh) this.applyWarehouse(wh);
  }

  private applyWarehouse(wh: MerchantWarehouse): void {
    this.selectedWarehouseMongoId = this.getWarehouseId(wh);
    this.pickupAddress = this.formatWarehouseAddress(wh);
    this.pickupContact = wh.contactPerson || "";
    this.pickupPhone = this.cleanPhone(wh.phone || "");
    this.pickupEmail = wh.email || "";
    this.warehousePincode = wh.pincode || "";
  }

  formatWarehouseAddress(wh: MerchantWarehouse): string {
    return `${wh.name || wh.warehouseId || "Warehouse"}, ${wh.address || ""}, ${wh.city || ""}, ${wh.state || ""} - ${wh.pincode || ""}`
      .replace(/\s+,/g, ",")
      .trim();
  }

  get totalAmount(): number {
    return this.couriers[this.selectedCourierIndex()]?.rate || 0;
  }

  get customerDeliveryCharge(): number {
    return Number((Number(this.totalAmount) + Number(this.merchantMarkup || 0)).toFixed(2));
  }

  get customerPayableAmount(): number {
    return Number((Number(this.declaredValue || 0) + this.customerDeliveryCharge).toFixed(2));
  }

  get canSubmitShipment(): boolean {
    const selected = this.couriers[this.selectedCourierIndex()];
    return Boolean(
      !this.isSubmitting() &&
      !this.isLoadingRates() &&
      selected?.id &&
      Number(selected.rate) > 0,
    );
  }

  private formatEstimatedDelivery(value: any): string | null {
    if (!value) return null;
    if (typeof value === "string") return value;
    if (typeof value === "number")
      return `${value} day${value === 1 ? "" : "s"}`;
    if (value instanceof Date) {
      return value.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
    if (typeof value === "object") {
      const nested =
        value.delivery ||
        value.date ||
        value.edd ||
        value.estimated_delivery ||
        value.estimatedDelivery;
      if (nested && nested !== value)
        return this.formatEstimatedDelivery(nested);
      if (value.min !== undefined && value.max !== undefined) {
        return `${value.min}-${value.max} day${Number(value.max) === 1 ? "" : "s"}`;
      }
      if (value.days !== undefined)
        return this.formatEstimatedDelivery(value.days);
    }
    return null;
  }

  // ── Step navigation ───────────────────────────────────────────────────────
  nextStep(): void {
    this.errorMessage = "";
    if (!this.isStepValid(this.currentStep())) return;
    if (this.currentStep() === 3) {
      this.checkServiceability();
    }
    if (this.currentStep() < 4) {
      this.currentStep.update((s) => s + 1);
    }
  }

  prevStep(): void {
    this.errorMessage = "";
    if (this.currentStep() > 1) {
      this.currentStep.update((s) => s - 1);
    }
  }

  selectStep(step: number): void {
    if (step <= this.currentStep()) {
      this.errorMessage = "";
      this.currentStep.set(step);
    }
  }

  // Serviceability check (called on Step 3 to Step 4 transition)
  checkServiceability(): void {
    this.couriers = [];
    this.selectedCourierIndex.set(0);
    this.isLoadingRates.set(true);
    this.errorMessage = "";

    // Step 1 — check which carriers serve this route
    this.shipmentService
      .checkServiceability({
        fromPincode: this.warehousePincode,
        toPincode: this.receiverPincode,
        isCOD: this.isCOD,
        isForward: true,
      })
      .subscribe({
        next: (res) => {
          const carriers: any[] = res.data?.carriers || res.carriers || [];

          if (!carriers.length) {
            this.isLoadingRates.set(false);
            this.errorMessage =
              "No courier is serviceable for this pickup and delivery pincode.";
            return;
          }

          // Step 2 — get Velocity per-carrier rates for this exact shipment spec
          // Velocity expects dead_weight in grams.
          this.shipmentService
            .getVelocityRates({
              journeyType: "forward",
              originPincode: this.warehousePincode,
              destinationPincode: this.receiverPincode,
              deadWeight: Number(this.weight) * 1000,
              length: Number(this.length),
              width: Number(this.width),
              height: Number(this.height),
              paymentMethod: this.isCOD ? "cod" : "prepaid",
              ...(this.isCOD && this.codAmount
                ? { shipmentValue: this.codAmount }
                : {}),
            })
            .subscribe({
              next: (rateRes) => {
                this.isLoadingRates.set(false);

                // Velocity returns an array of rate objects, each with courier_name and rateS

                const velocityRates: any[] =
                  rateRes.data?.carriers ||
                  rateRes.data?.serviceable_couriers ||
                  (Array.isArray(rateRes.data) ? rateRes.data : []) ||
                  [];

                // Build a lookup from carrier_id → Velocity rate entry
                const rateByCarrierId: Record<string, any> = {};
                const rateByName: Record<string, any> = {};
                if (Array.isArray(velocityRates)) {
                  for (const r of velocityRates) {
                    if (r.carrier_id) rateByCarrierId[r.carrier_id] = r;
                    const name = r.carrier_name || r.courier_name;
                    if (name) rateByName[name.toLowerCase()] = r;
                  }
                }

                // Merge serviceability carriers with rate data
                this.couriers = carriers
                  .map((c: any) => {
                    const carrierId = c.carrier_id || c.carrierId || "";
                    const carrierName =
                      c.carrier_name || c.carrierName || c.name || "Courier";

                    // Match by carrier_id first, fall back to name match
                    const rateEntry =
                      rateByCarrierId[carrierId] ||
                      rateByName[carrierName.toLowerCase()] ||
                      null;

                    const charges = rateEntry?.charges || {};
                    const totalRate = rateEntry
                      ? Number(
                          rateEntry.merchantCost ??
                            charges.total_forward_charges ??
                            charges.total_return_charges ??
                            rateEntry.total_amount ??
                            rateEntry.rate ??
                            rateEntry.total ??
                            0,
                        )
                      : 0;

                    return {
                      id: carrierId,
                      name: carrierName,
                      type: c.mode || c.service_type || "Forward shipment",
                      rate: totalRate,
                      etd: this.formatEstimatedDelivery(
                        rateEntry?.expected_delivery ||
                          rateEntry?.etd ||
                          rateEntry?.estimated_delivery ||
                          rateEntry?.estimatedDelivery,
                      ),
                      logo: "fas fa-truck-fast",
                      color: "#1e293b",
                    };
                  })
                  .filter(
                    (courier: any) => courier.id && Number(courier.rate) > 0,
                  );

                if (!this.couriers.length) {
                  this.errorMessage =
                    "No live priced courier is available for this shipment. Please change the route/package details and try again.";
                  return;
                }

                // Sort by rate ascending (cheapest first), unknown rates go to bottom
                this.couriers.sort((a, b) => {
                  if (!a.rate && !b.rate) return 0;
                  if (!a.rate) return 1;
                  if (!b.rate) return -1;
                  return a.rate - b.rate;
                });
              },
              error: (err) => {
                // Velocity rates failed — still show carriers but without pricing
                console.error("Velocity rates fetch failed:", err);
                this.isLoadingRates.set(false);
                this.couriers = [];
                this.errorMessage =
                  getUserFriendlyError(err, "Could not fetch live courier rates. Booking is blocked until a live priced courier is available.");
              },
            });
        },
        error: (err) => {
          this.isLoadingRates.set(false);
          this.errorMessage =
            getUserFriendlyError(err, "Failed to check serviceability. Please try again.");
        },
      });
  }

  // ── Create shipment (Step 4 submit) ───────────────────────────────────────
  createShipment(): void {
    if (this.isSubmitting()) return;
    this.errorMessage = "";
    this.ensureGeneratedReferences();

    // An earlier step may have been changed since it was checked.
    const invalidStep = [1, 2, 3, 4].find((step) => !this.isStepValid(step));
    if (invalidStep) {
      this.currentStep.set(invalidStep);
      return;
    }

    const selected = this.couriers[this.selectedCourierIndex()];
    if (!selected) {
      this.errorMessage = "Please select a courier to book shipment.";
      return;
    }
    if (!selected.id || Number(selected.rate) <= 0) {
      this.errorMessage = "Please select a live priced courier before booking.";
      return;
    }

    const confirmed = window.confirm(
      `Generate the customer bill for ₹${this.customerPayableAmount.toFixed(2)}?\n\n` +
      `Product price: ₹${Number(this.declaredValue).toFixed(2)}\n` +
      `Delivery charge: ₹${this.customerDeliveryCharge.toFixed(2)}`
    );
    if (!confirmed) return;

    this.updateReceiverAddress();

    const payload = {
      serviceType: "STANDARD",
      weight: this.weight,
      length: this.length,
      breadth: this.width,
      height: this.height,
      warehouseId: this.selectedWarehouseMongoId,
      destination: {
        name: this.receiverName.trim(),
        phone: this.receiverPhone,
        ...(this.receiverEmail.trim() ? { email: this.receiverEmail.trim() } : {}),
        addressLine: this.receiverAddress,
        city: this.receiverCity.trim(),
        state: this.receiverState,
        pincode: this.receiverPincode,
        country: this.receiverCountry || "India",
      },
      carrierId: selected.id || undefined,
      expectedCost: selected.rate || undefined,
      isCOD: this.isCOD,
      paymentMethod: this.isCOD ? "COD" : "PREPAID",
      codAmount: this.isCOD ? this.codAmount : 0,
      declaredValue: this.declaredValue,
      productName: this.productName.trim(),
      sku: this.sku,
      quantity: this.quantity,
      sellingPrice: this.sellingPrice,
      discount: this.discount ?? 0,
      tax: this.tax ?? 0,
      merchantOrderRef: this.merchantOrderRef || undefined,
      merchantMarkup: Number(this.merchantMarkup || 0),
    };

    this.isSubmitting.set(true);

    this.shipmentService
      .createShipment(payload)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (res) => {
          const data = res.data || res;
          // Show inline success state with AWB and label URL
          this.bookedAWB.set(data.awb || "");
          this.bookedCarrierAWB.set(data.carrierAWB || "");
          this.bookedCarrier.set(data.carrier || selected.name || "");
          this.bookedLabelUrl.set(data.labelUrl || null);
          this.bookedShipmentId.set(data._id || data.id || "");
          this.bookingSuccess.set(true);
        },
        error: (err) => {
          this.errorMessage =
            getUserFriendlyError(err, "Failed to create shipment. Please try again.");
        },
      });
  }

  goToShipments(): void {
    this.router.navigate(["/merchant/shipments"]);
  }

  downloadCustomerBill(): void {
    const shipmentId = this.bookedShipmentId();
    if (!shipmentId) return;
    this.shipmentService.downloadCustomerBill(shipmentId).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `customer-bill-${this.bookedAWB()}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: async (err) => {
        this.errorMessage = await this.getCustomerBillDownloadError(err);
      },
    });
  }

  private async getCustomerBillDownloadError(err: any): Promise<string> {
    if (err?.error instanceof Blob) {
      try {
        const payload = JSON.parse(await err.error.text());
        return payload?.message || "Failed to download customer bill.";
      } catch {
        return "Failed to download customer bill.";
      }
    }
    return getUserFriendlyError(err, "Failed to download customer bill.");
  }

  bookAnother(): void {
    this.bookingSuccess.set(false);
    this.currentStep.set(1);
    this.bookedAWB.set("");
    this.bookedCarrierAWB.set("");
    this.bookedCarrier.set("");
    this.bookedLabelUrl.set(null);
    this.bookedShipmentId.set("");
    this.couriers = [];
    this.receiverName = "";
    this.receiverPhone = "";
    this.receiverEmail = "";
    this.receiverAddress = "";
    this.receiverAddressLine1 = "";
    this.receiverAddressLine2 = "";
    this.receiverCountry = "India";
    this.setReceiverPincode("");
    this.merchantOrderRef = "";
    this.isCOD = false;
    this.codAmount = 0;
    this.declaredValue = 0;
    this.weight = 0.5;
    this.length = 10;
    this.width = 10;
    this.height = 10;

    // Reset new fields
    this.productName = "";
    this.sku = "";
    this.quantity = 1;
    this.sellingPrice = 0;
    this.discount = 0;
    this.tax = 0;
    this.paymentMethod = "Prepaid";
    this.merchantMarkup = 0;
    this.pickupGST = "";
    this.touchedFields.clear();
    this.attemptedSteps.clear();
    this.ensureGeneratedReferences();
  }

  // ── Validation ────────────────────────────────────────────────────────────
  /** Message to show under a field, or "" while it is fine or not filled in yet. */
  fieldError(field: keyof FieldErrors): string {
    const step = this.currentStep();
    if (!this.touchedFields.has(field) && !this.attemptedSteps.has(step)) return "";
    return validateStep(step, this)[field] ?? "";
  }

  get stepError(): string {
    if (this.errorMessage) return this.errorMessage;
    const step = this.currentStep();
    const hasErrors = this.attemptedSteps.has(step) && Object.keys(validateStep(step, this)).length > 0;
    return hasErrors ? "Please correct the highlighted fields to continue." : "";
  }

  onFieldBlur(event: FocusEvent): void {
    // A message appearing now would move the button that is being clicked.
    if (event.relatedTarget instanceof HTMLButtonElement) return;
    this.touchedFields.add((event.target as HTMLElement).id);
  }

  private isStepValid(step: number): boolean {
    this.attemptedSteps.add(step);
    if (step === 2 && this.pincodeStatus() === "loading") {
      this.errorMessage = "Please wait while the pincode is looked up.";
      return false;
    }
    if (!Object.keys(validateStep(step, this)).length) return true;
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>(".form-control.is-invalid")?.focus(),
      { injector: this.injector },
    );
    return false;
  }
}

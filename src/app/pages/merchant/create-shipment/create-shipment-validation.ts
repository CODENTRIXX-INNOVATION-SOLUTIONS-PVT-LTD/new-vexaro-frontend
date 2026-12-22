/** Limits the server enforces when a shipment is booked. Keep them in step with it. */
const MAX_WEIGHT_KG = 50;
const MAX_SIZE_CM = 200;
const MAX_ORDER_VALUE = 1_000_000;
const MAX_COD_AMOUNT = 50_000;
const MAX_MARKUP = 1_000_000;

const MOBILE = /^[6-9]\d{9}$/;
const PINCODE = /^[1-9]\d{5}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GST = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const HAS_LETTER = /\p{L}/u;

/** A number input that is left blank gives null. */
type NumberInput = number | null;

export interface ShipmentForm {
  selectedWarehouseMongoId: string;
  warehousePincode: string;
  pickupContact: string;
  pickupPhone: string;
  pickupEmail: string;
  pickupGST: string;

  receiverName: string;
  receiverPhone: string;
  receiverEmail: string;
  receiverAddressLine1: string;
  receiverPincode: string;
  receiverState: string;
  receiverCity: string;

  productName: string;
  quantity: NumberInput;
  sellingPrice: NumberInput;
  discount: NumberInput;
  tax: NumberInput;
  declaredValue: NumberInput;
  isCOD: boolean;
  codAmount: NumberInput;
  weight: NumberInput;
  length: NumberInput;
  width: NumberInput;
  height: NumberInput;

  merchantMarkup: NumberInput;
}

/** Field name to message. A field without a problem has no entry. */
export type FieldErrors = Partial<Record<keyof ShipmentForm, string>>;

const rupees = (value: number) => `₹${value.toLocaleString("en-IN")}`;

const nameError = (value: string, label: string) => {
  if (!value.trim()) return `Enter the ${label}.`;
  return HAS_LETTER.test(value) ? "" : `The ${label} must contain letters.`;
};

const mobileError = (value: string) => {
  if (!value.trim()) return "Enter a mobile number.";
  return MOBILE.test(value) ? "" : "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.";
};

const emailError = (value: string) =>
  !value.trim() || EMAIL.test(value.trim()) ? "" : "Enter a valid email address, or leave it blank.";

const moneyError = (value: NumberInput, label: string, max: number) => {
  if (value === null) return "";
  if (value < 0) return `${label} cannot be negative.`;
  if (value > max) return `${label} cannot be more than ${rupees(max)}.`;
  const paise = value * 100;
  return Math.abs(paise - Math.round(paise)) < 1e-6 ? "" : `${label} can have at most 2 decimal places.`;
};

const measureError = (value: NumberInput, label: string, max: number, unit: string) => {
  if (value === null) return `Enter the ${label}.`;
  if (value <= 0) return `The ${label} must be more than 0.`;
  return value > max ? `The ${label} cannot be more than ${max} ${unit}.` : "";
};

function pickupErrors(form: ShipmentForm): FieldErrors {
  let warehouse = "";
  if (!form.selectedWarehouseMongoId) warehouse = "Select a pickup warehouse.";
  else if (!PINCODE.test(form.warehousePincode)) {
    warehouse = "This warehouse has no valid pincode. Update it on the Warehouse page.";
  }
  const gst = form.pickupGST.trim();
  return {
    selectedWarehouseMongoId: warehouse,
    pickupContact: nameError(form.pickupContact, "contact person name"),
    pickupPhone: mobileError(form.pickupPhone),
    pickupEmail: emailError(form.pickupEmail),
    pickupGST: !gst || GST.test(gst.toUpperCase()) ? "" : "Enter a valid 15-character GST number, or leave it blank.",
  };
}

function receiverErrors(form: ShipmentForm): FieldErrors {
  return {
    receiverName: nameError(form.receiverName, "receiver name"),
    receiverPhone: mobileError(form.receiverPhone),
    receiverEmail: emailError(form.receiverEmail),
    receiverAddressLine1:
      form.receiverAddressLine1.trim().length >= 3 ? "" : "Enter the house number, building or street.",
    receiverPincode: PINCODE.test(form.receiverPincode) ? "" : "Enter a valid 6-digit pincode.",
    receiverState: form.receiverState ? "" : "Select the state.",
    receiverCity: nameError(form.receiverCity, "city"),
  };
}

function packageErrors(form: ShipmentForm): FieldErrors {
  const quantity = form.quantity ?? 0;
  const itemsTotal = (form.sellingPrice ?? 0) * quantity;
  const orderValue = form.declaredValue ?? 0;

  let quantityMessage = "";
  if (quantity <= 0) quantityMessage = "Quantity must be at least 1.";
  else if (!Number.isInteger(quantity)) quantityMessage = "Quantity must be a whole number.";

  let codMessage = "";
  if (form.isCOD) {
    const codAmount = form.codAmount ?? 0;
    if (codAmount === 0) codMessage = "Enter the amount to collect.";
    else if (codAmount > 0 && codAmount > orderValue) codMessage = "COD amount cannot be more than the order value.";
    else codMessage = moneyError(form.codAmount, "COD amount", MAX_COD_AMOUNT);
  }

  return {
    productName: form.productName.trim() ? "" : "Enter the product name.",
    quantity: quantityMessage,
    sellingPrice:
      form.sellingPrice === null
        ? "Enter the selling price."
        : moneyError(form.sellingPrice, "Selling price", MAX_ORDER_VALUE),
    discount:
      moneyError(form.discount, "Discount", MAX_ORDER_VALUE) ||
      ((form.discount ?? 0) > itemsTotal ? "Discount cannot be more than the price of the items." : ""),
    tax: moneyError(form.tax, "Tax", MAX_ORDER_VALUE),
    declaredValue:
      orderValue === 0
        ? "Order value must be more than ₹0."
        : moneyError(form.declaredValue, "Order value", MAX_ORDER_VALUE),
    codAmount: codMessage,
    weight: measureError(form.weight, "weight", MAX_WEIGHT_KG, "kg"),
    length: measureError(form.length, "length", MAX_SIZE_CM, "cm"),
    width: measureError(form.width, "width", MAX_SIZE_CM, "cm"),
    height: measureError(form.height, "height", MAX_SIZE_CM, "cm"),
  };
}

function rateErrors(form: ShipmentForm): FieldErrors {
  return { merchantMarkup: moneyError(form.merchantMarkup, "Markup", MAX_MARKUP) };
}

const STEP_RULES = [pickupErrors, receiverErrors, packageErrors, rateErrors];

/** Problems on one step (1 to 4) of the Create Shipment form. */
export function validateStep(step: number, form: ShipmentForm): FieldErrors {
  const errors = STEP_RULES[step - 1](form);
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
}

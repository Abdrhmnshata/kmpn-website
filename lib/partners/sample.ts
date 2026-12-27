import type { Deal } from "./types";

/** Made-up deals for the preview's "sample numbers" view. Never shown as real ones. */
export const SAMPLE_DEALS: Deal[] = [
  { id: "x1", client: "عميل تجريبي أ", store: null, from: "kmpn", service: "إدارة إعلانات", stage: "Closed Won", value: 60000, currency: "EGP", rate: 10, payment: "Due" },
  { id: "x2", client: "عميل تجريبي ب", store: null, from: "kmpn", service: "تحسين معدل التحويل", stage: "Closed Won", value: 12000, currency: "SAR", rate: 10, payment: "Paid" },
  { id: "x3", client: "عميل تجريبي ج", store: null, from: "kmpn", service: "إدارة إعلانات", stage: "Meeting Scheduled", value: null, currency: "EGP", rate: 10, payment: "Not due yet" },
  { id: "x4", client: "عميل تجريبي د", store: null, from: "partner", service: "متجر Shopify", stage: "Closed Won", value: 90000, currency: "EGP", rate: 10, payment: "Due" },
  { id: "x5", client: "عميل تجريبي هـ", store: null, from: "partner", service: "هوية بصرية", stage: "Client Contacted", value: null, currency: "SAR", rate: 10, payment: "Not due yet" },
];

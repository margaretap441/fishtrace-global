export const BATCH_ONCHAIN_STATUS = {
  Registered: 0,
  Verified: 1,
  RevisionRequired: 2,
  Rejected: 3,
  Expired: 4,
  ReadyForListing: 5,
  Listed: 6,
} as const;

export const DB_BATCH_TO_ONCHAIN: Record<string, number> = {
  DRAFT: BATCH_ONCHAIN_STATUS.Registered,
  PENDING_VERIFICATION: BATCH_ONCHAIN_STATUS.Registered,
  VERIFIED: BATCH_ONCHAIN_STATUS.Verified,
  REVISION_REQUIRED: BATCH_ONCHAIN_STATUS.RevisionRequired,
  REJECTED: BATCH_ONCHAIN_STATUS.Rejected,
  EXPIRED: BATCH_ONCHAIN_STATUS.Expired,
  READY_FOR_LISTING: BATCH_ONCHAIN_STATUS.ReadyForListing,
  LISTED: BATCH_ONCHAIN_STATUS.Listed,
  SOLD_OUT: BATCH_ONCHAIN_STATUS.Listed,
};

export const SHIPMENT_ONCHAIN_STATUS = {
  Created: 0,
  AwaitingDocuments: 1,
  ExportReady: 2,
  CustomsProcessing: 3,
  Shipped: 4,
  InTransit: 5,
  Arrived: 6,
  CustomsInspection: 7,
  Delivered: 8,
  Disputed: 9,
  Cancelled: 10,
} as const;

export const DB_SHIPMENT_TO_ONCHAIN: Record<string, number> = {
  PENDING: SHIPMENT_ONCHAIN_STATUS.Created,
  AWAITING_DOCUMENTS: SHIPMENT_ONCHAIN_STATUS.AwaitingDocuments,
  EXPORT_READY: SHIPMENT_ONCHAIN_STATUS.ExportReady,
  CUSTOMS_PROCESSING: SHIPMENT_ONCHAIN_STATUS.CustomsProcessing,
  SHIPPED: SHIPMENT_ONCHAIN_STATUS.Shipped,
  IN_TRANSIT: SHIPMENT_ONCHAIN_STATUS.InTransit,
  ARRIVED: SHIPMENT_ONCHAIN_STATUS.Arrived,
  CUSTOMS_INSPECTION: SHIPMENT_ONCHAIN_STATUS.CustomsInspection,
  DELIVERED: SHIPMENT_ONCHAIN_STATUS.Delivered,
  DISPUTED: SHIPMENT_ONCHAIN_STATUS.Disputed,
  CANCELLED: SHIPMENT_ONCHAIN_STATUS.Cancelled,
};

export const BATCH_STATUS_LABEL: Record<number, string> = {
  0: "Registered", 1: "Verified", 2: "RevisionRequired", 3: "Rejected",
  4: "Expired", 5: "ReadyForListing", 6: "Listed",
};

export const SHIPMENT_STATUS_LABEL: Record<number, string> = {
  0: "Created", 1: "AwaitingDocuments", 2: "ExportReady", 3: "CustomsProcessing",
  4: "Shipped", 5: "InTransit", 6: "Arrived", 7: "CustomsInspection",
  8: "Delivered", 9: "Disputed", 10: "Cancelled",
};

export interface TransferInventoryInputDTO {
  productId: string;
  sourceLocationId: string;
  destinationLocationId: string;
  quantity: number;
}

export interface TransferInventoryOutputDTO {
  ledgerEntryId: string;
  productId: string;
  sourceLocationId: string;
  destinationLocationId: string;
  quantity: number;
  transactionTime: string;
}

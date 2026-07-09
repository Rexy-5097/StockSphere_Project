import { Carton } from './carton.entity.js';

export interface ShipmentProps {
  id: string;
  shipmentNumber: string;
  status: 'PENDING' | 'PACKED' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED';
  carrier?: string;
  trackingNumber?: string;
  vehicleNumber?: string;
  driverName?: string;
  dispatchGate?: string;
  dispatchTime?: Date;
  estimatedDelivery?: Date;
  actualDelivery?: Date;
  deliveryAttemptCount?: number;
  receiverName?: string;
  receiverSignature?: string;
  proofOfDelivery?: string;
  cartons: Carton[];
  createdAt?: Date;
  updatedAt?: Date;
}

export class Shipment {
  private readonly cartonsMap: Map<string, Carton>;

  private constructor(private readonly props: ShipmentProps) {
    if (!props.shipmentNumber || props.shipmentNumber.trim() === '') {
      throw new Error('Shipment number is required.');
    }
    this.cartonsMap = new Map();
    for (const carton of props.cartons) {
      this.cartonsMap.set(carton.getId(), carton);
    }
  }

  public static create(props: ShipmentProps): Shipment {
    return new Shipment({
      ...props,
      status: props.status || 'PENDING',
      createdAt: props.createdAt || new Date(),
      updatedAt: props.updatedAt || new Date(),
    });
  }

  public getId(): string {
    return this.props.id;
  }

  public getShipmentNumber(): string {
    return this.props.shipmentNumber;
  }

  public getStatus(): 'PENDING' | 'PACKED' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED' {
    return this.props.status;
  }

  public getCarrier(): string | undefined {
    return this.props.carrier;
  }

  public getTrackingNumber(): string | undefined {
    return this.props.trackingNumber;
  }

  public getVehicleNumber(): string | undefined {
    return this.props.vehicleNumber;
  }

  public getDriverName(): string | undefined {
    return this.props.driverName;
  }

  public getDispatchGate(): string | undefined {
    return this.props.dispatchGate;
  }

  public getDispatchTime(): Date | undefined {
    return this.props.dispatchTime;
  }

  public getCartons(): Carton[] {
    return Array.from(this.cartonsMap.values());
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt!;
  }

  public pack(cartons: Carton[]): void {
    if (this.props.status !== 'PENDING') {
      throw new Error('Only shipments in PENDING status can be packed.');
    }
    this.cartonsMap.clear();
    for (const carton of cartons) {
      this.cartonsMap.set(carton.getId(), carton);
    }
    this.props.status = 'PACKED';
    this.props.updatedAt = new Date();
  }

  public dispatch(details: {
    carrier: string;
    trackingNumber: string;
    vehicleNumber?: string;
    driverName?: string;
    dispatchGate?: string;
  }): void {
    if (this.props.status !== 'PACKED') {
      throw new Error('Only packed shipments can be dispatched.');
    }
    this.props.status = 'DISPATCHED';
    this.props.carrier = details.carrier;
    this.props.trackingNumber = details.trackingNumber;
    this.props.vehicleNumber = details.vehicleNumber;
    this.props.driverName = details.driverName;
    this.props.dispatchGate = details.dispatchGate;
    this.props.dispatchTime = new Date();
    this.props.updatedAt = new Date();
  }

  public cancel(): void {
    if (this.props.status === 'DISPATCHED' || this.props.status === 'CANCELLED') {
      throw new Error('Dispatched or cancelled shipments cannot be cancelled.');
    }
    this.props.status = 'CANCELLED';
    this.props.updatedAt = new Date();
  }

  public deliver(details: {
    receiverName: string;
    receiverSignature: string;
    proofOfDelivery?: string;
  }): void {
    if (this.props.status !== 'DISPATCHED') {
      throw new Error('Only dispatched shipments can be delivered.');
    }
    this.props.status = 'DELIVERED';
    this.props.actualDelivery = new Date();
    this.props.receiverName = details.receiverName;
    this.props.receiverSignature = details.receiverSignature;
    this.props.proofOfDelivery = details.proofOfDelivery;
    this.props.updatedAt = new Date();
  }
}

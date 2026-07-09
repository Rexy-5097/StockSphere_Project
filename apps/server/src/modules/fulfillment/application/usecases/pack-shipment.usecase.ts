import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';
import { Shipment } from '../../domain/entities/shipment.entity.js';
import { Carton } from '../../domain/entities/carton.entity.js';
import { PackShipmentInputDTO, PackShipmentResponseDTO } from '../dtos/packing.dto.js';

export class PackShipmentUseCase {
  constructor(
    private readonly repo: IFulfillmentRepository,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly eventPublisher: IEventPublisher
  ) {}

  public async execute(input: PackShipmentInputDTO): Promise<Result<PackShipmentResponseDTO>> {
    try {
      return await this.txManager.execute(async () => {
        let shipment = await this.repo.findShipmentByIdWithLock(input.shipmentId);

        if (!shipment) {
          // If shipment not found, create a new shipment record
          shipment = Shipment.create({
            id: input.shipmentId,
            shipmentNumber: `SH-${Math.floor(100000 + Math.random() * 900000)}`,
            status: 'PENDING',
            cartons: [],
          });
        }

        const cartonsList = input.cartons.map((c) =>
          Carton.create({
            id: this.uuidGenerator.generate(),
            shipmentId: shipment!.getId(),
            cartonNumber: c.cartonNumber,
            barcode: c.barcode,
            labelUrl: c.labelUrl,
            sealNumber: c.sealNumber,
            length: c.length,
            width: c.width,
            height: c.height,
            weight: c.weight,
            contents: c.contents,
          })
        );

        shipment.pack(cartonsList);
        await this.repo.saveShipment(shipment);

        // Emit Event
        await this.eventPublisher.publish({
          eventName: 'ShipmentPacked',
          occurredAt: new Date(),
          payload: {
            shipmentId: shipment.getId(),
            shipmentNumber: shipment.getShipmentNumber(),
            cartonsCount: cartonsList.length,
          },
        });

        return Result.ok<PackShipmentResponseDTO>({
          shipmentId: shipment.getId(),
          status: shipment.getStatus(),
          cartonsCount: cartonsList.length,
        });
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}

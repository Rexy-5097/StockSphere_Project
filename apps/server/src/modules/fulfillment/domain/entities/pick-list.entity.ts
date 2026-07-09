import { PickTask } from './pick-task.entity.js';

export interface PickListProps {
  id: string;
  pickListNumber: string;
  status: 'CREATED' | 'RELEASED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  warehouseId: string;
  strategy: 'FIFO' | 'FEFO' | 'QTY_HIGH' | 'DIST_LOW';
  tasks: PickTask[];
  createdAt?: Date;
  updatedAt?: Date;
}

export class PickList {
  private readonly tasksMap: Map<string, PickTask>;

  private constructor(private readonly props: PickListProps) {
    if (!props.pickListNumber || props.pickListNumber.trim() === '') {
      throw new Error('Pick list number is required.');
    }
    this.tasksMap = new Map();
    for (const task of props.tasks) {
      this.tasksMap.set(task.getId(), task);
    }
  }

  public static create(props: PickListProps): PickList {
    return new PickList({
      ...props,
      createdAt: props.createdAt || new Date(),
      updatedAt: props.updatedAt || new Date(),
    });
  }

  public getId(): string {
    return this.props.id;
  }

  public getPickListNumber(): string {
    return this.props.pickListNumber;
  }

  public getStatus(): 'CREATED' | 'RELEASED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' {
    return this.props.status;
  }

  public getWarehouseId(): string {
    return this.props.warehouseId;
  }

  public getStrategy(): 'FIFO' | 'FEFO' | 'QTY_HIGH' | 'DIST_LOW' {
    return this.props.strategy;
  }

  public getTasks(): PickTask[] {
    return Array.from(this.tasksMap.values());
  }

  public getTask(id: string): PickTask | undefined {
    return this.tasksMap.get(id);
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt!;
  }

  public release(): void {
    if (this.props.status !== 'CREATED') {
      throw new Error('Only pick lists in CREATED status can be released.');
    }
    this.props.status = 'RELEASED';
    this.props.updatedAt = new Date();
  }

  public startPicking(operatorId: string): void {
    if (this.props.status !== 'RELEASED') {
      throw new Error('Only released pick lists can be started.');
    }
    this.props.status = 'IN_PROGRESS';
    for (const task of this.getTasks()) {
      task.assignTo(operatorId);
    }
    this.props.updatedAt = new Date();
  }

  public completePicking(): void {
    if (this.props.status !== 'IN_PROGRESS') {
      throw new Error('Only pick lists in progress can be completed.');
    }

    // Verify all tasks are either picked or cancelled
    const pendingTasks = this.getTasks().filter((t) => t.getStatus() === 'PENDING');
    if (pendingTasks.length > 0) {
      throw new Error('Cannot complete pick list while tasks are still pending.');
    }

    this.props.status = 'COMPLETED';
    this.props.updatedAt = new Date();
  }

  public cancel(): void {
    if (this.props.status === 'COMPLETED' || this.props.status === 'CANCELLED') {
      throw new Error('Completed or cancelled pick lists cannot be cancelled.');
    }
    this.props.status = 'CANCELLED';
    for (const task of this.getTasks()) {
      if (task.getStatus() === 'PENDING') {
        task.cancel();
      }
    }
    this.props.updatedAt = new Date();
  }
}

import { PickStrategy } from './pick.strategy.js';
import { FIFOStrategy } from './fifo.strategy.js';
import { FEFOStrategy } from './fefo.strategy.js';
import { HighestQuantityStrategy } from './highest-quantity.strategy.js';
import { ShortestPathStrategy } from './shortest-path.strategy.js';

export class PickStrategyFactory {
  public static getStrategy(strategy: 'FIFO' | 'FEFO' | 'QTY_HIGH' | 'DIST_LOW'): PickStrategy {
    switch (strategy) {
      case 'FIFO':
        return new FIFOStrategy();
      case 'FEFO':
        return new FEFOStrategy();
      case 'QTY_HIGH':
        return new HighestQuantityStrategy();
      case 'DIST_LOW':
        return new ShortestPathStrategy();
      default:
        throw new Error(`Unsupported picking strategy: ${strategy}`);
    }
  }
}

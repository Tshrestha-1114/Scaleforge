/**
 * CAPEngine — CAP theorem interactive simulator.
 *
 * Manages CP vs AP mode and network partition state.
 * SimulationEngine listens to partition events to change routing behavior.
 * The visual (broken red line) is handled in main.js.
 *
 * CP (Consistency + Partition tolerance):
 *   During a partition, DB write requests are REJECTED to preserve consistency.
 *   Reads may return stale data or fail. The system prefers correctness over availability.
 *
 * AP (Availability + Partition tolerance):
 *   During a partition, both sides continue accepting writes independently.
 *   Divergent state accumulates and must be reconciled when the partition heals.
 *   The system prefers availability over consistency.
 *
 * Emits:
 *   cap:mode            { mode }           — when CP/AP toggle changes
 *   cap:partition_start { mode }           — when partition begins
 *   cap:partition_end   { mode }           — when partition heals
 *   cap:write_rejected  {}                 — CP mode rejects a write
 *   cap:stale_write     {}                 — AP mode accepts a diverging write
 */

import { bus } from './EventBus.js';

const PARTITION_DURATION_MS = 9000;

export class CAPEngine {
  #mode        = 'CP';
  #partitioned = false;
  #healTimer   = null;

  get mode()        { return this.#mode; }
  get partitioned() { return this.#partitioned; }

  setMode(mode) {
    if (mode !== 'CP' && mode !== 'AP') return;
    if (mode === this.#mode) return;
    this.#mode = mode;
    bus.emit('cap:mode', { mode });
  }

  toggleMode() {
    this.setMode(this.#mode === 'CP' ? 'AP' : 'CP');
  }

  triggerPartition() {
    if (this.#partitioned) return false;
    this.#partitioned = true;
    bus.emit('cap:partition_start', { mode: this.#mode });

    clearTimeout(this.#healTimer);
    this.#healTimer = setTimeout(() => {
      this.#partitioned = false;
      bus.emit('cap:partition_end', { mode: this.#mode });
    }, PARTITION_DURATION_MS);

    return true;
  }

  /**
   * Called by SimulationEngine before routing a packet to the DB.
   * Returns: 'allow' | 'reject' | 'stale'
   */
  checkDbAccess() {
    if (!this.#partitioned) return 'allow';
    if (this.#mode === 'CP') {
      bus.emit('cap:write_rejected', {});
      return 'reject';
    }
    bus.emit('cap:stale_write', {});
    return 'stale';
  }
}

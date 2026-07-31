import { describe, expect, it } from 'vitest';
import { EditSyncGate } from './edit-sync';

describe('EditSyncGate', () => {
  it('treats a change with no history as external', () => {
    const gate = new EditSyncGate();
    expect(gate.classify('disk write')).toBe('external');
  });

  it('absorbs the echo of a serial local edit', () => {
    const gate = new EditSyncGate();
    gate.enqueue('t1');
    expect(gate.classify('t1')).toBe('own');
    expect(gate.reconcile('t1')).toBeNull();
    expect(gate.classify('disk write')).toBe('external');
  });

  it('absorbs every echo of a burst even when a later edit is already enqueued', () => {
    const gate = new EditSyncGate();
    gate.enqueue('t1');
    gate.enqueue('t2');
    expect(gate.classify('t1')).toBe('own');
    expect(gate.classify('t2')).toBe('own');
    expect(gate.reconcile('t2')).toBeNull();
  });

  it('coalesces an external write mid-burst into a single reconcile at drain', () => {
    const gate = new EditSyncGate();
    gate.enqueue('t1');
    gate.enqueue('t2');
    expect(gate.classify('t1')).toBe('own');
    expect(gate.classify('external')).toBe('suppress');
    gate.settle('t2');
    expect(gate.reconcile('external')).toBe('external');
    expect(gate.classify('later write')).toBe('external');
  });

  it('reconciles to null when the document converged on the latest webview text', () => {
    const gate = new EditSyncGate();
    gate.enqueue('t1');
    gate.enqueue('t2');
    expect(gate.classify('t1')).toBe('own');
    expect(gate.classify('external')).toBe('suppress');
    expect(gate.classify('t2')).toBe('own');
    expect(gate.reconcile('t2')).toBeNull();
  });

  it('does not leak the entry of a no-op edit once settled', () => {
    const gate = new EditSyncGate();
    gate.enqueue('same');
    gate.settle('same');
    expect(gate.classify('disk write')).toBe('external');
  });

  it('counts duplicate identical texts independently', () => {
    const gate = new EditSyncGate();
    gate.enqueue('dup');
    gate.enqueue('dup');
    expect(gate.classify('dup')).toBe('own');
    expect(gate.classify('other')).toBe('suppress');
    gate.settle('dup');
    expect(gate.classify('other')).toBe('external');
  });

  it('ignores settle for texts that were never enqueued', () => {
    const gate = new EditSyncGate();
    gate.enqueue('t1');
    gate.settle('never enqueued');
    expect(gate.classify('t1')).toBe('own');
  });

  it('clears leftover pending entries at reconcile', () => {
    const gate = new EditSyncGate();
    gate.enqueue('t1');
    expect(gate.reconcile('t1')).toBeNull();
    expect(gate.classify('disk write')).toBe('external');
  });

  it('absorbs an idle change that already matches the webview text', () => {
    const gate = new EditSyncGate();
    gate.enqueue('t1');
    expect(gate.classify('t1')).toBe('own');
    expect(gate.classify('t1')).toBe('own');
  });

  it('treats a reconciled echo as the text the webview now holds', () => {
    const gate = new EditSyncGate();
    gate.enqueue('t1');
    gate.settle('t1');
    expect(gate.reconcile('external')).toBe('external');
    expect(gate.classify('external')).toBe('own');
  });
});

export type EditClassification = 'own' | 'suppress' | 'external';

/**
 * Distinguishes document changes caused by the webview's own queued edits
 * from genuine external writes. Multiple edits can be in flight at once, so
 * pending texts are reference-counted; while any are pending, unmatched
 * changes are held back and reconciled once the queue drains.
 */
export class EditSyncGate {
  /** Counted multiset of edit texts applied but not yet matched to a change event. */
  private readonly pending = new Map<string, number>();
  /** Latest text the webview is known to hold. */
  private webviewText: string | undefined;

  /** Record a webview edit about to be queued for application. */
  enqueue(text: string): void {
    this.pending.set(text, (this.pending.get(text) ?? 0) + 1);
    this.webviewText = text;
  }

  /**
   * Release one pending entry for an edit that produced no change event
   * (redundant or rejected apply), so it cannot mask a later external change.
   */
  settle(text: string): void {
    const count = this.pending.get(text);
    if (count === undefined) return;
    if (count <= 1) this.pending.delete(text);
    else this.pending.set(text, count - 1);
  }

  /**
   * Classify a document change event by its resulting full text. 'own' is an
   * echo of a webview edit (or already matches what the webview holds) and
   * must not be forwarded; 'suppress' means edits are still in flight and any
   * divergence is handled by reconcile at drain; 'external' must be forwarded
   * to the webview — the gate assumes the webview holds that text afterwards.
   */
  classify(docText: string): EditClassification {
    if (this.pending.has(docText)) {
      this.settle(docText);
      return 'own';
    }
    if (this.pending.size > 0) return 'suppress';
    if (docText === this.webviewText) return 'own';
    this.webviewText = docText;
    return 'external';
  }

  /**
   * Called when the apply queue drains. Returns the document text to echo to
   * the webview if it diverged from the webview's latest edit, else null.
   * Clears any leftover pending entries so none can suppress future changes.
   */
  reconcile(docText: string): string | null {
    this.pending.clear();
    if (this.webviewText === undefined || docText === this.webviewText) return null;
    this.webviewText = docText;
    return docText;
  }
}

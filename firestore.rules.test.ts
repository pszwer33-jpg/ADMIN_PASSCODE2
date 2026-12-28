/**
 * Firestore Security Rules Test Specification (Dirty Dozen Adversarial Suite)
 * Run with Firebase Local Emulator Suite when available.
 */

export const DIRTY_DOZEN_EXPECTATIONS = [
  { id: 1, name: 'Unauthenticated product create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Shadow field isVerified on product', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified admin email spoof delete', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Order ownerId spoofing', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Cross-user PII order read/list', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Status shortcutting to paid on create', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Terminal state overwrite by customer', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Forged client createdAt timestamp', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Oversized description > 1000 chars', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Oversized order items array (> 30)', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Negative/non-number price poisoning', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Self-assigned admin escalation', expected: 'PERMISSION_DENIED' },
] as const;

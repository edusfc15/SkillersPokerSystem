import { z } from 'zod';

export const settlementRecordIdsSchema = z.object({
  recordIds: z
    .array(z.string().regex(/^\d+$/, 'Invalid record id'))
    .min(1, 'Select at least one record')
    .max(2000, 'Too many records'),
});

export type SettlementRecordIdsDto = z.infer<typeof settlementRecordIdsSchema>;

import { z } from 'zod';

export const leadFormSchema = z.object({
  name: z.string().trim().min(2, 'Enter at least 2 characters'),
  phone: z
    .string()
    .trim()
    .min(7, 'Enter a valid phone number')
    .regex(/^[+()\d\s-]+$/, 'Use digits, spaces, +, -, or parentheses only'),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address')]),
  source: z.enum(['Website', 'Facebook', 'Google Ads', 'Twitter', 'Walk-in', 'Referral', 'LinkedIn']),
  serviceType: z.union([z.literal(''), z.string().trim()]),
  companyName: z.union([z.literal(''), z.string().trim()]),
  revenue: z
    .union([z.number(), z.string()])
    .optional()
    .transform((val) => {
      if (val === '' || val === undefined || val === null) return 0;
      const num = Number(val);
      return Number.isFinite(num) && num >= 0 ? num : 0;
    }),
  assignedTo: z.string().trim().optional().default(''),
});

export const leadFormDefaults = {
  name: '',
  phone: '',
  email: '',
  source: 'Website',
  serviceType: 'Cheque Manager',
  companyName: '',
  revenue: '',
  assignedTo: '',
};

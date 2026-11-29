import { z } from 'zod';

const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
const day = z.object({ open: hhmm, close: hhmm, closed: z.boolean() });

export const ServiceSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().min(1).max(80),
  /** Price in the dealership's currency. null = advisor quotes it. */
  price: z.number().nonnegative().nullable(),
  minutes: z.number().int().min(15).max(600),
  ur: z.string().max(80).optional(),
  ar: z.string().max(80).optional()
});

export const SettingsSchema = z.object({
  currency: z.string().length(3),
  agentName: z.string().min(1).max(40),
  address: z.string().max(200),
  city: z.string().max(80),
  phone: z.string().max(40),
  handoffNumber: z.string().max(40),
  languages: z.object({ en: z.boolean(), ur: z.boolean(), ar: z.boolean() }),
  avgRepairOrder: z.number().nonnegative(),
  /** How many cars the workshop can service at the same time. */
  bays: z.number().int().min(1).max(100),
  hours: z.object({ mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day }),
  services: z.array(ServiceSchema).min(1).max(60)
});

export type Settings = z.infer<typeof SettingsSchema>;
export type Service = z.infer<typeof ServiceSchema>;
export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export function defaultSettings(): Settings {
  return {
    currency: 'USD',
    agentName: 'Sara',
    address: 'Main Boulevard, Service Road',
    city: 'Your City',
    phone: '+1 555 0100',
    handoffNumber: '+1 555 0199',
    languages: { en: true, ur: true, ar: true },
    avgRepairOrder: 310,
    bays: 4,
    hours: {
      mon: { open: '08:00', close: '18:00', closed: false },
      tue: { open: '08:00', close: '18:00', closed: false },
      wed: { open: '08:00', close: '18:00', closed: false },
      thu: { open: '08:00', close: '18:00', closed: false },
      fri: { open: '08:00', close: '18:00', closed: false },
      sat: { open: '09:00', close: '15:00', closed: false },
      sun: { open: '09:00', close: '13:00', closed: true }
    },
    services: [
      { id: 'oil', name: 'Oil & filter change', price: 59, minutes: 45, ur: 'Oil change', ar: 'تغيير الزيت' },
      { id: 'periodic', name: 'Periodic maintenance', price: 189, minutes: 120, ur: 'Periodic service', ar: 'صيانة دورية' },
      { id: 'brakes', name: 'Brake inspection & pads', price: 149, minutes: 90, ur: 'Brake check', ar: 'فحص الفرامل' },
      { id: 'ac', name: 'AC service & gas refill', price: 89, minutes: 60, ur: 'AC service', ar: 'صيانة المكيف' },
      { id: 'tyres', name: 'Tyre rotation & alignment', price: 69, minutes: 60, ur: 'Tyre & alignment', ar: 'الإطارات والترصيص' },
      { id: 'diag', name: 'Check-engine diagnostics', price: 49, minutes: 45, ur: 'Diagnostics', ar: 'فحص كمبيوتر' },
      { id: 'battery', name: 'Battery test & replacement', price: 129, minutes: 30, ur: 'Battery', ar: 'البطارية' },
      { id: 'wash', name: 'Detailing & ceramic wash', price: 79, minutes: 90, ur: 'Detailing / wash', ar: 'غسيل وتلميع' },
      { id: 'recall', name: 'Recall inspection (free)', price: 0, minutes: 45, ur: 'Recall inspection', ar: 'فحص الاستدعاء' }
    ]
  };
}

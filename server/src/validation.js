import { z } from 'zod';

// The messages are codes. The client turns them into the reader's language.
const trimmed = (max) => z.string('required').trim().min(1, 'required').max(max, 'too_long');
const coordinate = {
  lat: z.number('location').min(-90, 'location').max(90, 'location'),
  lng: z.number('location').min(-180, 'location').max(180, 'location'),
};
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time');
export const KINDS = ['medicine', 'ride', 'blood', 'forms', 'food', 'repair', 'other'];
export const SKILLS = KINDS.filter((kind) => kind !== 'other');
const language = z.enum(['en', 'ml', 'hi', 'bn'], 'required');

const elderFields = {
  birth_year: z.number('birth_year').int('birth_year').min(1900, 'birth_year').max(new Date().getFullYear() - 18, 'birth_year'),
  lives_alone: z.boolean(),
  mobility: z.enum(['independent', 'assisted', 'bedridden']),
  medical_device: z.boolean(),
  low_lying: z.boolean(),
  upper_floor: z.boolean(),
  checkin_by: clock,
};

export const registerSchema = z.object({
  name: trimmed(80),
  phone: z.string('phone').regex(/^[6-9]\d{9}$/, 'phone'),
  password: z.string('password').min(8, 'password').max(200, 'too_long'),
  role: z.enum(['resident', 'elder', 'family'], 'required'),
  ward_id: z.number('required').int(),
  language,
  house_name: z.string().trim().max(80, 'too_long').optional(),
  ...coordinate,
  birth_year: elderFields.birth_year.optional(),
  checkin_by: clock.optional(),
});

export const loginSchema = z.object({
  phone: z.string('phone').regex(/^\d{10}$/, 'phone'),
  password: z.string('required').min(1, 'required').max(200, 'too_long'),
});

export const profileSchema = z.object({
  name: trimmed(80),
  language,
  house_name: z.string().trim().max(80, 'too_long').nullable(),
  ...coordinate,
}).partial();

export const volunteerSchema = z.object({
  available: z.boolean(),
  skills: z.array(z.enum(SKILLS)).max(SKILLS.length),
}).partial();

export const elderSchema = z.object(elderFields).partial();
export const wardElderSchema = z.object({
  ...elderFields,
  neighbour_id: z.number().int().nullable(),
}).partial();

export const familySchema = z.object({
  code: z.string('required').trim().toUpperCase().regex(/^[A-Z0-9]{8}$/, 'family_code'),
  relation: z.enum(['son', 'daughter', 'spouse', 'sibling', 'grandchild', 'other'], 'required'),
});

export const requestSchema = z.object({
  kind: z.enum(KINDS, 'required'),
  details: trimmed(500),
  urgent: z.boolean().default(false),
  elder_id: z.number().int().optional(),
});

export const ratingSchema = z.object({ rating: z.number('required').int().min(1).max(5) });
export const outcomeSchema = z.object({ outcome: z.enum(['safe', 'needs_care']) });
export const evacuationSchema = z.object({ status: z.enum(['waiting', 'moving', 'safe']) });
export const floodSchema = z.object({ on: z.boolean() });
export const verifySchema = z.object({ verified: z.boolean() });

const weight = z.number().min(0).max(1);
export const simulationSchema = z.object({
  wards: z.number().int().min(20).max(400).default(200),
  volunteers: z.number().int().min(5).max(80).default(30),
  requests: z.number().int().min(10).max(120).default(60),
  seed: z.number().int().min(1).max(999999).default(2026),
  weights: z.object({ distance: weight, skill: weight, trust: weight })
    .refine((w) => w.distance + w.skill + w.trust > 0, 'weights')
    .optional(),
});

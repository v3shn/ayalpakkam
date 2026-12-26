import { Car, CircleQuestionMark, Droplet, FileText, Pill, Utensils, Wrench } from 'lucide-react';

export const KIND_ICONS = {
  medicine: Pill,
  ride: Car,
  blood: Droplet,
  forms: FileText,
  food: Utensils,
  repair: Wrench,
  other: CircleQuestionMark,
};
export const KINDS = Object.keys(KIND_ICONS);
export const SKILLS = KINDS.filter((kind) => kind !== 'other');

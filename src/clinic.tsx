import { useState } from 'react';
import Pets from '@mui/icons-material/Pets';
import { supabase } from './data';
import type { PageTexts } from './page';
import { DEFAULT_HOURS, type Hours, type Service } from './domain';
export type Plan = 'basico' | 'completo';
export const PLANS: Record<Plan, string> = { basico: 'Básico', completo: 'Completo' };
export type Clinic = {
  id: string;
  slug: string;
  // Only "completo" includes WhatsApp reminders and the public booking page.
  plan: Plan;
  name: string;
  address: string;
  logo_url: string | null;
  hours: Hours;
  reminder_hours: number[];
  // Hex colors; null or missing = original palette.
  color_primary?: string | null;
  color_accent?: string | null;
  // Public page: changed texts and main photo; missing = the original ones.
  landing?: PageTexts | null;
  hero_photo_url?: string | null;
  // Number that sends the reminders; null = not connected (none are sent).
  whatsapp?: { phone: string } | null;
};
export const DEFAULT_CLINIC: Clinic = {
  id: '',
  slug: '',
  plan: 'completo',
  name: 'VetCare',
  address: '',
  logo_url: null,
  hours: DEFAULT_HOURS,
  reminder_hours: [1],
};
// Each clinic has its public page at /c/<slug>; any other path is the VetCare site.
export const publicSlug = () =>
  globalThis.location?.pathname?.match(/^\/c\/([a-z0-9-]+)\/?$/)?.[1] ?? '';
export const slugify = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-|-$/g, '');
export type Site = { clinic: Clinic; services: Service[] };
// null = there is no such page (unknown, suspended or without the plan).
export async function fetchSite(slug: string): Promise<Site | null> {
  const { data, error } = await supabase!.rpc('public_clinic', { p_slug: slug });
  if (error) throw error;
  if (!data) return null;
  const { services, ...clinic } = data;
  return { clinic: { ...DEFAULT_CLINIC, ...clinic }, services };
}
export type Access = {
  super: boolean;
  role: string | null;
  name: string | null;
  suspended: boolean;
  clinic: Clinic | null;
};
export async function fetchAccess(): Promise<Access> {
  const { data, error } = await supabase!.rpc('my_access');
  if (error) throw error;
  return data as Access;
}
export function ClinicLogo({ clinic }: { clinic: Clinic }) {
  return clinic.logo_url ? (
    <img className="clinic-logo" src={clinic.logo_url} alt="" />
  ) : (
    <Pets />
  );
}
// Default brand keeps the original "vetcare+" wordmark; a custom name is shown as typed.
// A wide logo (e.g. one that already contains the clinic name) is shown alone and larger.
export function Brand({ clinic }: { clinic: Clinic }) {
  const [wide, setWide] = useState(false);
  if (clinic.logo_url && wide)
    return (
      <img
        className="clinic-logo-wide"
        src={clinic.logo_url}
        alt={clinic.name}
      />
    );
  return (
    <>
      {clinic.logo_url ? (
        <img
          className="clinic-logo"
          src={clinic.logo_url}
          alt=""
          onLoad={(e) =>
            setWide(
              e.currentTarget.naturalWidth > e.currentTarget.naturalHeight * 1.6,
            )
          }
        />
      ) : (
        <Pets />
      )}
      {clinic.name === DEFAULT_CLINIC.name ? (
        <>
          vetcare<span>+</span>
        </>
      ) : (
        clinic.name
      )}
    </>
  );
}

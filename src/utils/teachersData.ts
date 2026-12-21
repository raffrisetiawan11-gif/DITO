export const MASCOT_IMAGE_URL =
  '/assets/aistudio/Gemini_Generated_Image_49d43df347a59df9__1__72253348.jpeg';

export interface PublicTeacherSummary {
  id: string;
  username: string;
  fullName: string;
  nickname?: string;
  school: string;
  isActive: boolean;
}

export interface TeacherAccount extends PublicTeacherSummary {
  password?: string;
  googleEmail?: string;
  ownerUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

const HONORIFIC_RE = /^(mr|mrs|ms|miss|pak|bu|bapak|ibu|dr|drs|dra|prof)\.?$/i;

export function deriveNickname(fullName: string): string {
  const withoutDegrees = String(fullName || '')
    .split(',')[0]
    .trim();
  if (!withoutDegrees) return '';
  const parts = withoutDegrees.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0];
  if (HONORIFIC_RE.test(parts[0]) && parts.length >= 2) {
    const title = parts[0].endsWith('.') || /^(pak|bu|bapak|ibu|miss)$/i.test(parts[0])
      ? parts[0]
      : `${parts[0]}.`;
    return `${title} ${parts[1]}`;
  }
  return parts[0];
}

export function getGreetingName(teacher: Pick<TeacherAccount, 'fullName' | 'nickname'>): string {
  const custom = (teacher.nickname || '').trim();
  if (custom) return custom;
  return deriveNickname(teacher.fullName) || 'Teacher';
}

export function buildWelcomeGreeting(teacher: Pick<TeacherAccount, 'fullName' | 'nickname'>): string {
  return `Welcome back, ${getGreetingName(teacher)}! Ready to inspire your students today?`;
}

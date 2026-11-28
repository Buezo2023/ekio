import {
  Calendar,
  Compass,
  Crown,
  Flame,
  Mic,
  Repeat2,
  Shield,
  Sparkles,
  Target,
  Waves,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { ACHIEVEMENTS } from '../lib/progress';

const ICONS: Record<string, LucideIcon> = {
  spark: Sparkles,
  repeat: Repeat2,
  bolt: Zap,
  target: Target,
  flame: Flame,
  calendar: Calendar,
  crown: Crown,
  waves: Waves,
  shield: Shield,
  mic: Mic,
  compass: Compass,
};

export function achievementDef(id: string) {
  return ACHIEVEMENTS.find((achievement) => achievement.id === id);
}

export function AchievementIcon({ icon, size = 18 }: { icon: string; size?: number }) {
  const Icon = ICONS[icon] ?? Sparkles;
  return <Icon size={size} strokeWidth={1.75} />;
}

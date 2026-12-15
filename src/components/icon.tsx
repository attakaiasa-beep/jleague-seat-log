import {
  Building, Calendar, Check, ChevronDown, Cloud, CloudRain, CloudRainWind, Copy, Download, ExternalLink, Flag, MapPin, MoveHorizontal,
  PenLine, Search, Snowflake, Star, Sun, TramFront, Umbrella, UserRound, Wind, X,
} from "lucide-react";

const ICONS = {
  search: Search, pen: PenLine, user: UserRound, star: Star, umbrella: Umbrella, rain: CloudRain, wind: Wind,
  sun: Sun, cloud: Cloud, rainy: CloudRainWind, snow: Snowflake,
  pin: MapPin, train: TramFront, hotel: Building, x: X, dist: MoveHorizontal, check: Check, cal: Calendar,
  copy: Copy, download: Download, flag: Flag, chev: ChevronDown, ext: ExternalLink,
};
export type IconName = keyof typeof ICONS;

export function Icon({ n, s = 18, className = "", fill = "none", sw = 2 }: { n: IconName; s?: number; className?: string; fill?: string; sw?: number }) {
  const C = ICONS[n];
  return <C size={s} className={className} fill={fill} strokeWidth={sw} aria-hidden="true" />;
}

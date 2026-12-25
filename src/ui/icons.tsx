import {
  Trophy, Dices, Library, Hourglass, Swords, Skull, Crown, Compass, Medal, Frown, Handshake,
  CalendarDays, Flame, PenLine, Search, Spade, PartyPopper, House, Puzzle, Globe, RotateCcw, Sparkles, BookMarked, Sun, Stamp as StampIcon, BookOpen, Moon, Users, Camera, User, Star, type LucideProps,
} from "lucide-react";
import type { AchIcon } from "../lib/carimbos";

const MAP: Record<AchIcon, React.ComponentType<LucideProps>> = {
  trophy: Trophy, dice: Dices, library: Library, hourglass: Hourglass, swords: Swords, skull: Skull, crown: Crown,
  compass: Compass, medal: Medal, frown: Frown, handshake: Handshake, calendar: CalendarDays, flame: Flame,
  stamp: StampIcon, book: BookOpen, moon: Moon, users: Users, camera: Camera, user: User, star: Star,
  pen: PenLine, search: Search, cards: Spade, party: PartyPopper, home: House, chess: Puzzle, globe: Globe, rotate: RotateCcw, sparkles: Sparkles, shelf: BookMarked, sun: Sun,
};

export function AchIconView({ name, ...p }: { name: AchIcon } & LucideProps) {
  const C = MAP[name] ?? Star;
  return <C strokeWidth={1.6} {...p} />;
}

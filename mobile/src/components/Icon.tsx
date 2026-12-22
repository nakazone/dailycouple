// Ícones de traço (lucide) com tamanho e cor padrão do app.
import {
  Bell, CalendarDays, CalendarHeart, CalendarPlus, Camera, ChevronLeft, ChevronRight, Clapperboard, Clock, Gift,
  HeartHandshake, House, Image as ImageIcon, ListChecks, Mail, MapPin, MessageCircleHeart, Music, Pencil, Plug,
  Plus, Sparkles, Sunrise, TrendingUp, Trophy, User, Heart, MessageCircleQuestion, Users, Video, Plane, Lock, Hourglass, CircleCheck, Square, SquareCheck, Luggage, Undo2, Eraser, Search, LayoutGrid, Rows3, X, Sun, Leaf, Snowflake, Flower2, Download, LogOut, Trash2, Unlink, Moon, Move, LocateFixed, Maximize2,
} from 'lucide-react-native';
import { colors } from '../theme';

const ICONS = {
  bell: Bell, calendar: CalendarDays, calendarHeart: CalendarHeart, calendarPlus: CalendarPlus, camera: Camera,
  back: ChevronLeft, chevron: ChevronRight, film: Clapperboard, clock: Clock, gift: Gift, care: HeartHandshake,
  home: House, image: ImageIcon, checks: ListChecks, mail: Mail, pin: MapPin, note: MessageCircleHeart, music: Music,
  pencil: Pencil, plug: Plug, plus: Plus, sparkles: Sparkles, sunrise: Sunrise, trend: TrendingUp, trophy: Trophy,
  user: User, heart: Heart, question: MessageCircleQuestion, users: Users, video: Video, plane: Plane, lock: Lock, hourglass: Hourglass, check: CircleCheck, box: Square, boxChecked: SquareCheck, luggage: Luggage, undo: Undo2, eraser: Eraser, search: Search, grid: LayoutGrid, timeline: Rows3, close: X, sun: Sun, leaf: Leaf, snowflake: Snowflake, flower: Flower2, download: Download, logout: LogOut, trash: Trash2, unlink: Unlink, moon: Moon, move: Move, locate: LocateFixed, expand: Maximize2,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color = colors.text, strokeWidth = 1.9 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const C = ICONS[name];
  return <C size={size} color={color} strokeWidth={strokeWidth} />;
}
